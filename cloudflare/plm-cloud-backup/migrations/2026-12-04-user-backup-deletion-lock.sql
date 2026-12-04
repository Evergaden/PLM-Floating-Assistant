CREATE TABLE IF NOT EXISTS user_backup_deletion_locks (
  user_id TEXT PRIMARY KEY,
  owner_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
