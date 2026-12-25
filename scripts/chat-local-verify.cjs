#!/usr/bin/env node
'use strict';

const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const BASE = process.env.CHAT_TEST_BASE || 'http://127.0.0.1:8787';
const SECRET = process.env.WORKER_TOKEN_SECRET || 'local-chat-dev-worker-token-secret';
const API_KEY = process.env.API_KEY || 'local-chat-dev-api-key';
const WORKER_DIR = path.resolve(__dirname, '..', 'cloudflare', 'plm-cloud-backup');

const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

function b64url(value) {
  return Buffer.from(value).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function mintToken(accountId, displayName) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT', kid: 'plm-worker-v1' }));
  const payload = b64url(JSON.stringify({
    iss: 'plm-floating-helper',
    ver: 1,
    sub: accountId,
    userName: displayName,
    accessNames: [displayName],
    tenantId: 'xy',
    companyName: 'local',
    iat: issuedAt,
    exp: issuedAt + 8 * 60 * 60,
  }));
  const signingInput = header + '.' + payload;
  const signature = crypto.createHmac('sha256', SECRET).update(signingInput).digest();
  return signingInput + '.' + b64url(signature);
}

async function api(token, pathname, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (token) headers.authorization = 'Bearer ' + token;
  if (options.apiKey) headers['x-api-key'] = API_KEY;
  if (options.body && !options.raw) headers['content-type'] = 'application/json';
  const response = await fetch(BASE + pathname, {
    method: options.method || 'GET',
    headers,
    body: options.raw ? options.body : (options.body ? JSON.stringify(options.body) : undefined),
  });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : Buffer.from(await response.arrayBuffer());
  return { status: response.status, data, headers: response.headers };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function d1(sql) {
  const result = spawnSync('npx', ['wrangler', 'd1', 'execute', 'plm-cloud-backup-db', '--local', '--command', sql], {
    cwd: WORKER_DIR,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error('d1 execute failed: ' + (result.stderr || result.stdout));
  }
  return result.stdout;
}

async function waitForHealth() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const response = await fetch(BASE + '/health');
      if (response.ok) return;
    } catch (_) { /* retry */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('local wrangler is not reachable at ' + BASE);
}

async function openSocket(token) {
  const ticket = await api(token, '/chat/ws-ticket', { method: 'POST', body: {} });
  assert(ticket.status === 200 && ticket.data.ticket, 'ws ticket failed');
  const url = BASE.replace(/^http/, 'ws') + '/chat/ws?ticket=' + encodeURIComponent(ticket.data.ticket);
  const socket = new WebSocket(url);
  const messages = [];
  socket.addEventListener('message', (event) => {
    if (event.data === 'pong') return;
    try { messages.push(JSON.parse(event.data)); } catch (_) { messages.push(event.data); }
  });
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve);
    socket.addEventListener('error', () => reject(new Error('websocket failed')));
  });
  return { socket, messages };
}

async function main() {
  const results = [];
  const record = (name, detail) => {
    results.push({ name, detail });
    console.log('PASS  ' + name + '  ' + detail);
  };

  await waitForHealth();
  const health = await api('', '/health');
  assert(health.status === 200 && health.data.ok, 'health check failed');
  const backup = await api('', '/backup/load?backupId=' + 'a'.repeat(64));
  assert(backup.status === 401, 'legacy backup endpoint should still require auth, got ' + backup.status);
  record('compatibility', ' /health 200, /backup/load still 401 without auth');

  const suffix = String(Date.now());
  const alice = { id: 'chat-test-alice-' + suffix, name: '测试甲' };
  const bob = { id: 'chat-test-bob-' + suffix, name: '测试乙' };
  const cara = { id: 'chat-test-cara-' + suffix, name: '测试丙' };
  const aliceToken = mintToken(alice.id, alice.name);
  const bobToken = mintToken(bob.id, bob.name);
  const caraToken = mintToken(cara.id, cara.name);

  for (const user of [alice, bob, cara]) {
    const enabled = await api('', '/chat/admin/access', {
      method: 'POST',
      apiKey: true,
      body: { accountId: user.id, displayName: user.name, enabled: true },
    });
    assert(enabled.status === 200 && enabled.data.enabled, 'enable chat failed for ' + user.id);
  }

  const disabledStatus = await api(mintToken('chat-test-disabled-' + suffix, '未开通'), '/chat/status');
  assert(disabledStatus.status === 200 && disabledStatus.data.enabled === false, 'chat should default off');
  record('default-off', 'unenabled account gets enabled:false');

  const aliceCode = await api(aliceToken, '/chat/code', { method: 'POST', body: {} });
  assert(aliceCode.status === 200 && aliceCode.data.code, 'alice code create failed');
  const preview = await api(bobToken, '/chat/code/preview', { method: 'POST', body: { code: aliceCode.data.code } });
  assert(preview.status === 200 && preview.data.displayName === alice.name, 'preview should show PLM display name');
  record('preview-name', 'Bob sees Alice display name ' + preview.data.displayName);

  d1("UPDATE chat_friend_codes SET expires_at = 1 WHERE code = '" + aliceCode.data.code.replace(/'/g, '') + "'");
  const expired = await api(bobToken, '/chat/code/preview', { method: 'POST', body: { code: aliceCode.data.code } });
  assert(expired.status === 410 && expired.data.error === 'code expired', 'expired code should be rejected, got ' + JSON.stringify(expired));
  record('code-expired', 'expired code preview returned 410 code expired');

  const fresh = await api(aliceToken, '/chat/code', { method: 'POST', body: {} });
  const firstRequest = await api(bobToken, '/chat/requests', { method: 'POST', body: { code: fresh.data.code } });
  assert(firstRequest.status === 200 && firstRequest.data.requestId, 'first friend request failed');
  const reuse = await api(caraToken, '/chat/requests', { method: 'POST', body: { code: fresh.data.code } });
  assert(reuse.status === 410 && reuse.data.error === 'code already used', 'reused code should fail, got ' + JSON.stringify(reuse));
  record('code-reuse', 'second submit after successful request returned 410 code already used');

  const bobInboxBefore = await api(bobToken, '/chat/requests');
  assert((bobInboxBefore.data.incoming || []).length === 0, 'Bob should not see Alice request as incoming');
  const aliceInbox = await api(aliceToken, '/chat/requests');
  assert((aliceInbox.data.incoming || []).some((item) => item.requestId === firstRequest.data.requestId), 'offline recipient should keep pending request');
  record('offline-request', 'Alice stayed offline and still received the pending request');

  const accepted = await api(aliceToken, '/chat/requests/accept', { method: 'POST', body: { requestId: firstRequest.data.requestId } });
  assert(accepted.status === 200 && accepted.data.conversationId, 'accept failed');
  const aliceConvs = await api(aliceToken, '/chat/conversations');
  const bobConvs = await api(bobToken, '/chat/conversations');
  assert(aliceConvs.data.conversations[0].conversationId === accepted.data.conversationId, 'Alice missing conversation');
  assert(bobConvs.data.conversations[0].conversationId === accepted.data.conversationId, 'Bob missing conversation');
  record('accept-conversation', 'both sides share conversation ' + accepted.data.conversationId);

  const conversationId = accepted.data.conversationId;
  const bobLive = await openSocket(bobToken);
  const textId = 'cmsg_text_dup_1';
  const sendText = await api(aliceToken, '/chat/conversations/' + conversationId + '/messages', {
    method: 'POST',
    body: { clientMessageId: textId, kind: 'text', body: '你好，这是一条文字' },
  });
  assert(sendText.status === 200 && sendText.data.message.seq === 1, 'text send failed');
  const sendTextAgain = await api(aliceToken, '/chat/conversations/' + conversationId + '/messages', {
    method: 'POST',
    body: { clientMessageId: textId, kind: 'text', body: '你好，这是一条文字' },
  });
  assert(sendTextAgain.status === 200 && sendTextAgain.data.duplicated === true, 'duplicate text should be idempotent');
  assert(sendTextAgain.data.message.messageId === sendText.data.message.messageId, 'duplicate send created a second message');
  const historyAfterDup = await api(bobToken, '/chat/conversations/' + conversationId + '/messages');
  assert(historyAfterDup.data.messages.length === 1, 'duplicate send appeared twice');
  record('duplicate-send', 'same clientMessageId returned the original message once');

  const badUpload = await api(aliceToken, '/chat/images?conversationId=' + conversationId, {
    method: 'POST',
    raw: true,
    headers: { 'content-type': 'application/octet-stream', 'x-chat-conversation-id': conversationId },
    body: Buffer.from('not-an-image'),
  });
  assert(badUpload.status === 415, 'invalid image format should fail, got ' + badUpload.status);
  const goodUpload = await api(aliceToken, '/chat/images?conversationId=' + conversationId, {
    method: 'POST',
    raw: true,
    headers: { 'content-type': 'image/png', 'x-chat-conversation-id': conversationId },
    body: PNG,
  });
  assert(goodUpload.status === 200 && goodUpload.data.imageId, 'retry upload failed');
  const imageMsgId = 'cmsg_image_1';
  const sendImage = await api(aliceToken, '/chat/conversations/' + conversationId + '/messages', {
    method: 'POST',
    body: { clientMessageId: imageMsgId, kind: 'image', imageId: goodUpload.data.imageId },
  });
  assert(sendImage.status === 200 && sendImage.data.message.kind === 'image', 'image message failed');
  record('image-retry', 'invalid upload returned 415, retry with PNG succeeded and message saved');

  const memberRead = await api(bobToken, '/chat/images/' + goodUpload.data.imageId);
  assert(memberRead.status === 200 && Buffer.isBuffer(memberRead.data) && memberRead.data.length === PNG.length, 'member image read failed');
  const strangerRead = await api(caraToken, '/chat/images/' + goodUpload.data.imageId);
  assert(strangerRead.status === 403, 'non-member image read should be 403, got ' + strangerRead.status);
  record('image-acl', 'member read 200, non-member read 403');

  await new Promise((resolve) => setTimeout(resolve, 300));
  assert(bobLive.messages.some((item) => item && item.type === 'message' && item.message && item.message.kind === 'text'), 'Bob websocket missed text');
  bobLive.socket.close();
  await new Promise((resolve) => setTimeout(resolve, 200));

  const offlineText = await api(aliceToken, '/chat/conversations/' + conversationId + '/messages', {
    method: 'POST',
    body: { clientMessageId: 'cmsg_text_offline', kind: 'text', body: '断线后的文字' },
  });
  const offlineUpload = await api(aliceToken, '/chat/images?conversationId=' + conversationId, {
    method: 'POST',
    raw: true,
    headers: { 'content-type': 'image/png', 'x-chat-conversation-id': conversationId },
    body: PNG,
  });
  const offlineImage = await api(aliceToken, '/chat/conversations/' + conversationId + '/messages', {
    method: 'POST',
    body: { clientMessageId: 'cmsg_image_offline', kind: 'image', imageId: offlineUpload.data.imageId },
  });
  assert(offlineText.status === 200 && offlineImage.status === 200, 'offline sends failed');

  const catchUp = await api(bobToken, '/chat/sync?conversationId=' + conversationId + '&afterSeq=2');
  const kinds = (catchUp.data.messages || []).map((item) => item.kind + ':' + (item.body || item.imageId));
  assert((catchUp.data.messages || []).some((item) => item.body === '断线后的文字'), 'catch-up missed offline text');
  assert((catchUp.data.messages || []).some((item) => item.kind === 'image' && item.imageId === offlineUpload.data.imageId), 'catch-up missed offline image');
  const bobLive2 = await openSocket(bobToken);
  bobLive2.socket.close();
  record('reconnect-catchup', 'after disconnect, sync afterSeq recovered text and image: ' + kinds.join(', '));

  const unread = await api(bobToken, '/chat/status');
  assert(Number(unread.data.unread) >= 1, 'unread badge count missing');
  const page = await api(bobToken, '/chat/conversations/' + conversationId + '/messages?limit=2');
  assert(page.data.messages.length === 2 && page.data.hasMore === true, 'history pagination failed');
  record('unread-pagination', 'unread=' + unread.data.unread + ', first page size 2 with hasMore');

  console.log('\nAll local chat checks passed: ' + results.length);
}

main().catch((error) => {
  console.error('FAIL  ' + (error && error.stack || error));
  process.exit(1);
});
