CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  nick TEXT NOT NULL,
  nick_key TEXT NOT NULL UNIQUE,   -- case-folded nickname, so "Anna" and "anna" are the same account
  salt TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  progress TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);
-- Counts attempts per nickname and per (hashed) network address, to stop PIN guessing.
CREATE TABLE attempts (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
-- One row per puzzle a player solved without hints. The leaderboard is computed from these.
CREATE TABLE solves (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  puzzle TEXT NOT NULL,
  diff INTEGER NOT NULL,
  elapsed INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, puzzle)
) WITHOUT ROWID;
CREATE TABLE ranks (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  diff INTEGER NOT NULL,
  solved INTEGER NOT NULL,
  best INTEGER NOT NULL,
  PRIMARY KEY (user_id, diff)
) WITHOUT ROWID;
CREATE INDEX ranks_count ON ranks(diff, solved DESC, best, user_id);
CREATE INDEX ranks_time ON ranks(diff, best, solved DESC, user_id);
