-- End-to-end encrypted Expense Tracker storage. Additive only: no existing row is changed or removed.
-- Apply before deploying the matching API. Legacy plaintext is deleted per user, only by that user's
-- own verified migration (ExpenseVaultService.commit), never by this file.

-- From 2026-10-16-add-shared-telegram-bot-admin.sql, repeated because finishing a vault clears these
-- AI results and fails on a database where that file was only partly applied.
ALTER TYPE "AiFeature" ADD VALUE IF NOT EXISTS 'CHLATWORK_ASSISTANT';
ALTER TYPE "AiFeature" ADD VALUE IF NOT EXISTS 'CHLATWORK_VOICE';
ALTER TYPE "AiFeature" ADD VALUE IF NOT EXISTS 'CHLATWORK_RECEIPT';

BEGIN;

CREATE TABLE IF NOT EXISTS expense_vaults (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  -- Chosen by the device that creates the vault and authenticated by every key and record, so a
  -- device that still holds an erased vault cannot write into the one that replaced it.
  vault_id UUID NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'MIGRATING' CHECK (status IN ('MIGRATING', 'ACTIVE')),
  key_version INTEGER NOT NULL DEFAULT 1 CHECK (key_version >= 1),
  -- Optimistic lock for key changes; a stale device cannot overwrite a newer passphrase.
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  -- Per-user change counter used as the incremental synchronization cursor.
  last_seq BIGINT NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
  migrated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- An earlier version of this file created the table without this column. Vaults made before it cannot
-- be given an ID, so this deliberately fails, changing nothing, if any exist.
ALTER TABLE expense_vaults ADD COLUMN IF NOT EXISTS vault_id UUID NOT NULL;

-- Wrapped (encrypted) data keys. The server never receives a passphrase, recovery key, KEK or DEK.
CREATE TABLE IF NOT EXISTS expense_vault_keys (
  user_id UUID NOT NULL REFERENCES expense_vaults(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  key_version INTEGER NOT NULL CHECK (key_version >= 1),
  kind VARCHAR(16) NOT NULL CHECK (kind IN ('PASSPHRASE', 'RECOVERY')),
  encryption_version SMALLINT NOT NULL CHECK (encryption_version >= 1),
  algorithm VARCHAR(32) NOT NULL,
  kdf VARCHAR(32) NOT NULL,
  kdf_salt BYTEA NOT NULL CHECK (octet_length(kdf_salt) BETWEEN 16 AND 64),
  kdf_memory_kib INTEGER,
  kdf_iterations INTEGER,
  kdf_parallelism INTEGER,
  nonce BYTEA NOT NULL CHECK (octet_length(nonce) = 12),
  wrapped_key BYTEA NOT NULL CHECK (octet_length(wrapped_key) = 48),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, key_version, kind)
);

CREATE TABLE IF NOT EXISTS expense_vault_records (
  user_id UUID NOT NULL REFERENCES expense_vaults(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  id UUID NOT NULL,
  -- Coarse class only. Expense versus income stays inside the ciphertext.
  record_type VARCHAR(16) NOT NULL CHECK (record_type IN ('entry', 'profile', 'legacy-input')),
  revision INTEGER NOT NULL CHECK (revision >= 1),
  encryption_version SMALLINT NOT NULL CHECK (encryption_version >= 1),
  key_version INTEGER NOT NULL CHECK (key_version >= 1),
  algorithm VARCHAR(32) NOT NULL,
  nonce BYTEA,
  -- Includes the 128-bit GCM tag appended by Web Crypto.
  ciphertext BYTEA,
  deleted BOOLEAN NOT NULL DEFAULT FALSE,
  change_seq BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, id),
  CONSTRAINT expense_vault_records_payload_check CHECK (
    (deleted AND nonce IS NULL AND ciphertext IS NULL)
    OR (NOT deleted AND octet_length(nonce) = 12 AND octet_length(ciphertext) BETWEEN 17 AND 32784)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS expense_vault_records_user_seq_key
  ON expense_vault_records(user_id, change_seq);
-- Refuse AES-GCM nonce reuse under one key even if a client random generator is broken.
CREATE UNIQUE INDEX IF NOT EXISTS expense_vault_records_user_nonce_key
  ON expense_vault_records(user_id, key_version, nonce) WHERE nonce IS NOT NULL;

-- Fail closed at the database: the bot, an older API replica, or a manual script cannot write
-- plaintext finances for a user who has a vault.
CREATE OR REPLACE FUNCTION reject_plaintext_expense_with_vault() RETURNS trigger
LANGUAGE plpgsql AS $function$
DECLARE
  owner_id UUID;
BEGIN
  IF TG_TABLE_NAME = 'telegram_bot_pending_expenses' THEN
    -- Status-only updates (cancel, undo) must keep working for rows created before the vault.
    IF TG_OP = 'UPDATE' THEN RETURN NEW; END IF;
    owner_id := NEW.user_id;
  ELSE
    owner_id := NEW."userId";
  END IF;

  IF TG_TABLE_NAME = 'expense_profiles' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW."budgetInput" = '' AND NEW."rawInput" = '' THEN RETURN NEW; END IF;
    ELSIF (NEW."budgetInput" = '' OR NEW."budgetInput" IS NOT DISTINCT FROM OLD."budgetInput")
      AND (NEW."rawInput" = '' OR NEW."rawInput" IS NOT DISTINCT FROM OLD."rawInput")
      AND NEW."userId" = OLD."userId" THEN
      RETURN NEW;
    END IF;
  END IF;

  -- Same advisory key as the API, so a write cannot slip past a vault being created or committed.
  PERFORM pg_advisory_xact_lock(hashtext(owner_id::text));
  IF EXISTS (SELECT 1 FROM expense_vaults WHERE user_id = owner_id) THEN
    RAISE EXCEPTION 'EXPENSE_VAULT_PLAINTEXT_REJECTED' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS expense_entries_vault_guard ON expense_entries;
CREATE TRIGGER expense_entries_vault_guard BEFORE INSERT OR UPDATE ON expense_entries
  FOR EACH ROW EXECUTE FUNCTION reject_plaintext_expense_with_vault();
DROP TRIGGER IF EXISTS expense_profiles_vault_guard ON expense_profiles;
CREATE TRIGGER expense_profiles_vault_guard BEFORE INSERT OR UPDATE ON expense_profiles
  FOR EACH ROW EXECUTE FUNCTION reject_plaintext_expense_with_vault();
DROP TRIGGER IF EXISTS telegram_pending_expenses_vault_guard ON telegram_bot_pending_expenses;
CREATE TRIGGER telegram_pending_expenses_vault_guard BEFORE INSERT OR UPDATE ON telegram_bot_pending_expenses
  FOR EACH ROW EXECUTE FUNCTION reject_plaintext_expense_with_vault();

-- A voice or receipt job can finish after its owner turned encryption on. Keep the job, not its text.
-- The migration clears these rows again when it commits, so no extra lock is needed here.
CREATE OR REPLACE FUNCTION redact_ai_expense_with_vault() RETURNS trigger
LANGUAGE plpgsql AS $function$
BEGIN
  IF (NEW.result IS NOT NULL OR NEW.input_summary IS NOT NULL)
    AND NEW.feature::text IN ('CHLATWORK_VOICE', 'CHLATWORK_RECEIPT')
    AND EXISTS (SELECT 1 FROM expense_vaults WHERE user_id = NEW.user_id) THEN
    NEW.result := NULL;
    NEW.input_summary := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS ai_generations_vault_redaction ON ai_generations;
CREATE TRIGGER ai_generations_vault_redaction BEFORE INSERT OR UPDATE ON ai_generations
  FOR EACH ROW EXECUTE FUNCTION redact_ai_expense_with_vault();

COMMIT;
