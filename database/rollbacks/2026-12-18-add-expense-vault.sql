-- Stop the API first. Refuses to run while any vault exists: the server cannot decrypt user data,
-- so dropping these tables would destroy it permanently.
BEGIN;
DO $rollback$
BEGIN
  IF to_regclass('expense_vaults') IS NOT NULL THEN
    LOCK TABLE expense_vaults IN ACCESS EXCLUSIVE MODE;
    IF EXISTS (SELECT 1 FROM expense_vaults) THEN
      RAISE EXCEPTION 'Refusing to remove expense vaults that contain encrypted user data';
    END IF;
  END IF;
END;
$rollback$;

DROP TRIGGER IF EXISTS expense_entries_vault_guard ON expense_entries;
DROP TRIGGER IF EXISTS expense_profiles_vault_guard ON expense_profiles;
DROP TRIGGER IF EXISTS telegram_pending_expenses_vault_guard ON telegram_bot_pending_expenses;
DROP TRIGGER IF EXISTS ai_generations_vault_redaction ON ai_generations;
DROP FUNCTION IF EXISTS redact_ai_expense_with_vault();
DROP FUNCTION IF EXISTS reject_plaintext_expense_with_vault();
DROP TABLE IF EXISTS expense_vault_records;
DROP TABLE IF EXISTS expense_vault_keys;
DROP TABLE IF EXISTS expense_vaults;
COMMIT;
