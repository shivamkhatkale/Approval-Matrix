-- Approval Matrix schema (SQLite / Turso)
CREATE TABLE IF NOT EXISTS corps (
  id       TEXT PRIMARY KEY,              -- Corp ID, e.g. MANE102550507
  type     TEXT NOT NULL DEFAULT 'fin',   -- fin | nonfin | both | none
  env      TEXT NOT NULL DEFAULT '',      -- '' | dev | sit | uat | sit-uat
  heading  TEXT NOT NULL DEFAULT '',
  pos      INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS users (
  rid      INTEGER PRIMARY KEY AUTOINCREMENT,
  corp_id  TEXT NOT NULL REFERENCES corps(id) ON DELETE CASCADE,
  role     TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  login    TEXT NOT NULL,
  tp       TEXT NOT NULL DEFAULT '',      -- transaction password ('' = none)
  pos      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS users_corp ON users (corp_id, pos);
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
