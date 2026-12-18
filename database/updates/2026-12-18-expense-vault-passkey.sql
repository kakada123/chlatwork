-- Lets a passkey (Face ID, Touch ID, or a device PIN) open an expense vault. Additive: no row changes.
-- Apply after 2026-12-18-add-expense-vault.sql and BEFORE deploying the matching API, which reads the
-- new column on every vault request.
BEGIN;

-- Public identifier the browser needs to ask for the right passkey. It is not a key.
ALTER TABLE expense_vault_keys ADD COLUMN IF NOT EXISTS credential_id BYTEA;

ALTER TABLE expense_vault_keys DROP CONSTRAINT IF EXISTS expense_vault_keys_kind_check;
ALTER TABLE expense_vault_keys ADD CONSTRAINT expense_vault_keys_kind_check
  CHECK (kind IN ('PASSPHRASE', 'RECOVERY', 'PASSKEY'));

ALTER TABLE expense_vault_keys DROP CONSTRAINT IF EXISTS expense_vault_keys_credential_check;
ALTER TABLE expense_vault_keys ADD CONSTRAINT expense_vault_keys_credential_check CHECK (
  (kind = 'PASSKEY') = (credential_id IS NOT NULL)
  AND (credential_id IS NULL OR octet_length(credential_id) BETWEEN 16 AND 1023)
);

COMMIT;
