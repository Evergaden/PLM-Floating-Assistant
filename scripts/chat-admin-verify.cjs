#!/usr/bin/env node
'use strict';

const BASE = process.env.CHAT_TEST_BASE || 'http://127.0.0.1:8787';
const API_KEY = process.env.API_KEY || 'local-chat-dev-api-key';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'local-chat-dev-admin-password';
const ACCOUNT_ID = 'chat-admin-manual-' + Date.now();
const DISPLAY_NAME = '后台手动开通';

function assert(condition, message) {
  if (!condition) throw new Error(message);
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

async function request(pathname, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.apiKey) headers['x-api-key'] = API_KEY;
  if (options.cookie) headers.cookie = options.cookie;
  if (options.json) headers['content-type'] = 'application/json';
  if (options.form) headers['content-type'] = 'application/x-www-form-urlencoded';
  const response = await fetch(BASE + pathname, {
    method: options.method || 'GET',
    headers,
    redirect: 'manual',
    body: options.json ? JSON.stringify(options.json) : (options.form ? new URLSearchParams(options.form).toString() : undefined),
  });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : await response.text();
  return { status: response.status, data, headers: response.headers };
}

function cookieFrom(response) {
  const raw = response.headers.get('set-cookie') || '';
  const match = raw.match(/plm_admin=([^;]+)/);
  return match ? 'plm_admin=' + match[1] : '';
}

function findAccount(payload, accountId) {
  return ((payload && payload.accounts) || []).find((item) => item.accountId === accountId) || null;
}

async function main() {
  await waitForHealth();
  const results = [];

  const unauthList = await request('/chat/admin/accounts');
  assert(unauthList.status === 401, 'unauthenticated list should be 401, got ' + unauthList.status);
  results.push('unauthenticated list blocked');

  const unauthAccess = await request('/chat/admin/access', {
    method: 'POST',
    json: { accountId: ACCOUNT_ID, displayName: DISPLAY_NAME, enabled: true },
  });
  assert(unauthAccess.status === 401, 'unauthenticated access write should be 401, got ' + unauthAccess.status);
  results.push('unauthenticated access write blocked');

  const unauthPage = await request('/admin');
  assert(unauthPage.status === 303 && String(unauthPage.headers.get('location') || '').includes('/admin/login'), 'unauthenticated admin page should redirect to login');
  results.push('unauthenticated admin page redirected');

  const unauthForm = await request('/admin/chat/access', {
    method: 'POST',
    form: { accountId: ACCOUNT_ID, displayName: DISPLAY_NAME, enabled: '1' },
  });
  assert(unauthForm.status === 303 && String(unauthForm.headers.get('location') || '').includes('/admin/login'), 'unauthenticated admin form should redirect to login');
  results.push('unauthenticated admin form redirected');

  const listed = await request('/chat/admin/accounts', { apiKey: true });
  assert(listed.status === 200 && listed.data && listed.data.ok && Array.isArray(listed.data.accounts), 'API_KEY list should succeed');
  results.push('admin listed chat accounts');

  const created = await request('/chat/admin/access', {
    method: 'POST',
    apiKey: true,
    json: { accountId: ACCOUNT_ID, displayName: DISPLAY_NAME, enabled: true },
  });
  assert(created.status === 200 && created.data && created.data.enabled === true, 'manual add/enable failed');
  const afterCreate = await request('/chat/admin/accounts?q=' + encodeURIComponent(ACCOUNT_ID), { apiKey: true });
  const createdRow = findAccount(afterCreate.data, ACCOUNT_ID);
  assert(createdRow && createdRow.enabled && createdRow.displayName === DISPLAY_NAME, 'created account missing from list');
  results.push('manual add and enable');

  const disabled = await request('/chat/admin/access', {
    method: 'POST',
    apiKey: true,
    json: { accountId: ACCOUNT_ID, enabled: false },
  });
  assert(disabled.status === 200 && disabled.data && disabled.data.enabled === false, 'disable failed');
  const afterDisable = findAccount((await request('/chat/admin/accounts?q=' + encodeURIComponent(ACCOUNT_ID), { apiKey: true })).data, ACCOUNT_ID);
  assert(afterDisable && afterDisable.enabled === false && afterDisable.displayName === DISPLAY_NAME, 'disabled account state mismatch');
  results.push('toggle close');

  const enabled = await request('/chat/admin/access', {
    method: 'POST',
    apiKey: true,
    json: { accountId: ACCOUNT_ID, enabled: true },
  });
  assert(enabled.status === 200 && enabled.data && enabled.data.enabled === true, 're-enable failed');
  results.push('toggle open');

  const login = await request('/admin/login', {
    method: 'POST',
    form: { password: ADMIN_PASSWORD },
  });
  const cookie = cookieFrom(login);
  assert(login.status === 303 && cookie, 'admin login failed; set ADMIN_PASSWORD and ADMIN_SESSION_SECRET in local .dev.vars');
  const page = await request('/admin', { cookie });
  assert(page.status === 200 && String(page.data).includes('聊天权限管理') && String(page.data).includes(ACCOUNT_ID), 'admin page missing chat permission module');
  results.push('admin page shows chat permission module');

  const sessionList = await request('/chat/admin/accounts?q=' + encodeURIComponent(DISPLAY_NAME), { cookie });
  assert(sessionList.status === 200 && findAccount(sessionList.data, ACCOUNT_ID), 'admin session list failed');
  results.push('admin session listed accounts');

  const sessionOff = await request('/admin/chat/access', {
    method: 'POST',
    cookie,
    form: { accountId: ACCOUNT_ID, displayName: DISPLAY_NAME, enabled: '0' },
  });
  assert(sessionOff.status === 303 && String(sessionOff.headers.get('location') || '').includes('saved=chat-access'), 'admin form disable failed');
  const sessionOffRow = findAccount((await request('/chat/admin/accounts?q=' + encodeURIComponent(ACCOUNT_ID), { cookie })).data, ACCOUNT_ID);
  assert(sessionOffRow && sessionOffRow.enabled === false, 'admin form disable did not persist');
  results.push('admin form toggle close');

  const sessionOn = await request('/admin/chat/access', {
    method: 'POST',
    cookie,
    form: { accountId: ACCOUNT_ID, displayName: DISPLAY_NAME, enabled: '1' },
  });
  assert(sessionOn.status === 303, 'admin form enable failed');
  const sessionOnRow = findAccount((await request('/chat/admin/accounts?enabled=1&q=' + encodeURIComponent(ACCOUNT_ID), { cookie })).data, ACCOUNT_ID);
  assert(sessionOnRow && sessionOnRow.enabled === true, 'admin form enable did not persist');
  results.push('admin form toggle open');

  const health = await request('/health');
  assert(health.status === 200, 'health check failed after admin chat changes');
  results.push('existing health endpoint intact');

  console.log('chat admin verify passed:');
  results.forEach((item) => console.log(' - ' + item));
}

main().catch((error) => {
  console.error(error && error.stack || error);
  process.exitCode = 1;
});
