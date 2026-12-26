-- Sign-in sessions and single sign-on authorization codes. Additive only: no existing row is changed
-- or removed, and existing refresh tokens keep working with a NULL session.
-- Apply BEFORE deploying the matching API, which reads refresh_tokens.session_id on every refresh.
-- Rollback: deploy the previous API first, then run database/rollbacks/2026-12-26-add-auth-sessions-and-sso.sql.
BEGIN;

-- One sign-in on one browser, shared by every application reached through single sign-on.
CREATE TABLE IF NOT EXISTS auth_sessions (
  -- The API chooses the ID, as it does for every table it creates rows in.
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  provider "AuthProvider" NOT NULL,
  -- Browser and operating system only, for the device list. No IP address is stored.
  device_label VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS auth_sessions_user_id_idx ON auth_sessions (user_id);
CREATE INDEX IF NOT EXISTS auth_sessions_expires_at_idx ON auth_sessions (expires_at);

ALTER TABLE refresh_tokens
  ADD COLUMN IF NOT EXISTS session_id UUID REFERENCES auth_sessions(id) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS client_id VARCHAR(255);
CREATE INDEX IF NOT EXISTS refresh_tokens_session_id_idx ON refresh_tokens (session_id);

-- Single-use, 60-second codes. Only the SHA-256 hash of a code is stored.
CREATE TABLE IF NOT EXISTS sso_authorization_codes (
  code_hash VARCHAR(64) PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES auth_sessions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  client_id VARCHAR(255) NOT NULL,
  redirect_uri VARCHAR(512) NOT NULL,
  code_challenge VARCHAR(128) NOT NULL,
  nonce VARCHAR(255),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS sso_authorization_codes_session_id_idx ON sso_authorization_codes (session_id);
CREATE INDEX IF NOT EXISTS sso_authorization_codes_expires_at_idx ON sso_authorization_codes (expires_at);

COMMIT;
