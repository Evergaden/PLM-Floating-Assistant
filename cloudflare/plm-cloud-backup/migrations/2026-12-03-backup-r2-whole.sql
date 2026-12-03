CREATE TABLE IF NOT EXISTS backup_r2_live_snapshots (
  object_key TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  snapshot_id TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  parts_json TEXT NOT NULL,
  etag TEXT NOT NULL DEFAULT '',
  invalidated INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_backup_r2_live_active_snapshot
  ON backup_r2_live_snapshots(user_id, snapshot_id) WHERE invalidated = 0;
CREATE INDEX IF NOT EXISTS idx_backup_r2_live_snapshot_user ON backup_r2_live_snapshots(user_id);

CREATE TRIGGER IF NOT EXISTS backup_r2_snapshot_reserve
AFTER INSERT ON backup_r2_live_snapshots
BEGIN
  UPDATE backup_r2_live_state SET stored_bytes = stored_bytes + NEW.bytes WHERE id = 1;
  INSERT INTO backup_r2_live_daily_usage (day, writes) VALUES (date('now'), 1)
    ON CONFLICT(day) DO UPDATE SET writes = writes + 1;
END;

CREATE TRIGGER IF NOT EXISTS backup_r2_snapshot_release
AFTER DELETE ON backup_r2_live_snapshots
BEGIN
  UPDATE backup_r2_live_state SET stored_bytes = stored_bytes - OLD.bytes WHERE id = 1;
END;

CREATE TRIGGER IF NOT EXISTS backup_r2_snapshot_invalidate_update
AFTER UPDATE OF chunk_data, chunk_count ON user_backup_chunks
WHEN OLD.chunk_data <> NEW.chunk_data OR OLD.chunk_count <> NEW.chunk_count
BEGIN
  UPDATE backup_r2_live_snapshots SET invalidated = 1 WHERE invalidated = 0
    AND user_id = OLD.user_id AND snapshot_id = OLD.snapshot_id;
END;

CREATE TRIGGER IF NOT EXISTS backup_r2_snapshot_invalidate_delete
AFTER DELETE ON user_backup_chunks
BEGIN
  UPDATE backup_r2_live_snapshots SET invalidated = 1 WHERE invalidated = 0
    AND user_id = OLD.user_id AND snapshot_id = OLD.snapshot_id;
END;
