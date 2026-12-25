-- Friend codes, private conversations, messages, read state, and image refs.
-- Apply after deploying the Worker that binds CHAT_HUB and CHAT_IMAGES.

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
