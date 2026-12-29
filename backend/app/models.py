import uuid
from sqlalchemy import BigInteger, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class VaultUser(Base):
    __tablename__ = "vault_users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    main_gmail: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    phone_number: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    auth_verifier_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    salt_base64: Mapped[str] = mapped_column(String(128), nullable=False)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)
    updated_at_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)

    accounts: Mapped[list["VaultAccountModel"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )


class OtpChallengeModel(Base):
    __tablename__ = "otp_challenges"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    purpose: Mapped[str] = mapped_column(String(16), nullable=False)
    channel: Mapped[str] = mapped_column(String(16), nullable=False, default="email")
    main_gmail: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    phone_number: Mapped[str | None] = mapped_column(String(32), nullable=True)
    gmail_otp_hash: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    sms_otp_hash: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    expires_at_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)
    verified_at_ms: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    created_at_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)


class VaultAccountModel(Base):
    __tablename__ = "vault_accounts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("vault_users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    app_name: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False, default="Other")
    gmail: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    username: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    encrypted_password: Mapped[str] = mapped_column(Text, nullable=False)
    password_iv: Mapped[str] = mapped_column(String(64), nullable=False)
    encrypted_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    notes_iv: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    created_at_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)
    updated_at_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)

    user: Mapped[VaultUser] = relationship(back_populates="accounts")
    history: Mapped[list["PasswordHistoryModel"]] = relationship(
        back_populates="account",
        cascade="all, delete-orphan",
        order_by="desc(PasswordHistoryModel.changed_at_ms)",
    )


class PasswordHistoryModel(Base):
    __tablename__ = "password_history"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    account_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("vault_accounts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    encrypted_password: Mapped[str] = mapped_column(Text, nullable=False)
    password_iv: Mapped[str] = mapped_column(String(64), nullable=False)
    changed_at_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)

    account: Mapped[VaultAccountModel] = relationship(back_populates="history")
