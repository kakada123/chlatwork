-- Deploy the previous API first. Removing passkeys loses no data: every vault also has a passphrase
-- and a recovery key.
BEGIN;
DELETE FROM expense_vault_keys WHERE kind = 'PASSKEY';
ALTER TABLE expense_vault_keys DROP CONSTRAINT IF EXISTS expense_vault_keys_credential_check;
ALTER TABLE expense_vault_keys DROP CONSTRAINT IF EXISTS expense_vault_keys_kind_check;
ALTER TABLE expense_vault_keys ADD CONSTRAINT expense_vault_keys_kind_check
  CHECK (kind IN ('PASSPHRASE', 'RECOVERY'));
ALTER TABLE expense_vault_keys DROP COLUMN IF EXISTS credential_id;
COMMIT;
