-- Undoes 2026-12-26-add-auth-sessions-and-sso.sql. Deploy the previous API FIRST: the matching API
-- reads refresh_tokens.session_id on every refresh and fails without the column.
-- Everyone who signed in after the update is signed out and signs in again. No account, expense or
-- other user data is touched.
BEGIN;

-- Guarded so running this file twice is harmless.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'refresh_tokens' AND column_name = 'session_id'
  ) THEN
    DELETE FROM refresh_tokens WHERE session_id IS NOT NULL;
  END IF;
END $$;
DROP TABLE IF EXISTS sso_authorization_codes;
ALTER TABLE refresh_tokens DROP COLUMN IF EXISTS session_id, DROP COLUMN IF EXISTS client_id;
DROP TABLE IF EXISTS auth_sessions;

COMMIT;
