const CHAT_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CHAT_CODE_TTL_MS = 24 * 60 * 60 * 1000;
const CHAT_TICKET_TTL_MS = 60 * 1000;
const CHAT_ORPHAN_MAX_AGE_MS = 60 * 60 * 1000;
const CHAT_TEXT_MAX = 4000;
const CHAT_HISTORY_PAGE_SIZE = 30;
const CHAT_DEFAULT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const CHAT_DEFAULT_ACCOUNT_QUOTA_BYTES = 200 * 1024 * 1024;

let chatSchemaPromise = null;

export class ChatUserHub {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/notify' && request.method === 'POST') {
      const payload = await request.text();
      this.broadcast(payload);
      return new Response('ok');
    }
    if (request.headers.get('Upgrade') === 'websocket') {
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    return new Response('not found', { status: 404 });
  }

  async webSocketMessage(ws, message) {
    const text = typeof message === 'string' ? message : '';
    if (text === 'ping') {
      try { ws.send('pong'); } catch (_) { /* ignore closed sockets */ }
    }
  }

  async webSocketClose() {}

  async webSocketError() {}

  broadcast(payload) {
    for (const socket of this.ctx.getWebSockets()) {
      try { socket.send(payload); } catch (_) { /* ignore closed sockets */ }
    }
  }
}

function corsHeaders() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'content-type,authorization,x-api-key,x-plm-request-id,x-chat-conversation-id,x-chat-image-name',
    'access-control-expose-headers': 'x-request-id,server-timing,content-type,content-length',
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(),
      'cache-control': 'no-store',
      'content-type': 'application/json; charset=utf-8',
    },
  });
}

function nowMs() {
  return Date.now();
}

function cleanId(value, max = 160) {
  return String(value || '').trim().slice(0, max);
}

function randomId(prefix) {
  return prefix + crypto.randomUUID().replace(/-/g, '');
}

function randomCode() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const byte of bytes) out += CHAT_CODE_ALPHABET[byte % CHAT_CODE_ALPHABET.length];
  return out.slice(0, 4) + '-' + out.slice(4);
}

function normalizeCode(value) {
  const raw = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (raw.length !== 8) return '';
  return raw.slice(0, 4) + '-' + raw.slice(4);
}

function pairKey(a, b) {
  return a < b ? [a, b] : [b, a];
}

function imageLimits(env) {
  const maxBytes = Math.max(16 * 1024, Number(env.CHAT_IMAGE_MAX_BYTES) || CHAT_DEFAULT_IMAGE_MAX_BYTES);
  const quotaBytes = Math.max(maxBytes, Number(env.CHAT_IMAGE_ACCOUNT_QUOTA_BYTES) || CHAT_DEFAULT_ACCOUNT_QUOTA_BYTES);
  return { maxBytes, quotaBytes };
}

function detectImageMime(bytes) {
  if (!bytes || bytes.length < 12) return '';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'image/png';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38
    && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) return 'image/gif';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return '';
}

async function requireChatAdmin(request, env, helpers) {
  if (env.API_KEY && request.headers.get('x-api-key') === env.API_KEY) return true;
  if (helpers && typeof helpers.isAdminSession === 'function') {
    return Boolean(await helpers.isAdminSession(request, env));
  }
  return false;
}

function publicChatAccount(row) {
  return {
    accountId: row.account_id,
    displayName: row.display_name || '',
    enabled: Boolean(Number(row.chat_enabled)),
    imageBytesUsed: Number(row.image_bytes_used) || 0,
    createdAt: Number(row.created_at) || 0,
    updatedAt: Number(row.updated_at) || 0,
  };
}

export async function listChatAccounts(env, filters = {}) {
  await ensureChatSchema(env);
  const result = await env.DB.prepare(`
    SELECT account_id, display_name, chat_enabled, image_bytes_used, created_at, updated_at
    FROM chat_accounts
    ORDER BY updated_at DESC, account_id ASC
    LIMIT 500
  `).all();
  let rows = result.results || [];
  const query = cleanId(filters.q, 160).toLowerCase();
  if (query) {
    rows = rows.filter((row) => String(row.account_id || '').toLowerCase().includes(query)
      || String(row.display_name || '').toLowerCase().includes(query));
  }
  if (filters.enabled === true || filters.enabled === 1 || filters.enabled === '1') {
    rows = rows.filter((row) => Number(row.chat_enabled));
  } else if (filters.enabled === false || filters.enabled === 0 || filters.enabled === '0') {
    rows = rows.filter((row) => !Number(row.chat_enabled));
  }
  return rows.map(publicChatAccount);
}

export async function upsertChatAccountAccess(env, input) {
  await ensureChatSchema(env);
  const accountId = cleanId(input && input.accountId);
  if (!accountId) return { ok: false, error: 'accountId required' };
  const enabled = input && (input.enabled === false || input.enabled === 0 || input.enabled === '0') ? 0 : 1;
  const requestedName = cleanId(input && input.displayName, 120);
  const existing = await env.DB.prepare('SELECT display_name FROM chat_accounts WHERE account_id = ?').bind(accountId).first();
  const displayName = requestedName || (existing && existing.display_name) || accountId;
  const now = nowMs();
  await env.DB.prepare(`
    INSERT INTO chat_accounts (account_id, display_name, chat_enabled, image_bytes_used, created_at, updated_at)
    VALUES (?, ?, ?, 0, ?, ?)
    ON CONFLICT(account_id) DO UPDATE SET
      chat_enabled = excluded.chat_enabled,
      display_name = excluded.display_name,
      updated_at = excluded.updated_at
  `).bind(accountId, displayName, enabled, now, now).run();
  return { ok: true, accountId, enabled: Boolean(enabled), displayName };
}

export async function ensureChatSchema(env) {
  if (!env || !env.DB) return;
  if (!chatSchemaPromise) {
    chatSchemaPromise = env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS chat_accounts (
        account_id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL DEFAULT '',
        chat_enabled INTEGER NOT NULL DEFAULT 0,
        image_bytes_used INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS chat_friend_codes (
        code TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        consumed_at INTEGER,
        created_at INTEGER NOT NULL
      )`),
      env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_chat_friend_codes_account ON chat_friend_codes(account_id, created_at DESC)'),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS chat_friend_requests (
        request_id TEXT PRIMARY KEY,
        from_account_id TEXT NOT NULL,
        to_account_id TEXT NOT NULL,
        from_display_name TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending',
        created_at INTEGER NOT NULL,
        responded_at INTEGER
      )`),
      env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_chat_friend_requests_to ON chat_friend_requests(to_account_id, status, created_at DESC)'),
      env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_chat_friend_requests_from ON chat_friend_requests(from_account_id, status, created_at DESC)'),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS chat_conversations (
        conversation_id TEXT PRIMARY KEY,
        member_low TEXT NOT NULL,
        member_high TEXT NOT NULL,
        last_seq INTEGER NOT NULL DEFAULT 0,
        last_message_at INTEGER,
        last_preview TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        UNIQUE(member_low, member_high)
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS chat_members (
        conversation_id TEXT NOT NULL,
        account_id TEXT NOT NULL,
        last_read_seq INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (conversation_id, account_id)
      )`),
      env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_chat_members_account ON chat_members(account_id)'),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS chat_messages (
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
      )`),
      env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_chat_messages_conv_seq ON chat_messages(conversation_id, seq)'),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS chat_images (
        image_id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        uploader_id TEXT NOT NULL,
        r2_key TEXT NOT NULL,
        mime TEXT NOT NULL,
        byte_size INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at INTEGER NOT NULL
      )`),
      env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_chat_images_status_created ON chat_images(status, created_at)'),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS chat_ws_tickets (
        ticket TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      )`),
    ]).catch((error) => {
      chatSchemaPromise = null;
      throw error;
    });
  }
  return chatSchemaPromise;
}

async function upsertAccount(env, accountId, displayName) {
  const now = nowMs();
  const existing = await env.DB.prepare('SELECT account_id, display_name, chat_enabled, image_bytes_used FROM chat_accounts WHERE account_id = ?').bind(accountId).first();
  if (!existing) {
    await env.DB.prepare('INSERT INTO chat_accounts (account_id, display_name, chat_enabled, image_bytes_used, created_at, updated_at) VALUES (?, ?, 0, 0, ?, ?)')
      .bind(accountId, displayName, now, now).run();
    return { account_id: accountId, display_name: displayName, chat_enabled: 0, image_bytes_used: 0 };
  }
  if (displayName && displayName !== existing.display_name) {
    await env.DB.prepare('UPDATE chat_accounts SET display_name = ?, updated_at = ? WHERE account_id = ?').bind(displayName, now, accountId).run();
    existing.display_name = displayName;
  }
  return existing;
}

async function requireChatUser(request, env, helpers) {
  if (!helpers.requireApiKey(request, env)) return { error: json({ error: 'unauthorized' }, 401) };
  const context = helpers.getAuthContext(request);
  const claims = context && context.claims;
  const accountId = cleanId(claims && claims.sub);
  if (!accountId) return { error: json({ error: 'unauthorized' }, 401) };
  await ensureChatSchema(env);
  const displayName = cleanId(claims.userName, 120) || accountId;
  const account = await upsertAccount(env, accountId, displayName);
  return { accountId, displayName: account.display_name || displayName, account, claims };
}

async function requireEnabledChatUser(request, env, helpers) {
  const auth = await requireChatUser(request, env, helpers);
  if (auth.error) return auth;
  if (!Number(auth.account.chat_enabled)) return { error: json({ error: 'chat disabled' }, 403) };
  return auth;
}

async function isMember(env, conversationId, accountId) {
  const row = await env.DB.prepare('SELECT 1 AS ok FROM chat_members WHERE conversation_id = ? AND account_id = ?').bind(conversationId, accountId).first();
  return Boolean(row);
}

async function notifyAccount(env, accountId, event) {
  if (!env.CHAT_HUB || !accountId) return;
  try {
    const id = env.CHAT_HUB.idFromName(accountId);
    const stub = env.CHAT_HUB.get(id);
    await stub.fetch('https://chat-hub/notify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(event),
    });
  } catch (error) {
    console.error('chat notify failed', accountId, error && error.message);
  }
}

async function notifyMembers(env, conversationId, event, exceptAccountId) {
  const members = await env.DB.prepare('SELECT account_id FROM chat_members WHERE conversation_id = ?').bind(conversationId).all();
  await Promise.all((members.results || []).map((row) => {
    if (exceptAccountId && row.account_id === exceptAccountId) return null;
    return notifyAccount(env, row.account_id, event);
  }));
}

function publicMessage(row) {
  return {
    messageId: row.message_id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    clientMessageId: row.client_message_id,
    seq: Number(row.seq) || 0,
    kind: row.kind,
    body: row.body || '',
    imageId: row.image_id || '',
    createdAt: Number(row.created_at) || 0,
  };
}

async function handleStatus(request, env, helpers) {
  const auth = await requireChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  const enabled = Boolean(Number(auth.account.chat_enabled));
  if (!enabled) return json({ ok: true, enabled: false, accountId: auth.accountId, displayName: auth.displayName });
  const unreadRow = await env.DB.prepare(`
    SELECT COALESCE(SUM(CASE WHEN c.last_seq > m.last_read_seq THEN c.last_seq - m.last_read_seq ELSE 0 END), 0) AS unread
    FROM chat_members m
    JOIN chat_conversations c ON c.conversation_id = m.conversation_id
    WHERE m.account_id = ?
  `).bind(auth.accountId).first();
  const pendingRow = await env.DB.prepare(`
    SELECT COUNT(*) AS pending FROM chat_friend_requests WHERE to_account_id = ? AND status = 'pending'
  `).bind(auth.accountId).first();
  return json({
    ok: true,
    enabled: true,
    accountId: auth.accountId,
    displayName: auth.displayName,
    unread: Number(unreadRow && unreadRow.unread) || 0,
    pendingRequests: Number(pendingRow && pendingRow.pending) || 0,
    imageMaxBytes: imageLimits(env).maxBytes,
  });
}

async function handleAdminAccess(request, env, helpers) {
  if (!await requireChatAdmin(request, env, helpers)) return json({ error: 'unauthorized' }, 401);
  const body = await helpers.parseJson(request);
  const result = await upsertChatAccountAccess(env, body || {});
  if (!result.ok) return json({ error: result.error || 'accountId required' }, 400);
  return json(result);
}

async function handleAdminAccounts(request, env, helpers) {
  if (!await requireChatAdmin(request, env, helpers)) return json({ error: 'unauthorized' }, 401);
  const url = new URL(request.url);
  const accounts = await listChatAccounts(env, {
    q: url.searchParams.get('q') || '',
    enabled: url.searchParams.get('enabled'),
  });
  return json({ ok: true, accounts });
}

async function handleGetCode(request, env, helpers) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  const now = nowMs();
  const row = await env.DB.prepare(`
    SELECT code, expires_at FROM chat_friend_codes
    WHERE account_id = ? AND consumed_at IS NULL AND expires_at > ?
    ORDER BY created_at DESC LIMIT 1
  `).bind(auth.accountId, now).first();
  if (!row) return json({ ok: true, code: '', expiresAt: 0 });
  return json({ ok: true, code: row.code, expiresAt: Number(row.expires_at) || 0 });
}

async function handleCreateCode(request, env, helpers) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  const now = nowMs();
  await env.DB.prepare('UPDATE chat_friend_codes SET consumed_at = ? WHERE account_id = ? AND consumed_at IS NULL').bind(now, auth.accountId).run();
  let code = '';
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = randomCode();
    try {
      await env.DB.prepare('INSERT INTO chat_friend_codes (code, account_id, expires_at, consumed_at, created_at) VALUES (?, ?, ?, NULL, ?)')
        .bind(candidate, auth.accountId, now + CHAT_CODE_TTL_MS, now).run();
      code = candidate;
      break;
    } catch (_) { /* retry unique collision */ }
  }
  if (!code) return json({ error: 'code create failed' }, 500);
  return json({ ok: true, code, expiresAt: now + CHAT_CODE_TTL_MS });
}

async function lookupUsableCode(env, code) {
  const normalized = normalizeCode(code);
  if (!normalized) return { error: 'invalid code' };
  const row = await env.DB.prepare('SELECT code, account_id, expires_at, consumed_at FROM chat_friend_codes WHERE code = ?').bind(normalized).first();
  if (!row) return { error: 'code not found' };
  if (row.consumed_at) return { error: 'code already used' };
  if (Number(row.expires_at) <= nowMs()) return { error: 'code expired' };
  const owner = await env.DB.prepare('SELECT account_id, display_name, chat_enabled FROM chat_accounts WHERE account_id = ?').bind(row.account_id).first();
  if (!owner || !Number(owner.chat_enabled)) return { error: 'code not found' };
  return { row, owner };
}

async function handlePreviewCode(request, env, helpers) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  const body = await helpers.parseJson(request);
  const lookup = await lookupUsableCode(env, body && body.code);
  if (lookup.error) return json({ error: lookup.error }, lookup.error === 'code expired' || lookup.error === 'code already used' ? 410 : 404);
  if (lookup.owner.account_id === auth.accountId) return json({ error: 'cannot add yourself' }, 400);
  return json({
    ok: true,
    displayName: lookup.owner.display_name || lookup.owner.account_id,
    expiresAt: Number(lookup.row.expires_at) || 0,
  });
}

async function handleCreateRequest(request, env, helpers) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  const body = await helpers.parseJson(request);
  const lookup = await lookupUsableCode(env, body && body.code);
  if (lookup.error) return json({ error: lookup.error }, lookup.error === 'code expired' || lookup.error === 'code already used' ? 410 : 404);
  const targetId = lookup.owner.account_id;
  if (targetId === auth.accountId) return json({ error: 'cannot add yourself' }, 400);
  const [low, high] = pairKey(auth.accountId, targetId);
  const existingConv = await env.DB.prepare('SELECT conversation_id FROM chat_conversations WHERE member_low = ? AND member_high = ?').bind(low, high).first();
  if (existingConv) return json({ error: 'already friends' }, 409);
  const pending = await env.DB.prepare(`
    SELECT request_id FROM chat_friend_requests
    WHERE status = 'pending' AND ((from_account_id = ? AND to_account_id = ?) OR (from_account_id = ? AND to_account_id = ?))
  `).bind(auth.accountId, targetId, targetId, auth.accountId).first();
  if (pending) return json({ error: 'request already pending' }, 409);

  const consumed = await env.DB.prepare(`
    UPDATE chat_friend_codes SET consumed_at = ?
    WHERE code = ? AND consumed_at IS NULL AND expires_at > ?
  `).bind(nowMs(), lookup.row.code, nowMs()).run();
  if (!consumed.meta || consumed.meta.changes !== 1) return json({ error: 'code already used' }, 410);

  const requestId = randomId('req_');
  await env.DB.prepare(`
    INSERT INTO chat_friend_requests (request_id, from_account_id, to_account_id, from_display_name, status, created_at)
    VALUES (?, ?, ?, ?, 'pending', ?)
  `).bind(requestId, auth.accountId, targetId, auth.displayName, nowMs()).run();
  await notifyAccount(env, targetId, { type: 'friend-request', requestId, fromDisplayName: auth.displayName });
  return json({ ok: true, requestId, displayName: lookup.owner.display_name || targetId });
}

async function handleListRequests(request, env, helpers) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  const incoming = await env.DB.prepare(`
    SELECT request_id, from_account_id, from_display_name, created_at
    FROM chat_friend_requests
    WHERE to_account_id = ? AND status = 'pending'
    ORDER BY created_at DESC
  `).bind(auth.accountId).all();
  const outgoing = await env.DB.prepare(`
    SELECT r.request_id, r.to_account_id, a.display_name, r.created_at
    FROM chat_friend_requests r
    LEFT JOIN chat_accounts a ON a.account_id = r.to_account_id
    WHERE r.from_account_id = ? AND r.status = 'pending'
    ORDER BY r.created_at DESC
  `).bind(auth.accountId).all();
  return json({
    ok: true,
    incoming: (incoming.results || []).map((row) => ({
      requestId: row.request_id,
      fromAccountId: row.from_account_id,
      displayName: row.from_display_name || row.from_account_id,
      createdAt: Number(row.created_at) || 0,
    })),
    outgoing: (outgoing.results || []).map((row) => ({
      requestId: row.request_id,
      toAccountId: row.to_account_id,
      displayName: row.display_name || row.to_account_id,
      createdAt: Number(row.created_at) || 0,
    })),
  });
}

async function ensureConversation(env, accountA, accountB) {
  const [low, high] = pairKey(accountA, accountB);
  const existing = await env.DB.prepare('SELECT conversation_id FROM chat_conversations WHERE member_low = ? AND member_high = ?').bind(low, high).first();
  if (existing) return existing.conversation_id;
  const conversationId = randomId('dm_');
  const now = nowMs();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO chat_conversations (conversation_id, member_low, member_high, last_seq, last_preview, created_at) VALUES (?, ?, ?, 0, \'\', ?)').bind(conversationId, low, high, now),
    env.DB.prepare('INSERT INTO chat_members (conversation_id, account_id, last_read_seq) VALUES (?, ?, 0)').bind(conversationId, accountA),
    env.DB.prepare('INSERT INTO chat_members (conversation_id, account_id, last_read_seq) VALUES (?, ?, 0)').bind(conversationId, accountB),
  ]);
  return conversationId;
}

async function handleRespondRequest(request, env, helpers, accept) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  const body = await helpers.parseJson(request);
  const requestId = cleanId(body && body.requestId, 80);
  if (!requestId) return json({ error: 'requestId required' }, 400);
  const row = await env.DB.prepare('SELECT * FROM chat_friend_requests WHERE request_id = ?').bind(requestId).first();
  if (!row || row.to_account_id !== auth.accountId) return json({ error: 'request not found' }, 404);
  if (row.status !== 'pending') return json({ error: 'request already handled' }, 409);
  const now = nowMs();
  await env.DB.prepare('UPDATE chat_friend_requests SET status = ?, responded_at = ? WHERE request_id = ? AND status = \'pending\'')
    .bind(accept ? 'accepted' : 'rejected', now, requestId).run();
  if (!accept) {
    await notifyAccount(env, row.from_account_id, { type: 'friend-request-rejected', requestId });
    return json({ ok: true, status: 'rejected' });
  }
  const conversationId = await ensureConversation(env, row.from_account_id, row.to_account_id);
  const payload = { type: 'friend-accepted', requestId, conversationId };
  await notifyAccount(env, row.from_account_id, payload);
  await notifyAccount(env, row.to_account_id, payload);
  return json({ ok: true, status: 'accepted', conversationId });
}

async function conversationSummaries(env, accountId) {
  const rows = await env.DB.prepare(`
    SELECT c.conversation_id, c.last_seq, c.last_message_at, c.last_preview, c.member_low, c.member_high,
           m.last_read_seq,
           CASE WHEN c.member_low = ? THEN c.member_high ELSE c.member_low END AS peer_id
    FROM chat_members m
    JOIN chat_conversations c ON c.conversation_id = m.conversation_id
    WHERE m.account_id = ?
    ORDER BY COALESCE(c.last_message_at, c.created_at) DESC
  `).bind(accountId, accountId).all();
  const summaries = [];
  for (const row of rows.results || []) {
    const peer = await env.DB.prepare('SELECT display_name FROM chat_accounts WHERE account_id = ?').bind(row.peer_id).first();
    const lastSeq = Number(row.last_seq) || 0;
    const lastRead = Number(row.last_read_seq) || 0;
    summaries.push({
      conversationId: row.conversation_id,
      peerAccountId: row.peer_id,
      peerDisplayName: (peer && peer.display_name) || row.peer_id,
      lastSeq,
      lastReadSeq: lastRead,
      unread: Math.max(0, lastSeq - lastRead),
      lastPreview: row.last_preview || '',
      lastMessageAt: Number(row.last_message_at) || 0,
    });
  }
  return summaries;
}

async function handleListConversations(request, env, helpers) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  return json({ ok: true, conversations: await conversationSummaries(env, auth.accountId) });
}

async function handleHistory(request, env, helpers, conversationId) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  if (!await isMember(env, conversationId, auth.accountId)) return json({ error: 'forbidden' }, 403);
  const url = new URL(request.url);
  const beforeSeq = Number(url.searchParams.get('beforeSeq') || 0);
  const afterSeq = Number(url.searchParams.get('afterSeq') || 0);
  const limit = Math.min(CHAT_HISTORY_PAGE_SIZE, Math.max(1, Number(url.searchParams.get('limit') || CHAT_HISTORY_PAGE_SIZE)));
  let rows;
  if (afterSeq > 0) {
    rows = await env.DB.prepare(`
      SELECT * FROM chat_messages WHERE conversation_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?
    `).bind(conversationId, afterSeq, limit).all();
  } else if (beforeSeq > 0) {
    rows = await env.DB.prepare(`
      SELECT * FROM chat_messages WHERE conversation_id = ? AND seq < ? ORDER BY seq DESC LIMIT ?
    `).bind(conversationId, beforeSeq, limit).all();
  } else {
    rows = await env.DB.prepare(`
      SELECT * FROM chat_messages WHERE conversation_id = ? ORDER BY seq DESC LIMIT ?
    `).bind(conversationId, limit).all();
  }
  const list = (rows.results || []).map(publicMessage);
  if (!(afterSeq > 0)) list.reverse();
  return json({ ok: true, messages: list, hasMore: list.length === limit });
}

async function handleRead(request, env, helpers, conversationId) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  if (!await isMember(env, conversationId, auth.accountId)) return json({ error: 'forbidden' }, 403);
  const body = await helpers.parseJson(request);
  const seq = Math.max(0, Number(body && body.seq) || 0);
  await env.DB.prepare(`
    UPDATE chat_members SET last_read_seq = CASE WHEN last_read_seq < ? THEN ? ELSE last_read_seq END
    WHERE conversation_id = ? AND account_id = ?
  `).bind(seq, seq, conversationId, auth.accountId).run();
  return json({ ok: true });
}

async function insertMessage(env, conversationId, senderId, clientMessageId, kind, body, imageId) {
  const existing = await env.DB.prepare('SELECT * FROM chat_messages WHERE sender_id = ? AND client_message_id = ?').bind(senderId, clientMessageId).first();
  if (existing) return { message: publicMessage(existing), duplicated: true };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const conv = await env.DB.prepare('SELECT last_seq FROM chat_conversations WHERE conversation_id = ?').bind(conversationId).first();
    if (!conv) return { error: 'conversation not found' };
    const seq = (Number(conv.last_seq) || 0) + 1;
    const messageId = randomId('msg_');
    const createdAt = nowMs();
    const preview = kind === 'image' ? '[图片]' : String(body || '').slice(0, 80);
    try {
      await env.DB.batch([
        env.DB.prepare(`
          INSERT INTO chat_messages (message_id, conversation_id, sender_id, client_message_id, seq, kind, body, image_id, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(messageId, conversationId, senderId, clientMessageId, seq, kind, body || '', imageId || null, createdAt),
        env.DB.prepare(`
          UPDATE chat_conversations SET last_seq = ?, last_message_at = ?, last_preview = ? WHERE conversation_id = ? AND last_seq = ?
        `).bind(seq, createdAt, preview, conversationId, seq - 1),
      ]);
      const saved = await env.DB.prepare('SELECT * FROM chat_messages WHERE message_id = ?').bind(messageId).first();
      if (saved) return { message: publicMessage(saved), duplicated: false };
    } catch (_) {
      const raced = await env.DB.prepare('SELECT * FROM chat_messages WHERE sender_id = ? AND client_message_id = ?').bind(senderId, clientMessageId).first();
      if (raced) return { message: publicMessage(raced), duplicated: true };
    }
  }
  return { error: 'message save failed' };
}

async function handleSendMessage(request, env, helpers, conversationId) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  if (!await isMember(env, conversationId, auth.accountId)) return json({ error: 'forbidden' }, 403);
  const body = await helpers.parseJson(request);
  const clientMessageId = cleanId(body && body.clientMessageId, 80);
  if (!clientMessageId) return json({ error: 'clientMessageId required' }, 400);
  const kind = body && body.kind === 'image' ? 'image' : 'text';
  let text = '';
  let imageId = '';
  if (kind === 'text') {
    text = String(body && body.body || '').trim();
    if (!text) return json({ error: 'empty message' }, 400);
    if (text.length > CHAT_TEXT_MAX) return json({ error: 'message too long' }, 400);
  } else {
    imageId = cleanId(body && body.imageId, 80);
    const image = await env.DB.prepare('SELECT * FROM chat_images WHERE image_id = ?').bind(imageId).first();
    if (!image || image.uploader_id !== auth.accountId || image.conversation_id !== conversationId) return json({ error: 'image not found' }, 404);
    if (image.status === 'pending') {
      await env.DB.prepare('UPDATE chat_images SET status = \'attached\' WHERE image_id = ? AND status = \'pending\'').bind(imageId).run();
    }
    text = '';
  }
  const saved = await insertMessage(env, conversationId, auth.accountId, clientMessageId, kind, text, imageId);
  if (saved.error) return json({ error: saved.error }, 500);
  if (!saved.duplicated) {
    await notifyMembers(env, conversationId, { type: 'message', conversationId, message: saved.message });
  }
  return json({ ok: true, message: saved.message, duplicated: saved.duplicated });
}

async function handleUploadImage(request, env, helpers) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  if (!env.CHAT_IMAGES) return json({ error: 'image storage unavailable' }, 503);
  const conversationId = cleanId(request.headers.get('x-chat-conversation-id') || new URL(request.url).searchParams.get('conversationId'), 80);
  if (!conversationId) return json({ error: 'conversationId required' }, 400);
  if (!await isMember(env, conversationId, auth.accountId)) return json({ error: 'forbidden' }, 403);
  const limits = imageLimits(env);
  const buffer = new Uint8Array(await request.arrayBuffer());
  if (!buffer.length) return json({ error: 'empty image' }, 400);
  if (buffer.length > limits.maxBytes) return json({ error: 'image too large', maxBytes: limits.maxBytes }, 413);
  const mime = detectImageMime(buffer);
  if (!mime) return json({ error: 'unsupported image format' }, 415);
  const used = Number(auth.account.image_bytes_used) || 0;
  if (used + buffer.length > limits.quotaBytes) return json({ error: 'image quota exceeded', quotaBytes: limits.quotaBytes }, 413);

  const imageId = randomId('img_');
  const r2Key = 'chat/' + conversationId + '/' + imageId;
  try {
    await env.CHAT_IMAGES.put(r2Key, buffer, { httpMetadata: { contentType: mime } });
  } catch (error) {
    return json({ error: 'image upload failed' }, 502);
  }
  try {
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO chat_images (image_id, conversation_id, uploader_id, r2_key, mime, byte_size, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
      `).bind(imageId, conversationId, auth.accountId, r2Key, mime, buffer.length, nowMs()),
      env.DB.prepare('UPDATE chat_accounts SET image_bytes_used = image_bytes_used + ?, updated_at = ? WHERE account_id = ?')
        .bind(buffer.length, nowMs(), auth.accountId),
    ]);
  } catch (error) {
    try { await env.CHAT_IMAGES.delete(r2Key); } catch (_) { /* leftover cleaned later if delete also fails */ }
    return json({ error: 'image metadata save failed' }, 500);
  }
  return json({ ok: true, imageId, mime, byteSize: buffer.length });
}

async function handleGetImage(request, env, helpers, imageId) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  if (!env.CHAT_IMAGES) return json({ error: 'image storage unavailable' }, 503);
  const image = await env.DB.prepare('SELECT * FROM chat_images WHERE image_id = ?').bind(imageId).first();
  if (!image || image.status === 'deleted') return json({ error: 'image not found' }, 404);
  if (!await isMember(env, image.conversation_id, auth.accountId)) return json({ error: 'forbidden' }, 403);
  const object = await env.CHAT_IMAGES.get(image.r2_key);
  if (!object) return json({ error: 'image not found' }, 404);
  return new Response(object.body, {
    status: 200,
    headers: {
      ...corsHeaders(),
      'content-type': image.mime || 'application/octet-stream',
      'cache-control': 'private, max-age=300',
      'content-length': String(image.byte_size || ''),
    },
  });
}

async function handleWsTicket(request, env, helpers) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  const ticket = randomId('tkt_');
  await env.DB.prepare('INSERT INTO chat_ws_tickets (ticket, account_id, expires_at) VALUES (?, ?, ?)').bind(ticket, auth.accountId, nowMs() + CHAT_TICKET_TTL_MS).run();
  return json({ ok: true, ticket, expiresAt: nowMs() + CHAT_TICKET_TTL_MS });
}

async function handleWebSocket(request, env) {
  await ensureChatSchema(env);
  const ticket = cleanId(new URL(request.url).searchParams.get('ticket'), 80);
  if (!ticket) return json({ error: 'ticket required' }, 401);
  const row = await env.DB.prepare('SELECT ticket, account_id, expires_at FROM chat_ws_tickets WHERE ticket = ?').bind(ticket).first();
  await env.DB.prepare('DELETE FROM chat_ws_tickets WHERE ticket = ? OR expires_at <= ?').bind(ticket, nowMs()).run();
  if (!row || Number(row.expires_at) <= nowMs()) return json({ error: 'invalid ticket' }, 401);
  const account = await env.DB.prepare('SELECT chat_enabled FROM chat_accounts WHERE account_id = ?').bind(row.account_id).first();
  if (!account || !Number(account.chat_enabled)) return json({ error: 'chat disabled' }, 403);
  if (!env.CHAT_HUB) return json({ error: 'realtime unavailable' }, 503);
  if (request.headers.get('Upgrade') !== 'websocket') return json({ error: 'websocket required' }, 426);
  const id = env.CHAT_HUB.idFromName(row.account_id);
  return env.CHAT_HUB.get(id).fetch(request);
}

async function handleSync(request, env, helpers) {
  const auth = await requireEnabledChatUser(request, env, helpers);
  if (auth.error) return auth.error;
  const url = new URL(request.url);
  const conversationId = cleanId(url.searchParams.get('conversationId'), 80);
  const afterSeq = Math.max(0, Number(url.searchParams.get('afterSeq') || 0));
  const conversations = await conversationSummaries(env, auth.accountId);
  let messages = [];
  if (conversationId) {
    if (!await isMember(env, conversationId, auth.accountId)) return json({ error: 'forbidden' }, 403);
    const rows = await env.DB.prepare(`
      SELECT * FROM chat_messages WHERE conversation_id = ? AND seq > ? ORDER BY seq ASC LIMIT 100
    `).bind(conversationId, afterSeq).all();
    messages = (rows.results || []).map(publicMessage);
  }
  const incoming = await env.DB.prepare(`
    SELECT request_id, from_account_id, from_display_name, created_at
    FROM chat_friend_requests WHERE to_account_id = ? AND status = 'pending' ORDER BY created_at DESC
  `).bind(auth.accountId).all();
  return json({
    ok: true,
    conversations,
    messages,
    incoming: (incoming.results || []).map((row) => ({
      requestId: row.request_id,
      fromAccountId: row.from_account_id,
      displayName: row.from_display_name || row.from_account_id,
      createdAt: Number(row.created_at) || 0,
    })),
  });
}

export async function cleanupChatOrphans(env) {
  if (!env || !env.DB) return { deleted: 0 };
  await ensureChatSchema(env);
  const cutoff = nowMs() - CHAT_ORPHAN_MAX_AGE_MS;
  const rows = await env.DB.prepare(`
    SELECT image_id, uploader_id, r2_key, byte_size FROM chat_images WHERE status = 'pending' AND created_at <= ?
  `).bind(cutoff).all();
  let deleted = 0;
  for (const row of rows.results || []) {
    if (env.CHAT_IMAGES) {
      try { await env.CHAT_IMAGES.delete(row.r2_key); } catch (_) { /* keep going */ }
    }
    await env.DB.batch([
      env.DB.prepare('UPDATE chat_images SET status = \'deleted\' WHERE image_id = ?').bind(row.image_id),
      env.DB.prepare('UPDATE chat_accounts SET image_bytes_used = CASE WHEN image_bytes_used > ? THEN image_bytes_used - ? ELSE 0 END, updated_at = ? WHERE account_id = ?')
        .bind(row.byte_size, row.byte_size, nowMs(), row.uploader_id),
    ]);
    deleted += 1;
  }
  await env.DB.prepare('DELETE FROM chat_ws_tickets WHERE expires_at <= ?').bind(nowMs()).run();
  return { deleted };
}

export async function handleChatRequest(request, env, helpers) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/chat/')) return null;
  if (request.method === 'OPTIONS') return json({ ok: true });
  if (url.pathname === '/chat/ws' && request.method === 'GET') return handleWebSocket(request, env);
  if (url.pathname === '/chat/admin/access' && request.method === 'POST') return handleAdminAccess(request, env, helpers);
  if (url.pathname === '/chat/admin/accounts' && request.method === 'GET') return handleAdminAccounts(request, env, helpers);
  if (url.pathname === '/chat/status' && request.method === 'GET') return handleStatus(request, env, helpers);
  if (url.pathname === '/chat/code' && request.method === 'GET') return handleGetCode(request, env, helpers);
  if (url.pathname === '/chat/code' && request.method === 'POST') return handleCreateCode(request, env, helpers);
  if (url.pathname === '/chat/code/preview' && request.method === 'POST') return handlePreviewCode(request, env, helpers);
  if (url.pathname === '/chat/requests' && request.method === 'POST') return handleCreateRequest(request, env, helpers);
  if (url.pathname === '/chat/requests' && request.method === 'GET') return handleListRequests(request, env, helpers);
  if (url.pathname === '/chat/requests/accept' && request.method === 'POST') return handleRespondRequest(request, env, helpers, true);
  if (url.pathname === '/chat/requests/reject' && request.method === 'POST') return handleRespondRequest(request, env, helpers, false);
  if (url.pathname === '/chat/conversations' && request.method === 'GET') return handleListConversations(request, env, helpers);
  if (url.pathname === '/chat/sync' && request.method === 'GET') return handleSync(request, env, helpers);
  if (url.pathname === '/chat/ws-ticket' && request.method === 'POST') return handleWsTicket(request, env, helpers);
  if (url.pathname === '/chat/images' && request.method === 'POST') return handleUploadImage(request, env, helpers);
  const imageMatch = /^\/chat\/images\/([A-Za-z0-9_]+)$/.exec(url.pathname);
  if (imageMatch && request.method === 'GET') return handleGetImage(request, env, helpers, imageMatch[1]);
  const historyMatch = /^\/chat\/conversations\/([A-Za-z0-9_]+)\/messages$/.exec(url.pathname);
  if (historyMatch && request.method === 'GET') return handleHistory(request, env, helpers, historyMatch[1]);
  if (historyMatch && request.method === 'POST') return handleSendMessage(request, env, helpers, historyMatch[1]);
  const readMatch = /^\/chat\/conversations\/([A-Za-z0-9_]+)\/read$/.exec(url.pathname);
  if (readMatch && request.method === 'POST') return handleRead(request, env, helpers, readMatch[1]);
  return json({ error: 'not found' }, 404);
}
