-- Viral Content Studio SQLite v2 to v3. Additive: no existing row is removed or rewritten
-- except the new origin column, which records why a pending post was queued.
BEGIN IMMEDIATE;
ALTER TABLE jobs ADD COLUMN origin TEXT NOT NULL DEFAULT 'auto';
ALTER TABLE jobs ADD COLUMN approved INTEGER;
ALTER TABLE jobs ADD COLUMN version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE jobs ADD COLUMN draft TEXT;
UPDATE jobs SET origin = 'schedule' WHERE status IN ('Scheduled', 'Retry');
ALTER TABLE stories ADD COLUMN found INTEGER NOT NULL DEFAULT 0;
ALTER TABLE stories ADD COLUMN fingerprint TEXT NOT NULL DEFAULT '';
ALTER TABLE stories ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
-- Virtual columns keep the dashboard from parsing every stored article.
ALTER TABLE stories ADD COLUMN feed TEXT GENERATED ALWAYS AS (json_extract(data, '$.feed')) VIRTUAL;
ALTER TABLE stories ADD COLUMN score REAL GENERATED ALWAYS AS (json_extract(data, '$.score')) VIRTUAL;
CREATE INDEX story_feed ON stories(feed);
CREATE INDEX story_score ON stories(score);
CREATE INDEX story_fingerprint ON stories(fingerprint);
CREATE INDEX job_sent ON jobs(chat, sent);
ALTER TABLE usage ADD COLUMN credits INTEGER;
-- A workspace with saved data keeps its behavior instead of the new defaults.
INSERT OR REPLACE INTO config
SELECT 'upgraded', '1'
WHERE EXISTS (SELECT 1 FROM sources)
  OR EXISTS (SELECT 1 FROM channels)
  OR EXISTS (SELECT 1 FROM stories)
  OR EXISTS (SELECT 1 FROM config WHERE name = 'settings');
PRAGMA user_version = 3;
COMMIT;
