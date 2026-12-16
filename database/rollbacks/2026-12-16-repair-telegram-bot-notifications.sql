-- Stop the API first. Never remove a pre-existing queue or discard delivery history.
BEGIN;
DO $rollback$
BEGIN
  IF to_regclass('telegram_bot_notifications') IS NOT NULL THEN
    LOCK TABLE telegram_bot_notifications IN ACCESS EXCLUSIVE MODE;
    IF obj_description('telegram_bot_notifications'::regclass, 'pg_class')
       IS DISTINCT FROM 'Created by 2026-12-16-repair-telegram-bot-notifications' THEN
      RAISE EXCEPTION 'Refusing to remove a queue not created by this repair';
    END IF;
    IF EXISTS (SELECT 1 FROM telegram_bot_notifications) THEN
      RAISE EXCEPTION 'Refusing to remove a nonempty notification queue';
    END IF;
    DROP TABLE telegram_bot_notifications;
  END IF;
END;
$rollback$;
COMMIT;
