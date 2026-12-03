CREATE TABLE IF NOT EXISTS backup_r2_live_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 0,
  stored_bytes INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO backup_r2_live_state (id) VALUES (1);

CREATE TABLE IF NOT EXISTS backup_r2_live_daily_usage (
  day TEXT PRIMARY KEY,
  writes INTEGER NOT NULL DEFAULT 0,
  reads INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS backup_r2_live_chunks (
  object_key TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  snapshot_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  chunk_count INTEGER NOT NULL,
  bytes INTEGER NOT NULL,
  etag TEXT NOT NULL DEFAULT '',
  invalidated INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_backup_r2_live_active_chunk
  ON backup_r2_live_chunks(user_id, snapshot_id, chunk_index) WHERE invalidated = 0;
CREATE INDEX IF NOT EXISTS idx_backup_r2_live_user
  ON backup_r2_live_chunks(user_id);

-- The admission check, reservation, and these counters are one SQLite write.
CREATE TRIGGER IF NOT EXISTS backup_r2_live_reserve
AFTER INSERT ON backup_r2_live_chunks
BEGIN
  UPDATE backup_r2_live_state SET stored_bytes = stored_bytes + NEW.bytes WHERE id = 1;
  INSERT INTO backup_r2_live_daily_usage (day, writes) VALUES (date('now'), 1)
    ON CONFLICT(day) DO UPDATE SET writes = writes + 1;
END;

-- The Worker releases a reservation only after R2 confirms deletion.
CREATE TRIGGER IF NOT EXISTS backup_r2_live_release
AFTER DELETE ON backup_r2_live_chunks
BEGIN
  UPDATE backup_r2_live_state SET stored_bytes = stored_bytes - OLD.bytes WHERE id = 1;
END;

CREATE TRIGGER IF NOT EXISTS backup_r2_live_invalidate_update
AFTER UPDATE OF chunk_data, chunk_count ON user_backup_chunks
WHEN OLD.chunk_data <> NEW.chunk_data OR OLD.chunk_count <> NEW.chunk_count
BEGIN
  UPDATE backup_r2_live_chunks SET invalidated = 1 WHERE invalidated = 0
    AND user_id = OLD.user_id AND snapshot_id = OLD.snapshot_id AND chunk_index = OLD.chunk_index;
END;

CREATE TRIGGER IF NOT EXISTS backup_r2_live_invalidate_delete
AFTER DELETE ON user_backup_chunks
BEGIN
  UPDATE backup_r2_live_chunks SET invalidated = 1 WHERE invalidated = 0
    AND user_id = OLD.user_id AND snapshot_id = OLD.snapshot_id AND chunk_index = OLD.chunk_index;
END;
