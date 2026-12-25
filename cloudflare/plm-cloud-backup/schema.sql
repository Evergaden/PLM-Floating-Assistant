CREATE TABLE IF NOT EXISTS user_backups (
  user_id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  version TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_backup_chunks (
  user_id TEXT NOT NULL,
  snapshot_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  chunk_count INTEGER NOT NULL,
  chunk_data TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, snapshot_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_user_backup_chunks_snapshot
ON user_backup_chunks(user_id, snapshot_id);

CREATE TABLE IF NOT EXISTS user_backup_deletion_locks (
  user_id TEXT PRIMARY KEY,
  owner_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS insight_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL,
  sku TEXT,
  brand TEXT,
  name TEXT,
  product_type TEXT,
  price TEXT,
  pack_qty TEXT,
  package_size TEXT,
  product_size TEXT,
  missing_fields TEXT,
  source TEXT,
  payload TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_insight_events_type_time
ON insight_events(event_type, created_at);

CREATE INDEX IF NOT EXISTS idx_insight_events_sku
ON insight_events(sku);

CREATE INDEX IF NOT EXISTS idx_insight_events_product_type
ON insight_events(product_type);

CREATE TABLE IF NOT EXISTS accessory_dimension_cache (
  material_code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  specification TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  size_text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  queued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  claimed_at TEXT,
  claim_token TEXT,
  cleaned_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_accessory_dimension_queue
ON accessory_dimension_cache(status, queued_at);

CREATE TABLE IF NOT EXISTS ai_report_cache (
  cache_key TEXT PRIMARY KEY,
  source TEXT,
  report TEXT NOT NULL,
  error TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cleaning_rules (
  rule_id TEXT PRIMARY KEY,
  missing_field TEXT NOT NULL,
  priority TEXT,
  action_code TEXT,
  action_label TEXT,
  maintenance_status TEXT,
  status_override TEXT,
  likely_plm_empty INTEGER NOT NULL DEFAULT 0,
  count INTEGER NOT NULL DEFAULT 0,
  sources TEXT,
  issue_kinds TEXT,
  examples TEXT,
  reason TEXT,
  suggestion TEXT,
  note TEXT,
  first_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  latest_at TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_cleaning_rules_priority
ON cleaning_rules(priority, updated_at);

CREATE TABLE IF NOT EXISTS classification_rules (
  rule_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  keywords TEXT,
  negative_keywords TEXT,
  confidence REAL NOT NULL DEFAULT 0,
  examples TEXT,
  payload TEXT,
  source TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_classification_rules_kind
ON classification_rules(kind, updated_at);

CREATE TABLE IF NOT EXISTS loading_tips (
  tip_id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  weight INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  source TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_loading_tips_enabled_order
ON loading_tips(enabled, sort_order, updated_at);

CREATE TABLE IF NOT EXISTS feature_access (
  user_name TEXT PRIMARY KEY,
  size_image_enabled INTEGER NOT NULL DEFAULT 0,
  magic_upload_enabled INTEGER NOT NULL DEFAULT 0,
  parameter_image_enabled INTEGER NOT NULL DEFAULT 0,
  parameter_image_effect_enabled INTEGER NOT NULL DEFAULT 0,
  lulu_theme_enabled INTEGER NOT NULL DEFAULT 0,
  development_review_enabled INTEGER NOT NULL DEFAULT 0,
  development_copywriting_enabled INTEGER NOT NULL DEFAULT 0,
  development_ingredient_enabled INTEGER NOT NULL DEFAULT 0,
  plan_tier TEXT,
  pro_expires_at TEXT,
  pro_fallback_tier TEXT,
  cbt_features_json TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Backward-compatible migration for databases created before Magic Upload.
-- SQLite/D1 ignores this only when the column already exists; the Worker also
-- applies the same guarded migration during requests.

CREATE INDEX IF NOT EXISTS idx_feature_access_size_image
ON feature_access(size_image_enabled, updated_at);

CREATE INDEX IF NOT EXISTS idx_feature_access_magic_upload
ON feature_access(magic_upload_enabled, updated_at);

CREATE INDEX IF NOT EXISTS idx_feature_access_parameter_image
ON feature_access(parameter_image_enabled, updated_at);

CREATE INDEX IF NOT EXISTS idx_feature_access_lulu_theme
ON feature_access(lulu_theme_enabled, updated_at);

CREATE TABLE IF NOT EXISTS plm_users (
  user_name TEXT PRIMARY KEY,
  instance_id TEXT,
  script_version TEXT,
  sku_count INTEGER NOT NULL DEFAULT 0,
  heartbeat_count INTEGER NOT NULL DEFAULT 0,
  size_image_success INTEGER NOT NULL DEFAULT 0,
  size_image_failure INTEGER NOT NULL DEFAULT 0,
  last_backup_at TEXT,
  first_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_plm_users_last_seen
ON plm_users(last_seen_at);

CREATE TABLE IF NOT EXISTS size_image_trial_usage (
  user_name TEXT NOT NULL,
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_name, request_id)
);

CREATE TABLE IF NOT EXISTS feature_trial_skus (
  user_name TEXT NOT NULL,
  feature_key TEXT NOT NULL,
  sku_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_name, feature_key, sku_hash)
);

CREATE TABLE IF NOT EXISTS feature_trial_export_reservations (
  user_name TEXT NOT NULL,
  feature_key TEXT NOT NULL,
  sku_hash TEXT NOT NULL,
  export_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_name, feature_key, export_id)
);

CREATE TABLE IF NOT EXISTS feature_trial_exports (
  user_name TEXT NOT NULL,
  feature_key TEXT NOT NULL,
  sku_hash TEXT NOT NULL,
  export_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_name, feature_key, export_id)
);

CREATE TABLE IF NOT EXISTS feature_trial_migrations (
  migration_key TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_feature_trial_exports_sku
ON feature_trial_exports(user_name, feature_key, sku_hash);

CREATE INDEX IF NOT EXISTS idx_feature_trial_reservations_sku
ON feature_trial_export_reservations(user_name, feature_key, sku_hash);

-- Daily activity snapshots used by the admin operations dashboard.
CREATE TABLE IF NOT EXISTS plm_user_activity_daily (
  activity_date TEXT NOT NULL,
  user_name TEXT NOT NULL,
  heartbeat_count INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (activity_date, user_name)
);

CREATE INDEX IF NOT EXISTS idx_plm_user_activity_daily_date
ON plm_user_activity_daily(activity_date);

-- Daily counters for metrics that are currently stored as cumulative user totals.
CREATE TABLE IF NOT EXISTS admin_metric_daily (
  metric_date TEXT NOT NULL,
  metric_key TEXT NOT NULL,
  metric_value INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (metric_date, metric_key)
);

CREATE INDEX IF NOT EXISTS idx_admin_metric_daily_key_date
ON admin_metric_daily(metric_key, metric_date);

CREATE TABLE IF NOT EXISTS notifications (
  notification_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_enabled_published
ON notifications(enabled, published_at);

CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id TEXT NOT NULL,
  user_name TEXT NOT NULL DEFAULT '',
  instance_id TEXT NOT NULL,
  script_version TEXT,
  read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(notification_id, instance_id)
);

CREATE INDEX IF NOT EXISTS idx_notification_reads_notification
ON notification_reads(notification_id, read_at);

CREATE INDEX IF NOT EXISTS idx_notification_reads_user
ON notification_reads(user_name, read_at);

CREATE TABLE IF NOT EXISTS feature_access_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_name TEXT NOT NULL,
  feature_key TEXT NOT NULL,
  enabled INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS loading_tip_campaigns (
  tip_id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  weight INTEGER NOT NULL DEFAULT 1,
  include_names TEXT,
  exclude_names TEXT,
  start_date TEXT,
  end_date TEXT,
  start_time TEXT,
  end_time TEXT,
  weekdays TEXT,
  holiday_eve INTEGER NOT NULL DEFAULT 0,
  access_mode TEXT,
  version_rule TEXT,
  daily_limit INTEGER NOT NULL DEFAULT 3,
  cooldown_minutes INTEGER NOT NULL DEFAULT 60,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_loading_tip_campaigns_enabled
ON loading_tip_campaigns(enabled, sort_order, updated_at);

CREATE TABLE IF NOT EXISTS loading_tip_impressions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tip_id TEXT NOT NULL,
  user_name TEXT,
  instance_id TEXT,
  shown_day TEXT NOT NULL,
  shown_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_loading_tip_impressions_user_day
ON loading_tip_impressions(user_name, shown_day, tip_id);

CREATE INDEX IF NOT EXISTS idx_loading_tip_impressions_instance_day
ON loading_tip_impressions(instance_id, shown_day, tip_id);

CREATE INDEX IF NOT EXISTS idx_loading_tip_impressions_lookup
ON loading_tip_impressions(tip_id, user_name, shown_day, shown_at);

CREATE TABLE IF NOT EXISTS holiday_calendar (
  holiday_id TEXT PRIMARY KEY,
  holiday_name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  reminder_date TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_holiday_calendar_reminder
ON holiday_calendar(reminder_date, enabled);

CREATE TABLE IF NOT EXISTS admin_login_attempts (
  client_key TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS parameter_feature_rules (
  rule_id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  keywords TEXT NOT NULL DEFAULT '',
  phrase TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_parameter_feature_rules_enabled
ON parameter_feature_rules(enabled, priority);

CREATE TABLE IF NOT EXISTS brand_compliance (
  brand_key TEXT PRIMARY KEY,
  brand TEXT NOT NULL,
  aliases_json TEXT NOT NULL DEFAULT '[]',
  distributed_by TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  eu_rep_json TEXT NOT NULL DEFAULT '{}',
  uk_rep_json TEXT NOT NULL DEFAULT '{}',
  us_rep_json TEXT NOT NULL DEFAULT '{}',
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_brand_compliance_sort
ON brand_compliance(sort_order, brand);

CREATE TABLE IF NOT EXISTS brand_compliance_meta (
  meta_key TEXT PRIMARY KEY,
  meta_value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS feedback_entries (
  feedback_id TEXT PRIMARY KEY,
  user_name TEXT NOT NULL,
  instance_id TEXT NOT NULL DEFAULT '',
  feedback_type TEXT NOT NULL,
  content TEXT NOT NULL,
  script_version TEXT NOT NULL DEFAULT '',
  page_path TEXT NOT NULL DEFAULT '',
  sku TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  admin_reply TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_feedback_entries_user_created
ON feedback_entries(user_name, created_at);

CREATE INDEX IF NOT EXISTS idx_feedback_entries_status_updated
ON feedback_entries(status, updated_at);

CREATE TABLE IF NOT EXISTS home_greetings (
  greeting_id TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT '',
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_home_greetings_enabled_sort
ON home_greetings(enabled, sort_order);

CREATE TABLE IF NOT EXISTS diagnostic_events (
  event_id TEXT PRIMARY KEY,
  error_code TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'error',
  feature TEXT NOT NULL DEFAULT 'runtime',
  action TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  stack TEXT NOT NULL DEFAULT '',
  script_version TEXT NOT NULL DEFAULT '',
  ui_version TEXT NOT NULL DEFAULT '',
  user_name TEXT NOT NULL DEFAULT '',
  instance_id TEXT NOT NULL DEFAULT '',
  sku TEXT NOT NULL DEFAULT '',
  page_path TEXT NOT NULL DEFAULT '',
  request_id TEXT NOT NULL DEFAULT '',
  context_json TEXT NOT NULL DEFAULT '{}',
  occurred_at TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_diagnostic_received
ON diagnostic_events(received_at DESC);

CREATE INDEX IF NOT EXISTS idx_diagnostic_fingerprint_received
ON diagnostic_events(fingerprint, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_diagnostic_user_received
ON diagnostic_events(user_name, received_at DESC);

-- Mobile remote workbench. Passwords and raw backup keys are never stored:
-- sessions are signed by the Worker and every durable row is scoped by the
-- existing SHA-256 backup identity.
CREATE TABLE IF NOT EXISTS remote_devices (
  user_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  device_name TEXT NOT NULL DEFAULT '',
  app_version TEXT NOT NULL DEFAULT '',
  capabilities_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_remote_devices_user_seen
ON remote_devices(user_id, last_seen_at);

CREATE TABLE IF NOT EXISTS remote_tasks (
  task_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_by_name TEXT NOT NULL DEFAULT '',
  task_type TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued',
  device_id TEXT NOT NULL DEFAULT '',
  result_json TEXT NOT NULL DEFAULT '{}',
  error_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  claimed_at TEXT,
  finished_at TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_remote_tasks_user_created
ON remote_tasks(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_remote_tasks_user_status_created
ON remote_tasks(user_id, status, created_at);

CREATE TABLE IF NOT EXISTS remote_login_attempts (
  client_key TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS chat_accounts (
  account_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT '',
  chat_enabled INTEGER NOT NULL DEFAULT 0,
  image_bytes_used INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_friend_codes (
  code TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_friend_codes_account
ON chat_friend_codes(account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS chat_friend_requests (
  request_id TEXT PRIMARY KEY,
  from_account_id TEXT NOT NULL,
  to_account_id TEXT NOT NULL,
  from_display_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  responded_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_chat_friend_requests_to
ON chat_friend_requests(to_account_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_chat_friend_requests_from
ON chat_friend_requests(from_account_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS chat_conversations (
  conversation_id TEXT PRIMARY KEY,
  member_low TEXT NOT NULL,
  member_high TEXT NOT NULL,
  last_seq INTEGER NOT NULL DEFAULT 0,
  last_message_at INTEGER,
  last_preview TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE(member_low, member_high)
);

CREATE TABLE IF NOT EXISTS chat_members (
  conversation_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  last_read_seq INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (conversation_id, account_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_members_account
ON chat_members(account_id);

CREATE TABLE IF NOT EXISTS chat_messages (
  message_id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  client_message_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  kind TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  image_id TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE(sender_id, client_message_id),
  UNIQUE(conversation_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_conv_seq
ON chat_messages(conversation_id, seq);

CREATE TABLE IF NOT EXISTS chat_images (
  image_id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  uploader_id TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  mime TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_images_status_created
ON chat_images(status, created_at);

CREATE TABLE IF NOT EXISTS chat_ws_tickets (
  ticket TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
