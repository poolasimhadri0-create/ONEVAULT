CREATE DATABASE IF NOT EXISTS onevault_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE onevault_db;

CREATE TABLE IF NOT EXISTS vault_users (
    id VARCHAR(36) PRIMARY KEY,
    main_gmail VARCHAR(255) NOT NULL UNIQUE,
    phone_number VARCHAR(32) NULL,
    auth_verifier_hash VARCHAR(255) NOT NULL,
    salt_base64 VARCHAR(128) NOT NULL,
    created_at_ms BIGINT NOT NULL,
    updated_at_ms BIGINT NOT NULL,
    INDEX idx_vault_users_phone (phone_number)
);

CREATE TABLE IF NOT EXISTS otp_challenges (
    id VARCHAR(36) PRIMARY KEY,
    purpose VARCHAR(16) NOT NULL,
    channel VARCHAR(16) NOT NULL DEFAULT 'email',
    main_gmail VARCHAR(255) NOT NULL,
    phone_number VARCHAR(32) NULL,
    gmail_otp_hash VARCHAR(128) NOT NULL DEFAULT '',
    sms_otp_hash VARCHAR(128) NOT NULL DEFAULT '',
    attempts INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 5,
    expires_at_ms BIGINT NOT NULL,
    verified_at_ms BIGINT NULL,
    created_at_ms BIGINT NOT NULL,
    INDEX idx_otp_challenges_gmail (main_gmail)
);

CREATE TABLE IF NOT EXISTS vault_accounts (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    app_name VARCHAR(255) NOT NULL,
    category VARCHAR(64) NOT NULL DEFAULT 'Other',
    gmail VARCHAR(255) NOT NULL,
    username VARCHAR(255) NOT NULL DEFAULT '',
    encrypted_password TEXT NOT NULL,
    password_iv VARCHAR(64) NOT NULL,
    encrypted_notes TEXT NOT NULL DEFAULT '',
    notes_iv VARCHAR(64) NOT NULL DEFAULT '',
    created_at_ms BIGINT NOT NULL,
    updated_at_ms BIGINT NOT NULL,
    CONSTRAINT fk_vault_accounts_user
        FOREIGN KEY (user_id) REFERENCES vault_users(id) ON DELETE CASCADE,
    INDEX idx_vault_accounts_user (user_id),
    INDEX idx_vault_accounts_gmail (gmail)
);

CREATE TABLE IF NOT EXISTS password_history (
    id VARCHAR(36) PRIMARY KEY,
    account_id VARCHAR(36) NOT NULL,
    encrypted_password TEXT NOT NULL,
    password_iv VARCHAR(64) NOT NULL,
    changed_at_ms BIGINT NOT NULL,
    CONSTRAINT fk_password_history_account
        FOREIGN KEY (account_id) REFERENCES vault_accounts(id) ON DELETE CASCADE,
    INDEX idx_password_history_account (account_id)
);
