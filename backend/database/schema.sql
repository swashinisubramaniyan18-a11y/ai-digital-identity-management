CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- USERS
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id                SERIAL PRIMARY KEY,
  full_name         VARCHAR(100) NOT NULL,
  email             VARCHAR(255) NOT NULL UNIQUE,
  password_hash     TEXT NOT NULL,
  phone             VARCHAR(20),
  role              VARCHAR(20)  NOT NULL DEFAULT 'user',
  is_owner          BOOLEAN      NOT NULL DEFAULT FALSE,
  account_status    VARCHAR(20)  NOT NULL DEFAULT 'active',
  is_email_verified BOOLEAN      NOT NULL DEFAULT FALSE,
  is_phone_verified BOOLEAN      NOT NULL DEFAULT FALSE,
  totp_enabled      BOOLEAN      NOT NULL DEFAULT FALSE,
  totp_secret       TEXT,
  security_pin_hash TEXT,
  failed_attempts   INTEGER      NOT NULL DEFAULT 0,
  locked_until      TIMESTAMPTZ,
  notification_prefs JSONB       NOT NULL DEFAULT '{"email": true, "sms": true, "push": true}',
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ============================================================
-- LOGIN HISTORY
-- ============================================================
CREATE TABLE IF NOT EXISTS login_history (
  id               SERIAL PRIMARY KEY,
  user_id          INT REFERENCES users(id) ON DELETE CASCADE,
  login_timestamp  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_address       VARCHAR(45),
  device_type      VARCHAR(20),
  device_name      VARCHAR(100),
  browser          VARCHAR(50),
  os               VARCHAR(50),
  location_city    VARCHAR(100),
  location_country VARCHAR(100),
  location_lat     FLOAT,
  location_lng     FLOAT,
  device_token     VARCHAR(255),
  risk_score       INT          NOT NULL DEFAULT 0,
  risk_level       VARCHAR(20)  NOT NULL DEFAULT 'low',
  status           VARCHAR(30)  NOT NULL DEFAULT 'pending',
  failure_reason   TEXT,
  session_token    TEXT,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_history_user ON login_history(user_id, login_timestamp DESC);

-- ============================================================
-- TRUSTED DEVICES
-- ============================================================
CREATE TABLE IF NOT EXISTS trusted_devices (
  id               SERIAL PRIMARY KEY,
  user_id          INT REFERENCES users(id) ON DELETE CASCADE,
  device_token     VARCHAR(255) NOT NULL,
  device_name      VARCHAR(100),
  device_type      VARCHAR(20),
  browser          VARCHAR(50),
  os               VARCHAR(50),
  location_city    VARCHAR(100),
  location_country VARCHAR(100),
  biometric_enrolled BOOLEAN NOT NULL DEFAULT FALSE,
  is_trusted       BOOLEAN NOT NULL DEFAULT TRUE,
  trust_score      INT NOT NULL DEFAULT 75,
  login_count      INT NOT NULL DEFAULT 1,
  last_used        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, device_token)
);

ALTER TABLE trusted_devices
  ADD COLUMN IF NOT EXISTS trust_score INT NOT NULL DEFAULT 75,
  ADD COLUMN IF NOT EXISTS login_count INT NOT NULL DEFAULT 1;

-- ============================================================
-- RISK REPORTS
-- ============================================================
CREATE TABLE IF NOT EXISTS risk_reports (
  id                SERIAL PRIMARY KEY,
  user_id           INT REFERENCES users(id) ON DELETE CASCADE,
  login_history_id  INT REFERENCES login_history(id) ON DELETE SET NULL,
  risk_score        INT NOT NULL,
  risk_level        VARCHAR(20) NOT NULL,
  risk_factors      JSONB NOT NULL DEFAULT '[]',
  suggested_action  VARCHAR(50) NOT NULL DEFAULT 'verify',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_risk_user ON risk_reports(user_id, created_at DESC);

-- ============================================================
-- APPROVAL LOGS
-- ============================================================
CREATE TABLE IF NOT EXISTS approval_logs (
  id               SERIAL PRIMARY KEY,
  login_history_id INT REFERENCES login_history(id) ON DELETE CASCADE,
  user_id          INT REFERENCES users(id) ON DELETE CASCADE,
  owner_id         INT REFERENCES users(id) ON DELETE SET NULL,
  decision         VARCHAR(20),
  status           VARCHAR(20) NOT NULL DEFAULT 'pending',
  note             TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at       TIMESTAMPTZ
);

-- ============================================================
-- OTP CODES
-- ============================================================
CREATE TABLE IF NOT EXISTS otp_codes (
  id         SERIAL PRIMARY KEY,
  user_id    INT REFERENCES users(id) ON DELETE CASCADE,
  otp_hash   TEXT NOT NULL,
  purpose    VARCHAR(20) NOT NULL,
  channel    VARCHAR(20) NOT NULL DEFAULT 'email',
  expires_at TIMESTAMPTZ NOT NULL,
  is_used    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- NOTIFICATIONS
-- ============================================================
CREATE TABLE IF NOT EXISTS notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INT REFERENCES users(id) ON DELETE CASCADE,
  channel    VARCHAR(20) NOT NULL,
  type       VARCHAR(30) NOT NULL DEFAULT 'info',
  subject    VARCHAR(200),
  body       TEXT,
  status     VARCHAR(30) NOT NULL DEFAULT 'sent',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- AUDIT LOGS
-- ============================================================
CREATE TABLE IF NOT EXISTS audit_logs (
  id         SERIAL PRIMARY KEY,
  user_id    INT REFERENCES users(id) ON DELETE SET NULL,
  action     VARCHAR(100) NOT NULL,
  entity     VARCHAR(50),
  entity_id  INT,
  details    JSONB,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id, created_at DESC);

-- ============================================================
-- REVOKED TOKENS (server-side session invalidation on logout)
-- ============================================================
CREATE TABLE IF NOT EXISTS revoked_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id    INT REFERENCES users(id) ON DELETE CASCADE,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- SECURITY ALERTS (user + system-wide security event feed)
-- ============================================================
CREATE TABLE IF NOT EXISTS security_alerts (
  id               SERIAL PRIMARY KEY,
  user_id          INT REFERENCES users(id) ON DELETE CASCADE,
  login_history_id INT REFERENCES login_history(id) ON DELETE SET NULL,
  type             VARCHAR(40) NOT NULL,
  severity         VARCHAR(20) NOT NULL DEFAULT 'low',
  title            VARCHAR(200) NOT NULL,
  message          TEXT,
  device_name      VARCHAR(100),
  device_type      VARCHAR(20),
  browser          VARCHAR(50),
  os               VARCHAR(50),
  ip_address       VARCHAR(45),
  location_city    VARCHAR(100),
  location_country VARCHAR(100),
  risk_score       INT,
  is_read          BOOLEAN NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_user ON security_alerts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_created ON security_alerts(created_at DESC);
