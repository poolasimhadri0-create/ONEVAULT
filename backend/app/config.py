import os
from pathlib import Path
from urllib.parse import quote_plus
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    mysql_host: str = "localhost"
    mysql_port: int = 3306
    mysql_user: str = "root"
    mysql_password: str = ""
    mysql_database: str = "onevault_db"

    database_url: str | None = None
    jwt_secret: str = "onevault-local-dev-secret-change-for-prod-2026"
    jwt_expire_minutes: int = 1440
    device_trust_expire_days: int = 365
    cors_origins: str = "http://localhost:5173,http://localhost:5174"

    # OTP & Dual-Channel Verification (Gmail SMTP + Mobile SMS)
    otp_expire_seconds: int = 300
    otp_max_attempts: int = 5
    otp_dev_mode: bool = True

    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_app_password: str = ""
    smtp_from_name: str = "OneVault Security"

    sms_provider: str = ""  # "twilio" | "twilio_verify" | "" (dev preview)
    firebase_project_id: str = ""
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""
    twilio_verify_service_sid: str = ""

    @property
    def sqlalchemy_database_url(self) -> str:
        if self.database_url:
            return self.database_url
        user = quote_plus(self.mysql_user)
        password = quote_plus(self.mysql_password)
        return (
            f"mysql+pymysql://{user}:{password}@"
            f"{self.mysql_host}:{self.mysql_port}/{self.mysql_database}?charset=utf8mb4"
        )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
_last_env_mtime: float | None = _ENV_PATH.stat().st_mtime if _ENV_PATH.exists() else None


def reload_settings_if_env_changed() -> None:
    """Reload mutable runtime settings if backend/.env was modified while server is running."""
    global _last_env_mtime
    if os.getenv("ONEVAULT_SKIP_STARTUP_DB") == "1" or not _ENV_PATH.exists():
        return
    mtime = _ENV_PATH.stat().st_mtime
    if _last_env_mtime is not None and mtime == _last_env_mtime:
        return
    _last_env_mtime = mtime
    fresh = Settings(_env_file=str(_ENV_PATH))
    for field_name in type(settings).model_fields:
        setattr(settings, field_name, getattr(fresh, field_name))
