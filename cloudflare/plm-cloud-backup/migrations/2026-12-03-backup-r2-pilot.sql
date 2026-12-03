CREATE TABLE IF NOT EXISTS backup_r2_pilot_budget (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled_until TEXT,
  stored_bytes INTEGER NOT NULL DEFAULT 0,
  class_a INTEGER NOT NULL DEFAULT 0,
  class_b INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO backup_r2_pilot_budget (id) VALUES (1);

CREATE TABLE IF NOT EXISTS backup_r2_pilot_objects (
  user_id TEXT NOT NULL,
  snapshot_id TEXT NOT NULL,
  object_key TEXT NOT NULL,
  etag TEXT NOT NULL DEFAULT '',
  parts_json TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (user_id, snapshot_id)
);

-- Invalidate even when an earlier Worker version writes or cleans up chunks.
-- This also removes in-progress claims so an old copy cannot become readable.
CREATE TRIGGER IF NOT EXISTS backup_r2_pilot_invalidate_insert
AFTER INSERT ON user_backup_chunks
BEGIN
  DELETE FROM backup_r2_pilot_objects WHERE user_id = NEW.user_id AND snapshot_id = NEW.snapshot_id;
END;

CREATE TRIGGER IF NOT EXISTS backup_r2_pilot_invalidate_update
AFTER UPDATE ON user_backup_chunks
BEGIN
  DELETE FROM backup_r2_pilot_objects WHERE user_id = OLD.user_id AND snapshot_id = OLD.snapshot_id;
END;

CREATE TRIGGER IF NOT EXISTS backup_r2_pilot_invalidate_delete
AFTER DELETE ON user_backup_chunks
BEGIN
  DELETE FROM backup_r2_pilot_objects WHERE user_id = OLD.user_id AND snapshot_id = OLD.snapshot_id;
END;
