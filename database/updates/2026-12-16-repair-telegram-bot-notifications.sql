-- Restore just the missing queue without replaying Telegram account backfills.
BEGIN;
DO $repair$
BEGIN
  IF to_regclass('telegram_bot_notifications') IS NULL THEN
    CREATE TABLE telegram_bot_notifications (
      operation_key varchar(160) NOT NULL REFERENCES telegram_bot_audit(operation_key) ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES telegram_bot_profiles(user_id) ON DELETE CASCADE,
      bot varchar(16) NOT NULL CHECK (bot IN ('CREATOR', 'CHLATWORK')),
      attempts integer NOT NULL DEFAULT 0,
      locked_until timestamptz,
      delivered_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT NOW(),
      PRIMARY KEY (operation_key, bot)
    );

    COMMENT ON TABLE telegram_bot_notifications IS 'Created by 2026-12-16-repair-telegram-bot-notifications';
  END IF;
END;
$repair$;

CREATE INDEX IF NOT EXISTS telegram_bot_notifications_pending_idx
  ON telegram_bot_notifications(created_at)
  WHERE delivered_at IS NULL AND attempts < 5;

COMMIT;
