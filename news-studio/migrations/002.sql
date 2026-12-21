-- News Studio SQLite v1 to v2. Existing drafts and scheduled posts stay intact.
BEGIN IMMEDIATE;
CREATE TABLE IF NOT EXISTS post_edits (
  job INTEGER PRIMARY KEY REFERENCES jobs(id),
  caption TEXT,
  photo TEXT
);
PRAGMA user_version = 2;
COMMIT;
