-- Audio Studio: generated sound effects, ambience and music, their queue and the provider budget log.
-- Additive only: three new tables, no existing row is changed.
-- Apply BEFORE deploying the matching API, whose queue worker reads audio_jobs as soon as it starts.
-- Rollback: deploy the previous API first, then run database/rollbacks/2026-12-31-add-audio-studio.sql.
BEGIN;

CREATE TABLE IF NOT EXISTS audio_assets (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  kind VARCHAR(16) NOT NULL CHECK (kind IN ('sfx', 'ambience', 'music')),
  name VARCHAR(120) NOT NULL,
  prompt VARCHAR(400) NOT NULL,
  provider VARCHAR(32) NOT NULL,
  model VARCHAR(80) NOT NULL,
  -- SHA-256 of provider, model and generation settings. Not unique: a user may copy an asset.
  content_hash CHAR(64) NOT NULL,
  mime_type VARCHAR(32) NOT NULL,
  byte_size INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  loop BOOLEAN NOT NULL DEFAULT FALSE,
  favorite BOOLEAN NOT NULL DEFAULT FALSE,
  collection VARCHAR(60) NOT NULL DEFAULT '',
  license VARCHAR(200) NOT NULL,
  peaks JSONB NOT NULL,
  cost_usd DECIMAL(12, 6) NOT NULL DEFAULT 0,
  content BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS audio_assets_user_id_content_hash_idx ON audio_assets (user_id, content_hash);
CREATE INDEX IF NOT EXISTS audio_assets_user_id_kind_created_at_idx ON audio_assets (user_id, kind, created_at DESC);

CREATE TABLE IF NOT EXISTS audio_jobs (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  kind VARCHAR(16) NOT NULL,
  provider VARCHAR(32) NOT NULL,
  model VARCHAR(80) NOT NULL,
  content_hash CHAR(64) NOT NULL,
  request JSONB NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'waiting', 'completed', 'failed', 'cancelled')),
  priority INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  run_after TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  error_message VARCHAR(200),
  cost_usd DECIMAL(12, 6) NOT NULL DEFAULT 0,
  asset_id UUID REFERENCES audio_assets(id) ON DELETE SET NULL ON UPDATE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS audio_jobs_status_run_after_idx ON audio_jobs (status, run_after);
CREATE INDEX IF NOT EXISTS audio_jobs_user_id_created_at_idx ON audio_jobs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audio_jobs_user_id_content_hash_idx ON audio_jobs (user_id, content_hash);

-- No foreign key to users: the log is a provider budget, and it is pruned by age.
CREATE TABLE IF NOT EXISTS audio_provider_calls (
  id UUID PRIMARY KEY,
  provider VARCHAR(32) NOT NULL,
  user_id UUID NOT NULL,
  units INTEGER NOT NULL DEFAULT 0,
  cost_usd DECIMAL(12, 6) NOT NULL DEFAULT 0,
  outcome VARCHAR(16) NOT NULL DEFAULT 'ok' CHECK (outcome IN ('ok', 'failed', 'limited')),
  retry_at TIMESTAMPTZ,
  at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS audio_provider_calls_provider_at_idx ON audio_provider_calls (provider, at);
CREATE INDEX IF NOT EXISTS audio_provider_calls_user_id_at_idx ON audio_provider_calls (user_id, at);

COMMIT;
