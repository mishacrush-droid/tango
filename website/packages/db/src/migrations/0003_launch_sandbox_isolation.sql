-- 0003_launch_sandbox_isolation.sql
-- Adds isolated per-visitor 24h ephemeral Sandbox tenant metadata on users.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_sandbox BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS sandbox_session_id TEXT;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS sandbox_expires_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_users_sandbox_expires_at
  ON users(is_sandbox, sandbox_expires_at);
