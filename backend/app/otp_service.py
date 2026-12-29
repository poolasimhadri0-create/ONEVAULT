from email.message import EmailMessage
import hashlib
import hmac
import logging
import re
import secrets
import smtplib
import threading
import time

from cryptography.x509 import load_pem_x509_certificate
import httpx
import jwt

from app.config import settings

logger = logging.getLogger("onevault.otp")
_cached_verify_service_sid: str | None = None
_firebase_certs_cache: dict[str, object] = {"expires_at": 0.0, "certs": {}}
_http_client = httpx.Client(timeout=10.0)
_smtp_lock = threading.Lock()
_smtp_conn: smtplib.SMTP | smtplib.SMTP_SSL | None = None
TWILIO_VERIFY_PREFIX = "TWILIO_VERIFY:"
FIREBASE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"


def normalize_phone_number(raw_phone: str) -> str:
    """Normalize mobile number into E.164 format (defaults 10-digit numbers to +91)."""
    cleaned = re.sub(r"[\s\-()]", "", (raw_phone or "").strip())
    if not cleaned:
        raise ValueError("Mobile number is required for SMS OTP.")

    if cleaned.startswith("00"):
        cleaned = "+" + cleaned[2:]

    if not cleaned.startswith("+"):
        digits = re.sub(r"\D", "", cleaned)
        if len(digits) == 10:
            cleaned = f"+91{digits}"
        elif len(digits) == 12 and digits.startswith("91"):
            cleaned = f"+{digits}"
        else:
            raise ValueError(
                "Enter a valid 10-digit mobile number or include country code (e.g. +919876543210)."
            )

    if not re.fullmatch(r"\+[1-9]\d{9,14}", cleaned):
        raise ValueError("Enter a valid mobile number (e.g. +919876543210).")
    return cleaned


def mask_phone_number(phone: str | None) -> str:
    if not phone:
        return ""
    if len(phone) <= 4:
        return "••••"
    return f"{phone[:-6]}{'•' * max(2, len(phone) - 4 - max(0, len(phone) - 6))}{phone[-4:]}"


def generate_six_digit_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_otp(challenge_id: str, channel: str, otp_code: str) -> str:
    msg = f"{challenge_id}:{channel}:{otp_code.strip()}".encode("utf-8")
    return hmac.new(settings.jwt_secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def verify_otp_hash(challenge_id: str, channel: str, otp_code: str, expected_hash: str) -> bool:
    candidate = hash_otp(challenge_id, channel, otp_code)
    return hmac.compare_digest(candidate, expected_hash)


def _open_smtp_connection() -> smtplib.SMTP | smtplib.SMTP_SSL:
    app_password = settings.smtp_app_password.replace(" ", "").strip()
    smtp_user = settings.smtp_user.strip()
    if settings.smtp_port == 465:
        server: smtplib.SMTP | smtplib.SMTP_SSL = smtplib.SMTP_SSL(
            settings.smtp_host, settings.smtp_port, timeout=10
        )
        server.ehlo()
    else:
        server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10)
        server.ehlo()
        server.starttls()
        server.ehlo()
    server.user = smtp_user
    server.password = app_password
    server.auth("PLAIN", server.auth_plain, initial_response_ok=True)
    return server


def _send_gmail_smtp(to_email: str, otp_code: str, purpose: str) -> None:
    global _smtp_conn
    msg = EmailMessage()
    msg["Subject"] = f"OneVault {purpose.title()} OTP: {otp_code}"
    msg["From"] = f"{settings.smtp_from_name} <{settings.smtp_user.strip()}>"
    msg["To"] = to_email
    ttl_min = max(1, settings.otp_expire_seconds // 60)
    msg.set_content(
        f"Your OneVault Email verification OTP is: {otp_code}\n\n"
        f"This code expires in {ttl_min} minutes. Never share it with anyone.\n"
    )

    with _smtp_lock:
        try:
            if _smtp_conn is not None:
                try:
                    code, _ = _smtp_conn.noop()
                    if code != 250:
                        raise smtplib.SMTPException("SMTP connection stale")
                except Exception:
                    try:
                        _smtp_conn.quit()
                    except Exception:
                        pass
                    _smtp_conn = None

            if _smtp_conn is None:
                _smtp_conn = _open_smtp_connection()

            _smtp_conn.send_message(msg)
        except smtplib.SMTPAuthenticationError as exc:
            _smtp_conn = None
            raise RuntimeError(
                "Gmail SMTP login rejected (535). Check that SMTP_USER matches the exact Gmail account used to create the App Password."
            ) from exc
        except smtplib.SMTPException:
            # Retry once with a fresh connection in case Gmail closed an idle socket
            _smtp_conn = None
            try:
                _smtp_conn = _open_smtp_connection()
                _smtp_conn.send_message(msg)
            except smtplib.SMTPAuthenticationError as exc:
                _smtp_conn = None
                raise RuntimeError(
                    "Gmail SMTP login rejected (535). Check that SMTP_USER matches the exact Gmail account used to create the App Password."
                ) from exc


def prewarm_otp_connections() -> None:
    """Warm up TLS sockets in the background at server startup so the first OTP sends fast."""
    def _warm():
        global _smtp_conn
        if settings.smtp_user and settings.smtp_app_password:
            try:
                with _smtp_lock:
                    if _smtp_conn is None:
                        _smtp_conn = _open_smtp_connection()
            except Exception:
                _smtp_conn = None
        provider = (settings.sms_provider or "").strip().lower()
        if provider.startswith("twilio") and settings.twilio_account_sid and settings.twilio_auth_token:
            try:
                _get_or_create_verify_service_sid()
            except Exception:
                pass

    threading.Thread(target=_warm, daemon=True).start()


def _get_or_create_verify_service_sid() -> str:
    global _cached_verify_service_sid
    if settings.twilio_verify_service_sid:
        return settings.twilio_verify_service_sid
    if _cached_verify_service_sid:
        return _cached_verify_service_sid

    auth = (settings.twilio_account_sid, settings.twilio_auth_token)
    list_res = _http_client.get(
        "https://verify.twilio.com/v2/Services",
        auth=auth,
        params={"PageSize": 20},
    )
    if list_res.status_code < 400:
        for svc in list_res.json().get("services", []):
            if svc.get("friendly_name") == "OneVault" and svc.get("sid"):
                _cached_verify_service_sid = svc["sid"]
                return _cached_verify_service_sid

    create_res = _http_client.post(
        "https://verify.twilio.com/v2/Services",
        auth=auth,
        data={"FriendlyName": "OneVault"},
    )
    if create_res.status_code >= 400:
        raise RuntimeError(f"Twilio Verify setup failed ({create_res.status_code}): {create_res.text}")
    sid = create_res.json().get("sid")
    if not sid:
        raise RuntimeError("Twilio Verify did not return a Service SID.")
    _cached_verify_service_sid = sid
    return sid


def _send_twilio_verify_sms(to_phone: str) -> str:
    service_sid = _get_or_create_verify_service_sid()
    url = f"https://verify.twilio.com/v2/Services/{service_sid}/Verifications"
    res = _http_client.post(
        url,
        auth=(settings.twilio_account_sid, settings.twilio_auth_token),
        data={"To": to_phone, "Channel": "sms"},
    )
    if res.status_code >= 400:
        raise RuntimeError(f"Twilio Verify SMS failed ({res.status_code}): {res.text}")
    return f"{TWILIO_VERIFY_PREFIX}{service_sid}"


def verify_twilio_verify_code(stored_marker: str, to_phone: str, code: str) -> bool:
    service_sid = stored_marker.removeprefix(TWILIO_VERIFY_PREFIX)
    url = f"https://verify.twilio.com/v2/Services/{service_sid}/VerificationCheck"
    res = _http_client.post(
        url,
        auth=(settings.twilio_account_sid, settings.twilio_auth_token),
        data={"To": to_phone, "Code": code.strip()},
    )
    if res.status_code >= 400:
        return False
    body = res.json()
    return body.get("status") == "approved" or body.get("valid") is True


def _send_twilio_sms(to_phone: str, otp_code: str) -> str | None:
    """Send via Twilio Messages API; auto-fallback to Twilio Verify on Trial error 572006."""
    url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json"
    ttl_min = max(1, settings.otp_expire_seconds // 60)
    res = _http_client.post(
        url,
        auth=(settings.twilio_account_sid, settings.twilio_auth_token),
        data={
            "From": settings.twilio_from_number,
            "To": to_phone,
            "Body": f"OneVault OTP: {otp_code}. Valid for {ttl_min} minutes. Do not share.",
        },
    )
    if res.status_code >= 400:
        if "572006" in res.text:
            logger.info("Twilio Trial blocked custom SMS (572006); switching to Twilio Verify API.")
            return _send_twilio_verify_sms(to_phone)
        raise RuntimeError(f"Twilio SMS failed ({res.status_code}): {res.text}")
    return None


def deliver_gmail_otp(to_email: str, otp_code: str, purpose: str) -> tuple[str, str | None]:
    """Send OTP to Gmail via SMTP when configured; otherwise use dev preview if enabled."""
    if settings.smtp_user and settings.smtp_app_password:
        _send_gmail_smtp(to_email, otp_code, purpose)
        return "smtp", None

    if settings.otp_dev_mode:
        logger.warning("[DEV OTP] Gmail OTP for %s: %s", to_email, otp_code)
        return "dev", otp_code

    raise RuntimeError("Gmail SMTP is not configured on the server (SMTP_USER / SMTP_APP_PASSWORD).")


def verify_firebase_id_token(id_token: str) -> str:
    """Verify a Firebase Phone Auth ID token and return its normalized E.164 phone number."""
    project_id = (settings.firebase_project_id or "").strip()
    if not project_id:
        raise ValueError("Firebase Project ID is not configured on the server.")

    unverified_header = jwt.get_unverified_header(id_token)
    kid = unverified_header.get("kid")
    if not kid:
        raise ValueError("Invalid Firebase token header.")

    now = time.time()
    certs: dict[str, str] = _firebase_certs_cache.get("certs", {})  # type: ignore[assignment]
    if now >= float(_firebase_certs_cache.get("expires_at", 0.0)) or kid not in certs:
        res = _http_client.get(FIREBASE_CERTS_URL)
        if res.status_code >= 400:
            raise RuntimeError("Failed to fetch Google Firebase verification certificates.")
        certs = res.json()
        max_age = 3600
        cc = res.headers.get("cache-control", "")
        match = re.search(r"max-age=(\d+)", cc)
        if match:
            max_age = max(60, int(match.group(1)))
        _firebase_certs_cache["certs"] = certs
        _firebase_certs_cache["expires_at"] = now + max_age

    pem_cert = certs.get(kid)
    if not pem_cert:
        raise ValueError("Firebase signing key not recognized.")

    public_key = load_pem_x509_certificate(pem_cert.encode("utf-8")).public_key()
    claims = jwt.decode(
        id_token,
        public_key,  # type: ignore[arg-type]
        algorithms=["RS256"],
        audience=project_id,
        issuer=f"https://securetoken.google.com/{project_id}",
    )

    if not claims.get("sub"):
        raise ValueError("Firebase token missing subject.")

    auth_time = int(claims.get("auth_time", 0))
    if time.time() - auth_time > max(600, settings.otp_expire_seconds * 2):
        raise ValueError("Phone verification expired. Please request a fresh SMS OTP.")

    phone = claims.get("phone_number")
    if not phone:
        raise ValueError("Firebase token does not contain a verified phone number.")
    return normalize_phone_number(str(phone))


def deliver_sms_otp(to_phone: str, otp_code: str) -> tuple[str, str | None, str | None]:
    """Send OTP via configured SMS provider. Returns (delivery_mode, dev_code, external_marker)."""
    provider = (settings.sms_provider or "").strip().lower()

    if provider == "twilio_verify" and settings.twilio_account_sid and settings.twilio_auth_token:
        marker = _send_twilio_verify_sms(to_phone)
        return "twilio_verify", None, marker

    if provider == "twilio" and settings.twilio_account_sid and settings.twilio_auth_token:
        if settings.twilio_verify_service_sid:
            marker = _send_twilio_verify_sms(to_phone)
            return "twilio_verify", None, marker
        if settings.twilio_from_number:
            marker = _send_twilio_sms(to_phone, otp_code)
            if marker:
                return "twilio_verify", None, marker
            return "twilio", None, None

    if settings.otp_dev_mode:
        logger.warning("[DEV OTP] SMS OTP for %s: %s", to_phone, otp_code)
        return "dev", otp_code, None

    raise RuntimeError("Mobile SMS provider is not configured on the server.")
