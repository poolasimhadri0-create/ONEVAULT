from datetime import datetime, timedelta, timezone
import hashlib

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import VaultUser

bearer_scheme = HTTPBearer(auto_error=False)


def _normalize_verifier(verifier: str) -> bytes:
    return hashlib.sha256(verifier.encode("utf-8")).hexdigest().encode("utf-8")


def hash_verifier(verifier: str) -> str:
    hashed = bcrypt.hashpw(_normalize_verifier(verifier), bcrypt.gensalt())
    return hashed.decode("utf-8")


def verify_verifier(verifier: str, stored_hash: str) -> bool:
    return bcrypt.checkpw(_normalize_verifier(verifier), stored_hash.encode("utf-8"))


def create_access_token(user_id: str, main_gmail: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "gmail": main_gmail,
        "typ": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.jwt_expire_minutes)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def create_device_trust_token(user_id: str, main_gmail: str) -> str:
    """Long-lived token issued after Gmail + SMS OTP verification so PIN unlocks skip OTP."""
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "gmail": main_gmail,
        "typ": "device_trust",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=settings.device_trust_expire_days)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def verify_device_trust_token(token: str, user_id: str, main_gmail: str) -> bool:
    try:
        decoded = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
        return (
            decoded.get("typ") == "device_trust"
            and decoded.get("sub") == user_id
            and decoded.get("gmail") == main_gmail
        )
    except Exception:
        return False


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> VaultUser:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token required",
        )
    try:
        decoded = jwt.decode(
            credentials.credentials,
            settings.jwt_secret,
            algorithms=["HS256"],
            options={"require": ["sub", "exp", "typ"]},
        )
        if decoded.get("typ") != "access":
            raise ValueError("Invalid token type")
        user_id = decoded.get("sub")
        if not user_id:
            raise ValueError("Missing sub")
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    user = db.get(VaultUser, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User vault not found",
        )
    return user
