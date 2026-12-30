import os

os.environ["ONEVAULT_SKIP_STARTUP_DB"] = "1"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import settings
from app.database import Base, get_db
from app.main import app


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.setattr(settings, "sms_provider", "")
    monkeypatch.setattr(settings, "smtp_user", "")
    monkeypatch.setattr(settings, "otp_dev_mode", True)
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def test_full_vault_lifecycle_with_password_history(client: TestClient):
    # 1. Health check
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    # 2. Salt before setup
    res = client.get("/api/auth/salt", params={"main_gmail": "Ravi.Main@gmail.com"})
    assert res.status_code == 200
    assert res.json()["exists"] is False

    # 3. Request SMS OTP for setup (single channel)
    otp_setup_res = client.post(
        "/api/auth/otp/request",
        json={
            "purpose": "setup",
            "channel": "sms",
            "main_gmail": "Ravi.Main@gmail.com",
            "phone_number": "9876543210",
        },
    )
    assert otp_setup_res.status_code == 200
    otp_setup_data = otp_setup_res.json()
    assert otp_setup_data["channel"] == "sms"
    assert otp_setup_data["masked_phone"].endswith("3210")
    assert len(otp_setup_data["dev_otp"]) == 6

    # 3b. Wrong OTP fails
    bad_setup = client.post(
        "/api/auth/setup",
        json={
            "main_gmail": "Ravi.Main@gmail.com",
            "phone_number": "9876543210",
            "auth_verifier": "verifier_hash_1234567890",
            "salt_base64": "c2FsdDEyMzQ1Njc4OTA=",
            "otp_challenge_id": otp_setup_data["challenge_id"],
            "otp_code": "000000",
        },
    )
    assert bad_setup.status_code == 401

    # 3c. Setup user vault with valid SMS OTP
    setup_res = client.post(
        "/api/auth/setup",
        json={
            "main_gmail": "Ravi.Main@gmail.com",
            "phone_number": "9876543210",
            "auth_verifier": "verifier_hash_1234567890",
            "salt_base64": "c2FsdDEyMzQ1Njc4OTA=",
            "otp_challenge_id": otp_setup_data["challenge_id"],
            "otp_code": otp_setup_data["dev_otp"],
        },
    )
    assert setup_res.status_code == 201
    token = setup_res.json()["access_token"]
    device_trust_token = setup_res.json()["device_trust_token"]
    assert setup_res.json()["main_gmail"] == "ravi.main@gmail.com"
    assert setup_res.json()["phone_number"] == "+919876543210"

    # 4. Duplicate setup OTP request fails
    dup_res = client.post(
        "/api/auth/otp/request",
        json={
            "purpose": "setup",
            "channel": "email",
            "main_gmail": "ravi.main@gmail.com",
        },
    )
    assert dup_res.status_code == 409

    # 5. Wrong verifier login fails
    bad_login = client.post(
        "/api/auth/login",
        json={
            "main_gmail": "ravi.main@gmail.com",
            "auth_verifier": "wrong_verifier_00000000",
        },
    )
    assert bad_login.status_code == 401

    # 5b. Fresh login without OTP or device_trust_token requires OTP (403)
    no_otp_login = client.post(
        "/api/auth/login",
        json={
            "main_gmail": "ravi.main@gmail.com",
            "auth_verifier": "verifier_hash_1234567890",
        },
    )
    assert no_otp_login.status_code == 403

    # 6. Fresh login via Email OTP option succeeds
    salt_res = client.get("/api/auth/salt", params={"phone_number": "9876543210"})
    assert salt_res.json()["exists"] is True
    assert salt_res.json()["main_gmail"] == "ravi.main@gmail.com"
    assert salt_res.json()["has_phone"] is True
    assert salt_res.json()["salt_base64"] == "c2FsdDEyMzQ1Njc4OTA="

    otp_login_res = client.post(
        "/api/auth/otp/request",
        json={
            "purpose": "login",
            "channel": "email",
            "main_gmail": "ravi.main@gmail.com",
            "auth_verifier": "verifier_hash_1234567890",
        },
    )
    assert otp_login_res.status_code == 200
    otp_login_data = otp_login_res.json()
    assert otp_login_data["channel"] == "email"

    good_login = client.post(
        "/api/auth/login",
        json={
            "main_gmail": "ravi.main@gmail.com",
            "auth_verifier": "verifier_hash_1234567890",
            "otp_challenge_id": otp_login_data["challenge_id"],
            "otp_code": otp_login_data["dev_otp"],
        },
    )
    assert good_login.status_code == 200

    # 6b. Fresh login via Mobile Number OTP option (lookup by phone) succeeds
    otp_sms_login = client.post(
        "/api/auth/otp/request",
        json={
            "purpose": "login",
            "channel": "sms",
            "phone_number": "9876543210",
            "auth_verifier": "verifier_hash_1234567890",
        },
    )
    assert otp_sms_login.status_code == 200
    sms_login_data = otp_sms_login.json()
    assert sms_login_data["main_gmail"] == "ravi.main@gmail.com"
    good_sms_login = client.post(
        "/api/auth/login",
        json={
            "main_gmail": sms_login_data["main_gmail"],
            "auth_verifier": "verifier_hash_1234567890",
            "otp_challenge_id": sms_login_data["challenge_id"],
            "otp_code": sms_login_data["dev_otp"],
        },
    )
    assert good_sms_login.status_code == 200

    # 6c. Subsequent 4-digit PIN unlock with device_trust_token succeeds without OTP
    trusted_unlock = client.post(
        "/api/auth/login",
        json={
            "main_gmail": "ravi.main@gmail.com",
            "auth_verifier": "verifier_hash_1234567890",
            "device_trust_token": device_trust_token,
        },
    )
    assert trusted_unlock.status_code == 200
    headers = {"Authorization": f"Bearer {token}"}

    # 7. Starts completely empty (no default dummy accounts)
    list_res = client.get("/api/accounts", headers=headers)
    assert list_res.status_code == 200
    assert list_res.json() == []

    # 8. Create encrypted account
    create_res = client.post(
        "/api/accounts",
        headers=headers,
        json={
            "app_name": "Instagram",
            "category": "Social",
            "gmail": "ravi.main@gmail.com",
            "username": "@ravi",
            "encrypted_password": "cipher_v1_password",
            "password_iv": "iv_v1_123456",
            "encrypted_notes": "cipher_notes",
            "notes_iv": "iv_notes_123",
        },
    )
    assert create_res.status_code == 201
    acc_id = create_res.json()["id"]

    # 9. Update password -> previous ciphertext moves to password_history automatically
    upd_res = client.put(
        f"/api/accounts/{acc_id}",
        headers=headers,
        json={
            "app_name": "Instagram",
            "category": "Social",
            "gmail": "ravi.main@gmail.com",
            "username": "@ravi",
            "encrypted_password": "cipher_v2_password",
            "password_iv": "iv_v2_654321",
            "encrypted_notes": "cipher_notes",
            "notes_iv": "iv_notes_123",
        },
    )
    assert upd_res.status_code == 200
    body = upd_res.json()
    assert body["encrypted_password"] == "cipher_v2_password"
    assert len(body["history"]) == 1
    assert body["history"][0]["encrypted_password"] == "cipher_v1_password"

    # 10. Delete individual saved account
    del_res = client.delete(f"/api/accounts/{acc_id}", headers=headers)
    assert del_res.status_code == 204
    assert client.get("/api/accounts", headers=headers).json() == []

    # 11. Delete vault user account permanently
    del_user_res = client.delete("/api/auth/account", headers=headers)
    assert del_user_res.status_code == 204
    after_del_salt = client.get("/api/auth/salt", params={"main_gmail": "ravi.main@gmail.com"})
    assert after_del_salt.json()["exists"] is False


def test_twilio_trial_572006_falls_back_to_verify_api(client: TestClient, monkeypatch):
    import app.otp_service as otp_service

    monkeypatch.setattr(settings, "sms_provider", "twilio")
    monkeypatch.setattr(settings, "twilio_account_sid", "ACtest")
    monkeypatch.setattr(settings, "twilio_auth_token", "tokentest")
    monkeypatch.setattr(settings, "twilio_from_number", "+17372212163")
    monkeypatch.setattr(otp_service, "_cached_verify_service_sid", None)

    class FakeResp:
        def __init__(self, status_code, payload):
            self.status_code = status_code
            self._payload = payload
            self.text = str(payload)

        def json(self):
            return self._payload

    def fake_get(url, **_kwargs):
        assert "verify.twilio.com/v2/Services" in url
        return FakeResp(200, {"services": [{"friendly_name": "OneVault", "sid": "VAtest123"}]})

    def fake_post(url, **kwargs):
        if "Messages.json" in url:
            return FakeResp(400, {"code": 572006, "message": "Invalid template name"})
        if url.endswith("/Verifications"):
            return FakeResp(201, {"sid": "VE123", "status": "pending"})
        if url.endswith("/VerificationCheck"):
            ok = kwargs["data"]["Code"] == "654321"
            return FakeResp(200, {"status": "approved" if ok else "pending", "valid": ok})
        raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr(otp_service._http_client, "get", fake_get)
    monkeypatch.setattr(otp_service._http_client, "post", fake_post)

    otp_res = client.post(
        "/api/auth/otp/request",
        json={
            "purpose": "setup",
            "channel": "sms",
            "main_gmail": "trial@gmail.com",
            "phone_number": "9876543210",
        },
    )
    assert otp_res.status_code == 200
    data = otp_res.json()
    assert data["delivery"] == "twilio_verify"
    assert data["dev_otp"] is None

    setup_res = client.post(
        "/api/auth/setup",
        json={
            "main_gmail": "trial@gmail.com",
            "phone_number": "9876543210",
            "auth_verifier": "verifier_hash_1234567890",
            "salt_base64": "c2FsdDEyMzQ1Njc4OTA=",
            "otp_challenge_id": data["challenge_id"],
            "otp_code": "654321",
        },
    )
    assert setup_res.status_code == 201


def test_firebase_phone_auth_setup_and_login(client: TestClient, monkeypatch):
    import app.otp_service as otp_service

    monkeypatch.setattr(settings, "sms_provider", "firebase")
    monkeypatch.setattr(settings, "firebase_project_id", "onevault-ed6be")

    def fake_verify_firebase(id_token: str) -> str:
        assert id_token == "valid_firebase_token"
        return "+919876543210"

    monkeypatch.setattr("app.main.verify_firebase_id_token", fake_verify_firebase)

    req_res = client.post(
        "/api/auth/otp/request",
        json={
            "purpose": "setup",
            "channel": "sms",
            "main_gmail": "fb@gmail.com",
            "phone_number": "9876543210",
        },
    )
    assert req_res.status_code == 200
    req_data = req_res.json()
    assert req_data["delivery"] == "firebase"
    assert req_data["normalized_phone"] == "+919876543210"

    setup_res = client.post(
        "/api/auth/setup",
        json={
            "main_gmail": "fb@gmail.com",
            "phone_number": "9876543210",
            "auth_verifier": "verifier_hash_1234567890",
            "salt_base64": "c2FsdDEyMzQ1Njc4OTA=",
            "firebase_id_token": "valid_firebase_token",
        },
    )
    assert setup_res.status_code == 201
    assert setup_res.json()["phone_number"] == "+919876543210"

    login_res = client.post(
        "/api/auth/login",
        json={
            "main_gmail": "fb@gmail.com",
            "auth_verifier": "verifier_hash_1234567890",
            "firebase_id_token": "valid_firebase_token",
        },
    )
    assert login_res.status_code == 200


def test_otp_edge_cases_and_bulk_import(client: TestClient):
    # Unknown account on login OTP returns 404
    missing_res = client.post(
        "/api/auth/otp/request",
        json={
            "purpose": "login",
            "channel": "email",
            "main_gmail": "nobody@gmail.com",
            "auth_verifier": "verifier_hash_1234567890",
        },
    )
    assert missing_res.status_code == 404

    # Setup via email-only (no phone number)
    otp_res = client.post(
        "/api/auth/otp/request",
        json={"purpose": "setup", "channel": "email", "main_gmail": "edge@gmail.com"},
    )
    assert otp_res.status_code == 200
    cid = otp_res.json()["challenge_id"]
    otp = otp_res.json()["dev_otp"]

    setup_res = client.post(
        "/api/auth/setup",
        json={
            "main_gmail": "edge@gmail.com",
            "auth_verifier": "verifier_hash_1234567890",
            "salt_base64": "c2FsdDEyMzQ1Njc4OTA=",
            "otp_challenge_id": cid,
            "otp_code": otp,
        },
    )
    assert setup_res.status_code == 201
    token = setup_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Reusing already-verified OTP challenge is rejected
    reuse_res = client.post(
        "/api/auth/setup",
        json={
            "main_gmail": "edge2@gmail.com",
            "auth_verifier": "verifier_hash_1234567890",
            "salt_base64": "c2FsdDEyMzQ1Njc4OTA=",
            "otp_challenge_id": cid,
            "otp_code": otp,
        },
    )
    assert reuse_res.status_code == 401

    # Wrong PIN during login OTP request returns 401
    wrong_pin_otp = client.post(
        "/api/auth/otp/request",
        json={
            "purpose": "login",
            "channel": "email",
            "main_gmail": "edge@gmail.com",
            "auth_verifier": "wrong_verifier_00000000",
        },
    )
    assert wrong_pin_otp.status_code == 401

    # Bulk import deduplicates existing IDs
    imp1 = client.post(
        "/api/accounts/import",
        headers=headers,
        json={
            "accounts": [
                {
                    "id": "acc-1",
                    "app_name": "GitHub",
                    "category": "Work",
                    "gmail": "edge@gmail.com",
                    "username": "edge",
                    "encrypted_password": "c1",
                    "password_iv": "iv1234",
                }
            ]
        },
    )
    assert imp1.status_code == 200
    assert len(imp1.json()) == 1

    imp2 = client.post(
        "/api/accounts/import",
        headers=headers,
        json={
            "accounts": [
                {
                    "id": "acc-1",
                    "app_name": "GitHub",
                    "category": "Work",
                    "gmail": "edge@gmail.com",
                    "username": "edge",
                    "encrypted_password": "c1",
                    "password_iv": "iv1234",
                }
            ]
        },
    )
    assert imp2.status_code == 200
    assert len(imp2.json()) == 1

    # Update password to create history, then update Master PIN & remove history entry
    upd_res = client.put(
        "/api/accounts/acc-1",
        headers=headers,
        json={
            "app_name": "GitHub",
            "category": "Work",
            "gmail": "edge@gmail.com",
            "username": "edge",
            "encrypted_password": "c2",
            "password_iv": "iv2234",
        },
    )
    assert upd_res.status_code == 200
    hist_id = upd_res.json()["history"][0]["id"]

    # Wrong current verifier fails PIN change
    bad_pin = client.put(
        "/api/auth/pin",
        headers=headers,
        json={
            "current_auth_verifier": "wrong_verifier_00000000",
            "new_auth_verifier": "new_verifier_hash_123456",
            "new_salt_base64": "bmV3X3NhbHRfMTIzNDU2",
            "accounts": [],
        },
    )
    assert bad_pin.status_code == 401

    # Valid Master PIN update re-encrypts accounts + history and issues fresh trust token
    good_pin = client.put(
        "/api/auth/pin",
        headers=headers,
        json={
            "current_auth_verifier": "verifier_hash_1234567890",
            "new_auth_verifier": "new_verifier_hash_123456",
            "new_salt_base64": "bmV3X3NhbHRfMTIzNDU2",
            "accounts": [
                {
                    "id": "acc-1",
                    "encrypted_password": "c2_reencrypted",
                    "password_iv": "iv_re_1",
                    "encrypted_notes": "",
                    "notes_iv": "",
                    "history": [
                        {
                            "id": hist_id,
                            "encrypted_password": "c1_reencrypted",
                            "password_iv": "iv_re_h1",
                            "changed_at_ms": 1,
                        }
                    ],
                }
            ],
        },
    )
    assert good_pin.status_code == 200
    new_headers = {"Authorization": f"Bearer {good_pin.json()['access_token']}"}
    new_trust = good_pin.json()["device_trust_token"]

    # Login works with new verifier + trust token
    trusted_login = client.post(
        "/api/auth/login",
        json={
            "main_gmail": "edge@gmail.com",
            "auth_verifier": "new_verifier_hash_123456",
            "device_trust_token": new_trust,
        },
    )
    assert trusted_login.status_code == 200

    # Remove old password history entry
    del_hist = client.delete(f"/api/accounts/acc-1/history/{hist_id}", headers=new_headers)
    assert del_hist.status_code == 204
    listed = client.get("/api/accounts", headers=new_headers).json()
    assert listed[0]["encrypted_password"] == "c2_reencrypted"
    assert listed[0]["history"] == []

    # Banking passwords are strictly blocked on backend
    bank_res = client.post(
        "/api/accounts",
        headers=new_headers,
        json={
            "app_name": "HDFC Bank",
            "category": "Banking",
            "gmail": "edge@gmail.com",
            "username": "cust123",
            "encrypted_password": "c_bank",
            "password_iv": "iv_bank",
        },
    )
    assert bank_res.status_code == 400
    bank_name_res = client.post(
        "/api/accounts",
        headers=new_headers,
        json={
            "app_name": "SBI NetBanking",
            "category": "Other",
            "gmail": "edge@gmail.com",
            "username": "sbiuser",
            "encrypted_password": "c_bank2",
            "password_iv": "iv_bank2",
        },
    )
    assert bank_name_res.status_code == 400

    # Security: device_trust_token cannot be used as an API access token
    trust_as_bearer = client.get(
        "/api/accounts",
        headers={"Authorization": f"Bearer {new_trust}"},
    )
    assert trust_as_bearer.status_code == 401

    # Security: Brute-force rate limit locks after 5 wrong PIN login attempts
    for _ in range(5):
        bad = client.post(
            "/api/auth/login",
            json={
                "main_gmail": "edge@gmail.com",
                "auth_verifier": "wrong_verifier_00000000",
            },
        )
        assert bad.status_code == 401
    throttled = client.post(
        "/api/auth/login",
        json={
            "main_gmail": "edge@gmail.com",
            "auth_verifier": "wrong_verifier_00000000",
        },
    )
    assert throttled.status_code == 429

    # Security: Brute-force rate limit also locks /api/auth/otp/request on repeated wrong PINs
    otp_throttled = client.post(
        "/api/auth/otp/request",
        json={
            "purpose": "login",
            "channel": "email",
            "main_gmail": "edge@gmail.com",
            "auth_verifier": "wrong_verifier_00000000",
        },
    )
    assert otp_throttled.status_code == 429
