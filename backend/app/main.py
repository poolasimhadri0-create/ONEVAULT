from collections import defaultdict, deque
from contextlib import asynccontextmanager
import os
import re
import threading
import time
import uuid

from fastapi import Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import desc, inspect, select, text
from sqlalchemy.orm import Session, selectinload

from app.auth import (
    create_access_token,
    create_device_trust_token,
    get_current_user,
    hash_verifier,
    verify_device_trust_token,
    verify_verifier,
)
from app.config import reload_settings_if_env_changed, settings
from app.database import Base, engine, ensure_mysql_database, get_db
from app.models import OtpChallengeModel, PasswordHistoryModel, VaultAccountModel, VaultUser
from app.otp_service import (
    TWILIO_VERIFY_PREFIX,
    deliver_gmail_otp,
    deliver_sms_otp,
    generate_six_digit_otp,
    hash_otp,
    mask_phone_number,
    normalize_phone_number,
    prewarm_otp_connections,
    verify_firebase_id_token,
    verify_otp_hash,
    verify_twilio_verify_code,
)
from app.schemas import (
    AccountOut,
    AccountUpsertIn,
    AuthResponse,
    BulkImportRequest,
    HealthResponse,
    LoginRequest,
    OtpChallengeResponse,
    OtpRequest,
    PasswordHistoryOut,
    SaltResponse,
    SetupRequest,
    ChangePinRequest,
)


def _now_ms() -> int:
    return int(time.time() * 1000)


_BANK_APP_RE = re.compile(
    r"\b(hdfc|icici|sbi|axis\s*bank|axisbank|kotak|bank|netbanking|phonepe|paytm|gpay|google\s*pay|paypal|yono|imobile|upi|citibank|hsbc|chase)\b",
    re.IGNORECASE,
)


def _is_banking_account(category: str, app_name: str) -> bool:
    if (category or "").strip().lower() == "banking":
        return True
    return bool(_BANK_APP_RE.search(app_name or ""))


_RATE_LOCK = threading.Lock()
_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if fwd:
        return fwd
    return request.client.host if request.client else "unknown"


def _check_rate_limit(bucket: str, key: str, max_hits: int, window_seconds: int) -> None:
    now = time.monotonic()
    full_key = f"{bucket}:{key}"
    with _RATE_LOCK:
        q = _RATE_BUCKETS[full_key]
        while q and now - q[0] > window_seconds:
            q.popleft()
        if len(q) >= max_hits:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many attempts. Please wait a few minutes before retrying.",
            )


def _record_rate_hit(bucket: str, key: str, window_seconds: int) -> None:
    now = time.monotonic()
    full_key = f"{bucket}:{key}"
    with _RATE_LOCK:
        q = _RATE_BUCKETS[full_key]
        while q and now - q[0] > window_seconds:
            q.popleft()
        q.append(now)


def _clear_rate_hits(bucket: str, key: str) -> None:
    with _RATE_LOCK:
        _RATE_BUCKETS.pop(f"{bucket}:{key}", None)


def _ensure_schema_updates() -> None:
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    if "vault_users" in tables:
        cols = {col["name"] for col in inspector.get_columns("vault_users")}
        if "phone_number" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE vault_users ADD COLUMN phone_number VARCHAR(32) NULL"))
    if "otp_challenges" in tables:
        cols = {col["name"] for col in inspector.get_columns("otp_challenges")}
        if "channel" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE otp_challenges ADD COLUMN channel VARCHAR(16) NOT NULL DEFAULT 'email'"))
        if engine.dialect.name == "mysql":
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE otp_challenges MODIFY COLUMN phone_number VARCHAR(32) NULL"))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if os.getenv("ONEVAULT_SKIP_STARTUP_DB") != "1":
        ensure_mysql_database()
        Base.metadata.create_all(bind=engine)
        _ensure_schema_updates()
        prewarm_otp_connections()
    yield


app = FastAPI(
    title="OneVault Encrypted Backend API",
    version="1.0.0",
    lifespan=lifespan,
)

_cors_origins = settings.cors_origin_list or ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials="*" not in _cors_origins,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


def _to_account_out(acc: VaultAccountModel) -> AccountOut:
    return AccountOut(
        id=acc.id,
        app_name=acc.app_name,
        category=acc.category,
        gmail=acc.gmail,
        username=acc.username,
        encrypted_password=acc.encrypted_password,
        password_iv=acc.password_iv,
        encrypted_notes=acc.encrypted_notes,
        notes_iv=acc.notes_iv,
        created_at_ms=acc.created_at_ms,
        updated_at_ms=acc.updated_at_ms,
        history=[
            PasswordHistoryOut(
                id=h.id,
                encrypted_password=h.encrypted_password,
                password_iv=h.password_iv,
                changed_at_ms=h.changed_at_ms,
            )
            for h in sorted(acc.history, key=lambda x: x.changed_at_ms, reverse=True)
        ],
    )


@app.get("/")
def root_status():
    return {
        "app": "OneVault Encrypted Backend API",
        "status": "ok",
        "health": "/api/health",
        "docs": "/docs",
    }


@app.get("/api/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return HealthResponse(status="ok", database="connected")
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Database connection failed: {exc}",
        )


@app.get("/api/auth/salt", response_model=SaltResponse)
def get_user_salt(
    request: Request,
    main_gmail: str | None = Query(default=None, max_length=255),
    phone_number: str | None = Query(default=None, max_length=32),
    db: Session = Depends(get_db),
):
    ip_key = _client_ip(request)
    _check_rate_limit("salt", ip_key, max_hits=30, window_seconds=300)
    _record_rate_hit("salt", ip_key, window_seconds=300)
    user = None
    normalized_gmail = (main_gmail or "").strip().lower()
    if normalized_gmail:
        user = db.scalar(select(VaultUser).where(VaultUser.main_gmail == normalized_gmail))
    elif phone_number:
        try:
            normalized_phone = normalize_phone_number(phone_number)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
        user = db.scalar(select(VaultUser).where(VaultUser.phone_number == normalized_phone))
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Provide Gmail or Mobile Number.")

    if not user:
        return SaltResponse(exists=False, main_gmail=normalized_gmail, salt_base64=None)
    return SaltResponse(
        exists=True,
        main_gmail=user.main_gmail,
        salt_base64=user.salt_base64,
        has_phone=bool(user.phone_number),
        masked_phone=mask_phone_number(user.phone_number) if user.phone_number else None,
    )


def _verify_single_otp_challenge(
    db: Session,
    *,
    challenge_id: str,
    purpose: str,
    main_gmail: str,
    otp_code: str,
) -> OtpChallengeModel:
    challenge = db.get(OtpChallengeModel, challenge_id)
    if (
        not challenge
        or challenge.purpose != purpose
        or challenge.main_gmail != main_gmail
        or challenge.verified_at_ms is not None
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or already used OTP challenge. Please request a new OTP.",
        )

    now = _now_ms()
    if now > challenge.expires_at_ms:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="OTP expired. Please request a new OTP.",
        )

    if challenge.attempts >= challenge.max_attempts:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many wrong OTP attempts. Please request a new OTP.",
        )

    if challenge.channel == "sms":
        if challenge.sms_otp_hash.startswith(TWILIO_VERIFY_PREFIX):
            ok = verify_twilio_verify_code(challenge.sms_otp_hash, challenge.phone_number or "", otp_code)
        else:
            ok = verify_otp_hash(challenge.id, "sms", otp_code, challenge.sms_otp_hash)
        label = "Mobile SMS OTP"
    else:
        ok = verify_otp_hash(challenge.id, "email", otp_code, challenge.gmail_otp_hash)
        label = "Email OTP"

    if not ok:
        challenge.attempts += 1
        db.commit()
        remaining = max(0, challenge.max_attempts - challenge.attempts)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"{label} is incorrect. ({remaining} attempts left)",
        )

    challenge.verified_at_ms = now
    return challenge


@app.post("/api/auth/otp/request", response_model=OtpChallengeResponse)
def request_otp(body: OtpRequest, request: Request, db: Session = Depends(get_db)):
    reload_settings_if_env_changed()
    normalized_gmail = (body.main_gmail or "").strip().lower()
    rate_key = f"{_client_ip(request)}:{normalized_gmail or (body.phone_number or '').strip()}"
    _check_rate_limit("otp", rate_key, max_hits=6, window_seconds=600)
    _record_rate_hit("otp", rate_key, window_seconds=600)
    normalized_phone: str | None = None

    if body.purpose == "setup":
        if "@" not in normalized_gmail or "." not in normalized_gmail.split("@")[-1]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please enter a valid Gmail address.",
            )
        existing = db.scalar(select(VaultUser).where(VaultUser.main_gmail == normalized_gmail))
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Vault already exists for this Main Gmail. Switch to Existing Login.",
            )
        if body.channel == "sms" or (body.phone_number and body.phone_number.strip()):
            try:
                normalized_phone = normalize_phone_number(body.phone_number or "")
            except ValueError as exc:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
            phone_owner = db.scalar(select(VaultUser).where(VaultUser.phone_number == normalized_phone))
            if phone_owner:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This mobile number is already linked to another vault.",
                )
    else:
        user = None
        if normalized_gmail:
            user = db.scalar(select(VaultUser).where(VaultUser.main_gmail == normalized_gmail))
        elif body.phone_number:
            try:
                lookup_phone = normalize_phone_number(body.phone_number)
            except ValueError as exc:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
            user = db.scalar(select(VaultUser).where(VaultUser.phone_number == lookup_phone))

        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No vault found for this account. Please create a new vault first.",
            )
        otp_pin_key = f"{_client_ip(request)}:{user.main_gmail}"
        _check_rate_limit("login_fail", otp_pin_key, max_hits=5, window_seconds=900)
        if not body.auth_verifier or not verify_verifier(body.auth_verifier, user.auth_verifier_hash):
            _record_rate_hit("login_fail", otp_pin_key, window_seconds=900)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Wrong Master PIN. Please check and try again.",
            )
        _clear_rate_hits("login_fail", otp_pin_key)
        normalized_gmail = user.main_gmail
        if body.channel == "sms":
            if user.phone_number:
                normalized_phone = user.phone_number
            else:
                try:
                    normalized_phone = normalize_phone_number(body.phone_number or "")
                except ValueError as exc:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
        else:
            normalized_phone = user.phone_number

    if body.channel == "sms" and (settings.sms_provider or "").strip().lower() == "firebase":
        if not settings.firebase_project_id:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="FIREBASE_PROJECT_ID is not configured on the server.",
            )
        return OtpChallengeResponse(
            challenge_id=None,
            purpose=body.purpose,
            channel="sms",
            main_gmail=normalized_gmail,
            masked_phone=mask_phone_number(normalized_phone) if normalized_phone else None,
            normalized_phone=normalized_phone,
            expires_in_seconds=settings.otp_expire_seconds,
            delivery="firebase",
            dev_otp=None,
        )

    challenge_id = str(uuid.uuid4())
    otp_code = generate_six_digit_otp()
    now = _now_ms()
    expires_at_ms = now + settings.otp_expire_seconds * 1000
    gmail_otp_hash = ""
    sms_otp_hash = ""
    dev_otp: str | None = None

    try:
        if body.channel == "sms":
            assert normalized_phone is not None
            delivery, dev_otp, external_sms_marker = deliver_sms_otp(normalized_phone, otp_code)
            sms_otp_hash = external_sms_marker or hash_otp(challenge_id, "sms", otp_code)
        else:
            delivery, dev_otp = deliver_gmail_otp(normalized_gmail, otp_code, body.purpose)
            gmail_otp_hash = hash_otp(challenge_id, "email", otp_code)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not deliver OTP: {exc}",
        )

    challenge = OtpChallengeModel(
        id=challenge_id,
        purpose=body.purpose,
        channel=body.channel,
        main_gmail=normalized_gmail,
        phone_number=normalized_phone,
        gmail_otp_hash=gmail_otp_hash,
        sms_otp_hash=sms_otp_hash,
        attempts=0,
        max_attempts=settings.otp_max_attempts,
        expires_at_ms=expires_at_ms,
        verified_at_ms=None,
        created_at_ms=now,
    )
    db.add(challenge)
    db.commit()

    return OtpChallengeResponse(
        challenge_id=challenge_id,
        purpose=body.purpose,
        channel=body.channel,
        main_gmail=normalized_gmail,
        masked_phone=mask_phone_number(normalized_phone) if normalized_phone else None,
        normalized_phone=normalized_phone,
        expires_in_seconds=settings.otp_expire_seconds,
        delivery=delivery,
        dev_otp=dev_otp,
    )


@app.post("/api/auth/setup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def setup_vault_user(body: SetupRequest, db: Session = Depends(get_db)):
    reload_settings_if_env_changed()
    normalized = body.main_gmail.strip().lower()
    existing = db.scalar(select(VaultUser).where(VaultUser.main_gmail == normalized))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Vault already exists for this Main Gmail. Please unlock/login instead.",
        )

    normalized_phone: str | None = None
    if body.phone_number and body.phone_number.strip():
        try:
            normalized_phone = normalize_phone_number(body.phone_number)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    if body.firebase_id_token:
        try:
            verified_phone = verify_firebase_id_token(body.firebase_id_token)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Firebase SMS verification failed: {exc}",
            )
        if normalized_phone and normalized_phone != verified_phone:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Verified phone number does not match the entered mobile number.",
            )
        phone_owner = db.scalar(select(VaultUser).where(VaultUser.phone_number == verified_phone))
        if phone_owner:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This mobile number is already linked to another vault.",
            )
        final_phone = verified_phone
    else:
        if not (body.otp_challenge_id and body.otp_code):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="OTP verification is required to create your vault.",
            )
        challenge = _verify_single_otp_challenge(
            db,
            challenge_id=body.otp_challenge_id,
            purpose="setup",
            main_gmail=normalized,
            otp_code=body.otp_code,
        )
        final_phone = challenge.phone_number or normalized_phone

    now = _now_ms()
    user = VaultUser(
        id=str(uuid.uuid4()),
        main_gmail=normalized,
        phone_number=final_phone,
        auth_verifier_hash=hash_verifier(body.auth_verifier),
        salt_base64=body.salt_base64,
        created_at_ms=now,
        updated_at_ms=now,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.main_gmail)
    device_trust_token = create_device_trust_token(user.id, user.main_gmail)
    return AuthResponse(
        access_token=token,
        device_trust_token=device_trust_token,
        main_gmail=user.main_gmail,
        phone_number=user.phone_number,
        salt_base64=user.salt_base64,
    )


@app.post("/api/auth/login", response_model=AuthResponse)
def login_vault_user(body: LoginRequest, request: Request, db: Session = Depends(get_db)):
    reload_settings_if_env_changed()
    normalized = body.main_gmail.strip().lower()
    login_key = f"{_client_ip(request)}:{normalized}"
    _check_rate_limit("login_fail", login_key, max_hits=5, window_seconds=900)
    user = db.scalar(select(VaultUser).where(VaultUser.main_gmail == normalized))
    if not user or not verify_verifier(body.auth_verifier, user.auth_verifier_hash):
        _record_rate_hit("login_fail", login_key, window_seconds=900)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Main Gmail or Master PIN.",
        )
    _clear_rate_hits("login_fail", login_key)

    trusted = bool(
        body.device_trust_token
        and verify_device_trust_token(body.device_trust_token, user.id, user.main_gmail)
    )
    if not trusted:
        if body.firebase_id_token:
            try:
                verified_phone = verify_firebase_id_token(body.firebase_id_token)
            except Exception as exc:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail=f"Firebase SMS verification failed: {exc}",
                )
            if user.phone_number and user.phone_number != verified_phone:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Phone number does not match this vault account.",
                )
            if not user.phone_number:
                user.phone_number = verified_phone
                user.updated_at_ms = _now_ms()
            db.commit()
        else:
            if not (body.otp_challenge_id and body.otp_code):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="OTP verification required for initial login.",
                )
            challenge = _verify_single_otp_challenge(
                db,
                challenge_id=body.otp_challenge_id,
                purpose="login",
                main_gmail=normalized,
                otp_code=body.otp_code,
            )
            if not user.phone_number and challenge.phone_number:
                user.phone_number = challenge.phone_number
                user.updated_at_ms = _now_ms()
            db.commit()

    token = create_access_token(user.id, user.main_gmail)
    device_trust_token = create_device_trust_token(user.id, user.main_gmail)
    return AuthResponse(
        access_token=token,
        device_trust_token=device_trust_token,
        main_gmail=user.main_gmail,
        phone_number=user.phone_number,
        salt_base64=user.salt_base64,
    )


@app.put("/api/auth/pin", response_model=AuthResponse)
def change_master_pin(
    body: ChangePinRequest,
    current_user: VaultUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_verifier(body.current_auth_verifier, current_user.auth_verifier_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current Master PIN is incorrect.",
        )

    now = _now_ms()
    stmt = (
        select(VaultAccountModel)
        .where(VaultAccountModel.user_id == current_user.id)
        .options(selectinload(VaultAccountModel.history))
    )
    existing_rows = {row.id: row for row in db.scalars(stmt).all()}

    for acc_in in body.accounts:
        row = existing_rows.get(acc_in.id)
        if not row:
            continue
        row.encrypted_password = acc_in.encrypted_password
        row.password_iv = acc_in.password_iv
        row.encrypted_notes = acc_in.encrypted_notes
        row.notes_iv = acc_in.notes_iv

        hist_map = {h.id: h for h in row.history}
        for hist_in in acc_in.history:
            h_row = hist_map.get(hist_in.id)
            if h_row:
                h_row.encrypted_password = hist_in.encrypted_password
                h_row.password_iv = hist_in.password_iv

    current_user.auth_verifier_hash = hash_verifier(body.new_auth_verifier)
    current_user.salt_base64 = body.new_salt_base64
    current_user.updated_at_ms = now
    db.commit()
    db.refresh(current_user)

    token = create_access_token(current_user.id, current_user.main_gmail)
    device_trust_token = create_device_trust_token(current_user.id, current_user.main_gmail)
    return AuthResponse(
        access_token=token,
        device_trust_token=device_trust_token,
        main_gmail=current_user.main_gmail,
        phone_number=current_user.phone_number,
        salt_base64=current_user.salt_base64,
    )


@app.delete("/api/auth/account", status_code=status.HTTP_204_NO_CONTENT)
def delete_vault_account(
    current_user: VaultUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.delete(current_user)
    db.commit()
    return None


@app.get("/api/accounts", response_model=list[AccountOut])
def list_accounts(
    current_user: VaultUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(VaultAccountModel)
        .where(VaultAccountModel.user_id == current_user.id)
        .options(selectinload(VaultAccountModel.history))
        .order_by(desc(VaultAccountModel.updated_at_ms))
    )
    rows = db.scalars(stmt).all()
    return [
        _to_account_out(row)
        for row in rows
        if not _is_banking_account(row.category, row.app_name)
    ]


@app.post("/api/accounts", response_model=AccountOut, status_code=status.HTTP_201_CREATED)
def create_account(
    body: AccountUpsertIn,
    current_user: VaultUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if _is_banking_account(body.category, body.app_name):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Banking passwords are excluded and cannot be saved.",
        )
    now = _now_ms()
    account_id = body.id or str(uuid.uuid4())
    existing = db.get(VaultAccountModel, account_id)
    if existing and existing.user_id != current_user.id:
        account_id = str(uuid.uuid4())

    row = VaultAccountModel(
        id=account_id,
        user_id=current_user.id,
        app_name=body.app_name.strip(),
        category=body.category.strip() or "Other",
        gmail=body.gmail.strip().lower(),
        username=body.username.strip(),
        encrypted_password=body.encrypted_password,
        password_iv=body.password_iv,
        encrypted_notes=body.encrypted_notes,
        notes_iv=body.notes_iv,
        created_at_ms=body.created_at_ms or now,
        updated_at_ms=body.updated_at_ms or now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _to_account_out(row)


@app.put("/api/accounts/{account_id}", response_model=AccountOut)
def update_account(
    account_id: str,
    body: AccountUpsertIn,
    current_user: VaultUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if _is_banking_account(body.category, body.app_name):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Banking passwords are excluded and cannot be saved.",
        )
    stmt = (
        select(VaultAccountModel)
        .where(
            VaultAccountModel.id == account_id,
            VaultAccountModel.user_id == current_user.id,
        )
        .options(selectinload(VaultAccountModel.history))
    )
    row = db.scalar(stmt)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

    now = _now_ms()
    password_changed = (
        row.encrypted_password != body.encrypted_password
        or row.password_iv != body.password_iv
    )
    if password_changed:
        history_entry = PasswordHistoryModel(
            id=str(uuid.uuid4()),
            account_id=row.id,
            encrypted_password=row.encrypted_password,
            password_iv=row.password_iv,
            changed_at_ms=now,
        )
        db.add(history_entry)

    row.app_name = body.app_name.strip()
    row.category = body.category.strip() or row.category
    row.gmail = body.gmail.strip().lower()
    row.username = body.username.strip()
    row.encrypted_password = body.encrypted_password
    row.password_iv = body.password_iv
    row.encrypted_notes = body.encrypted_notes
    row.notes_iv = body.notes_iv
    row.updated_at_ms = body.updated_at_ms or now

    db.commit()
    db.refresh(row)
    return _to_account_out(row)


@app.delete("/api/accounts/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    account_id: str,
    current_user: VaultUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.scalar(
        select(VaultAccountModel).where(
            VaultAccountModel.id == account_id,
            VaultAccountModel.user_id == current_user.id,
        )
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    db.delete(row)
    db.commit()
    return None


@app.delete("/api/accounts/{account_id}/history/{history_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_password_history_entry(
    account_id: str,
    history_id: str,
    current_user: VaultUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    acc = db.scalar(
        select(VaultAccountModel).where(
            VaultAccountModel.id == account_id,
            VaultAccountModel.user_id == current_user.id,
        )
    )
    if not acc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

    hist = db.scalar(
        select(PasswordHistoryModel).where(
            PasswordHistoryModel.id == history_id,
            PasswordHistoryModel.account_id == acc.id,
        )
    )
    if not hist:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="History entry not found")

    db.delete(hist)
    db.commit()
    return None


@app.post("/api/accounts/import", response_model=list[AccountOut])
def bulk_import_accounts(
    body: BulkImportRequest,
    current_user: VaultUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = _now_ms()
    existing_ids = set(
        db.scalars(
            select(VaultAccountModel.id).where(VaultAccountModel.user_id == current_user.id)
        ).all()
    )

    for item in body.accounts:
        if _is_banking_account(item.category, item.app_name):
            continue
        acc_id = item.id or str(uuid.uuid4())
        if acc_id in existing_ids:
            continue
        db.add(
            VaultAccountModel(
                id=acc_id,
                user_id=current_user.id,
                app_name=item.app_name.strip(),
                category=item.category.strip() or "Other",
                gmail=item.gmail.strip().lower(),
                username=item.username.strip(),
                encrypted_password=item.encrypted_password,
                password_iv=item.password_iv,
                encrypted_notes=item.encrypted_notes,
                notes_iv=item.notes_iv,
                created_at_ms=item.created_at_ms or now,
                updated_at_ms=item.updated_at_ms or now,
            )
        )
        existing_ids.add(acc_id)

    db.commit()
    return list_accounts(current_user=current_user, db=db)
