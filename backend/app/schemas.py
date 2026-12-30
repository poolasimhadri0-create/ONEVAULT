from typing import Literal
from pydantic import BaseModel, Field


class OtpRequest(BaseModel):
    purpose: Literal["setup", "login"]
    channel: Literal["sms", "email"]
    main_gmail: str | None = Field(default=None, max_length=255)
    phone_number: str | None = Field(default=None, max_length=32)
    auth_verifier: str | None = Field(default=None, min_length=16, max_length=256)


class OtpChallengeResponse(BaseModel):
    challenge_id: str | None = None
    purpose: Literal["setup", "login"]
    channel: Literal["sms", "email"]
    main_gmail: str
    masked_phone: str | None = None
    normalized_phone: str | None = None
    expires_in_seconds: int
    delivery: str
    dev_otp: str | None = None


class SetupRequest(BaseModel):
    main_gmail: str = Field(min_length=5, max_length=255)
    phone_number: str | None = Field(default=None, max_length=32)
    auth_verifier: str = Field(min_length=16, max_length=256)
    salt_base64: str = Field(min_length=8, max_length=128)
    otp_challenge_id: str | None = Field(default=None, max_length=64)
    otp_code: str | None = Field(default=None, max_length=6)
    firebase_id_token: str | None = Field(default=None, max_length=4096)


class LoginRequest(BaseModel):
    main_gmail: str = Field(min_length=5, max_length=255)
    auth_verifier: str = Field(min_length=16, max_length=256)
    phone_number: str | None = Field(default=None, max_length=32)
    otp_challenge_id: str | None = Field(default=None, max_length=64)
    otp_code: str | None = Field(default=None, max_length=6)
    firebase_id_token: str | None = Field(default=None, max_length=4096)
    device_trust_token: str | None = Field(default=None, max_length=2048)


class AuthResponse(BaseModel):
    access_token: str
    device_trust_token: str
    token_type: str = "bearer"
    main_gmail: str
    phone_number: str | None = None
    salt_base64: str


class SaltResponse(BaseModel):
    exists: bool
    main_gmail: str
    salt_base64: str | None = None
    has_phone: bool = False
    masked_phone: str | None = None


class PasswordHistoryOut(BaseModel):
    id: str
    encrypted_password: str
    password_iv: str
    changed_at_ms: int


class AccountUpsertIn(BaseModel):
    id: str | None = Field(default=None, max_length=64)
    app_name: str = Field(min_length=1, max_length=255)
    category: str = Field(default="Other", max_length=64)
    gmail: str = Field(min_length=3, max_length=255)
    username: str = Field(default="", max_length=255)
    encrypted_password: str = Field(min_length=1, max_length=4096)
    password_iv: str = Field(min_length=4, max_length=64)
    encrypted_notes: str = Field(default="", max_length=8192)
    notes_iv: str = Field(default="", max_length=64)
    created_at_ms: int | None = None
    updated_at_ms: int | None = None


class AccountOut(BaseModel):
    id: str
    app_name: str
    category: str
    gmail: str
    username: str
    encrypted_password: str
    password_iv: str
    encrypted_notes: str
    notes_iv: str
    created_at_ms: int
    updated_at_ms: int
    history: list[PasswordHistoryOut] = []


class BulkImportRequest(BaseModel):
    accounts: list[AccountUpsertIn] = Field(max_length=500)


class ChangePinHistoryIn(BaseModel):
    id: str = Field(max_length=64)
    encrypted_password: str = Field(min_length=1, max_length=4096)
    password_iv: str = Field(min_length=4, max_length=64)
    changed_at_ms: int


class ChangePinAccountIn(BaseModel):
    id: str = Field(max_length=64)
    encrypted_password: str = Field(min_length=1, max_length=4096)
    password_iv: str = Field(min_length=4, max_length=64)
    encrypted_notes: str = Field(default="", max_length=8192)
    notes_iv: str = Field(default="", max_length=64)
    history: list[ChangePinHistoryIn] = Field(default_factory=list, max_length=200)


class ChangePinRequest(BaseModel):
    current_auth_verifier: str = Field(min_length=16, max_length=256)
    new_auth_verifier: str = Field(min_length=16, max_length=256)
    new_salt_base64: str = Field(min_length=8, max_length=128)
    accounts: list[ChangePinAccountIn] = Field(default_factory=list, max_length=1000)


class HealthResponse(BaseModel):
    status: str
    database: str
