const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const worker = vm.createContext({ Request, Response, URL, console, crypto: require('node:crypto').webcrypto, btoa, atob, TextEncoder, TextDecoder });
vm.runInContext(read('cloudflare/plm-cloud-backup/src/index.js').replace(/^import .+;\r?$/gm, '').replace(/^export \{.+\};\r?$/gm, '').replace('export default {', 'const workerExport = {'), worker);
const now = Date.now();
const cbtPlan = worker.effectiveAccessPlan({ plan_tier: 'cbt', parameter_image_enabled: 1 }, now);
assert.equal(cbtPlan.permissions.parameterImage, true, 'CBT keeps manual parameter images');
assert.equal(cbtPlan.permissions.parameterImageEffect, false, 'CBT cannot automate from SKU effect images');
const activeProPlan = worker.effectiveAccessPlan({ plan_tier: 'pro', pro_expires_at: new Date(now + 86400000).toISOString(), pro_fallback_tier: 'cbt' }, now);
assert.equal(activeProPlan.permissions.parameterImageEffect, true, 'Active Pro unlocks automatic effect-image generation');
const expiredProPlan = worker.effectiveAccessPlan({ plan_tier: 'pro', pro_expires_at: new Date(now - 1000).toISOString(), pro_fallback_tier: 'cbt', parameter_image_enabled: 1 }, now);
assert.equal(expiredProPlan.effectiveTier, 'cbt', 'Expired Pro falls back to the saved CBT tier');
assert.equal(expiredProPlan.permissions.parameterImage, true, 'Expired Pro keeps the CBT manual-image permission');
assert.equal(expiredProPlan.permissions.parameterImageEffect, false, 'Expired Pro immediately loses automatic effect-image generation');
let row = null;
let selectedName = '';
let selectedNames = [];
const env = { API_KEY: 'test', DB: { prepare(sql) {
  return { bind(...names) { selectedName = names[0]; selectedNames = names; return this; }, async first() { return row; }, async all() { return { results: row ? [row] : [] }; }, async run() { return {}; } };
} } };
function request(signed = true) {
  const req = new Request('https://test/ai-image/product-development-copywriting', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': 'test' }, body: JSON.stringify({ name: 'Authorized Other User', userName: 'Authorized Other User' }) });
  if (signed) { worker.req = req; vm.runInContext("requestAuthContexts.set(req, { claims: { userName: 'Alice' } })", worker); }
  return req;
}
const state = {};
let currentUser = 'Alice';
let dialogs = 0;
let opened = '';
let grants = {};
let responseNames = null;
let authRefreshRequested = false;
const frontend = vm.createContext({
  state, document: { activeElement: null }, findCurrentPlmUserName: () => currentUser,
  showToast() {},
  openProductDevelopmentTaskWorkspace: (view) => { opened = view; },
  window: { setTimeout: () => 1, clearTimeout: () => {} },
  readCloudAuthToken: () => ({ user: { name: 'Alice' } }),
  cloudRequest: async (path, options) => {
    assert.equal(path, '/features/development');
    authRefreshRequested = options.forceAuth;
    return { developmentAccess: grants, accessNames: responseNames || [currentUser] };
  },
  renderShell: () => {},
});
vm.runInContext(read('src/product-development/pd-access.module.js'), frontend);
frontend.showProductDevelopmentPermissionDialog = () => { dialogs++; };
frontend.showProUpgradePreviewForLockedFeature = () => { dialogs++; };
vm.runInContext(read('src/product-development/pd-dispatcher.module.js'), frontend);
(async () => {
  for (const feature of ['review', 'copywriting', 'ingredient']) {
    assert.equal(await worker.requireDevelopmentFeature(request(), env, 'development-' + feature).then((r) => r.status), 403, 'Missing row denies access');
  }
  row = { plan_tier: 'pro', pro_expires_at: new Date(Date.now() + 86400000).toISOString(), pro_fallback_tier: 'free' };
  const ownEffectRequest = new Request('https://test/features/parameter-image-effect?name=Alice', { headers: { 'x-api-key': 'test' } });
  worker.req = ownEffectRequest;
  vm.runInContext("requestAuthContexts.set(req, { claims: { userName: 'Alice' } })", worker);
  assert.equal((await worker.handleParameterImageEffectAccess(ownEffectRequest, env)).status, 200, 'A signed user can read their own Pro permission');
  const spoofedEffectRequest = new Request('https://test/features/parameter-image-effect?name=Other%20User', { headers: { 'x-api-key': 'test' } });
  worker.req = spoofedEffectRequest;
  vm.runInContext("requestAuthContexts.set(req, { claims: { userName: 'Alice' } })", worker);
  assert.equal((await worker.handleParameterImageEffectAccess(spoofedEffectRequest, env)).status, 403, 'A signed user cannot borrow another name\'s Pro permission');
  row = { development_review_enabled: 1, development_copywriting_enabled: 0, development_ingredient_enabled: 0 };
  assert.equal(await worker.requireDevelopmentFeature(request(), env, 'development-review'), null);
  assert.equal(selectedName, 'Alice', 'Use signed identity, never product name or body userName');
  const identity = worker.extractPlmUser({ data: { userInfo: { userId: 'ID1', name: 'account', realName: 'Alice', nickname: 'Alice Nick' }, manager: { userId: 'ID2', realName: 'Other User' } } });
  assert(identity.accessNames.includes('Alice'));
  assert(!identity.accessNames.includes('Other User'), 'Aliases must belong to the authenticated user record');
  const tokenEnv = { WORKER_TOKEN_SECRET: 'test-only-development-access-signing-secret' };
  const token = await worker.createWorkerAccessToken(identity, tokenEnv);
  const claims = await worker.verifyWorkerAccessToken(token, tokenEnv);
  assert(claims.accessNames.includes('Alice'), 'Real-name aliases survive signed token creation and verification');
  const aliasRequest = request();
  worker.req = aliasRequest;
  vm.runInContext("requestAuthContexts.set(req, { claims: { userName: 'account', accessNames: ['Alice'] } })", worker);
  assert.equal(await worker.requireDevelopmentFeature(aliasRequest, env, 'development-review'), null);
  assert.deepEqual(selectedNames, ['account', 'Alice'], 'Signed account and real-name aliases both match admin grants');
  const permissionRequest = new Request('https://test/features/development');
  worker.req = permissionRequest;
  vm.runInContext("requestAuthContexts.set(req, { claims: { userName: 'account', accessNames: ['Alice'] } })", worker);
  const permissionResponse = await worker.handleRequest(permissionRequest, env);
  assert.equal(permissionResponse.status, 200);
  const permissionBody = await permissionResponse.json();
  assert.equal(permissionBody.developmentAccess['development-review'], true);
  assert.deepEqual(permissionBody.accessNames, ['account', 'Alice']);
  assert.equal((await worker.requireDevelopmentFeature(request(false), env, 'development-review')).status, 403, 'API key alone cannot impersonate a permitted user');
  for (const handler of ['Review', 'OneShot', 'Copywriting']) {
    row = null;
    const response = await worker['handleProductDevelopment' + handler](request(), env);
    assert.equal(response.status, 403, 'Denied before model calls or payload processing');
  }
  state.view = 'home';
  assert.equal(frontend.productDevelopmentHasAccess('development-review'), false);
  frontend.productDevelopmentHandleAction('product-development-review-open');
  await new Promise(setImmediate);
  assert.equal(dialogs, 1);
  assert.equal(authRefreshRequested, true, 'Old cached auth must refresh before reading the new identity aliases');
  assert.equal(opened, '');
  state.productDevelopmentAccess = { name: 'Alice', 'development-review': true };
  frontend.productDevelopmentHandleAction('product-development-review-open');
  assert.equal(opened, 'review', 'Home entry opens product workspace without a current SKU');
  frontend.productDevelopmentHandleAction('product-development-task-tab', { getAttribute: () => 'copywriting' });
  await new Promise(setImmediate);
  assert.equal(dialogs, 2, 'Task tabs use the same permission prompt');
  grants = { 'development-review': true };
  opened = '';
  frontend.productDevelopmentHandleAction('product-development-review-open');
  await new Promise(setImmediate);
  assert.equal(opened, 'review', 'A newly granted feature opens on click after checking the server again');
  assert.equal(dialogs, 2, 'Fresh grants never show the denial prompt');
  assert.equal(frontend.productDevelopmentFeatureForAction('product-development-copywriting-ingredient-run'), 'development-ingredient');
  assert.equal(frontend.productDevelopmentFeatureForAction('product-development-copywriting-ingredient-confirm'), 'development-copywriting');
  assert.equal(frontend.productDevelopmentHandleAction('product-development-history-view'), false, 'Removed history entry cannot reopen an independent page');
  assert.equal(frontend.productDevelopmentHandleAction('product-development-history-open'), false, 'Removed history action does not load cached records');
  frontend.homeViewHtml = (status) => 'home:' + status;
  state.productDevelopmentView = 'history';
  assert.equal(frontend.productDevelopmentViewHtml('ready'), 'home:ready', 'Stale history view falls back to the home page');
  currentUser = 'Bob';
  assert.equal(frontend.productDevelopmentHasAccess('development-review'), false, 'Account changes never inherit another user grant');
  responseNames = ['Alice'];
  await frontend.refreshProductDevelopmentAccess({ force: true });
  assert.equal(frontend.productDevelopmentHasAccess('development-review'), false, 'A grant returned for another signed identity cannot unlock this page');
  currentUser = 'Alice';
  state.productDevelopmentAccess = { name: 'Alice', 'development-review': true };
  state.developerInsightsUnlocked = true;
  state.developerToolsOpen = true;
  state.productDevelopmentPermissionPreview = true;
  state.sizeImageAccessName = 'Alice';
  state.parameterImageAccessName = 'Alice';
  state.magicUploadAccessName = 'Alice';
  state.luluThemeAccessName = 'Alice';
  state.sizeImageAccessEnabled = true;
  state.parameterImageAccessEnabled = true;
  state.magicUploadAccessEnabled = true;
  state.luluThemeAccessEnabled = true;
  assert.equal(frontend.productDevelopmentHasAccess('development-review'), false, 'Local no-permission preview overrides a real grant');
  for (const feature of ['size-image', 'parameter-image', 'magic-upload', 'lulu-theme']) {
    assert.equal(frontend.isFeatureAccessGranted(feature), false, 'Local no-permission preview denies ' + feature);
  }
  state.developerToolsOpen = false;
  assert.equal(frontend.productDevelopmentHasAccess('development-review'), false, 'No-permission preview persists after leaving developer tools');
  assert.equal(frontend.isFeatureAccessGranted('size-image'), false, 'Image permission preview also persists after leaving developer tools');
  state.productDevelopmentPermissionPreview = false;
  assert.equal(frontend.productDevelopmentHasAccess('development-review'), true, 'Exiting preview restores the real grant');
  for (const feature of ['size-image', 'parameter-image', 'magic-upload', 'lulu-theme']) {
    assert.equal(frontend.isFeatureAccessGranted(feature), true, 'Exiting preview restores ' + feature);
  }
  state.parameterImageEffectAccessName = 'Alice';
  state.parameterImageEffectAccessEnabled = true;
  state.userPlanStatus = { name: 'Alice', assignedTier: 'pro', tier: 'cbt', fallbackTier: 'cbt', expired: true, expiresAt: new Date(Date.now() - 1000).toISOString() };
  assert.equal(frontend.isFeatureAccessGranted('parameter-image-effect'), false, 'Expired Pro cannot use cached effect-image permission');
  assert.equal(frontend.isFeatureAccessGranted('parameter-image'), true, 'Expired Pro retains the CBT manual-image role');
  state.userPlanStatus = { name: 'Alice', assignedTier: 'pro', tier: 'free', fallbackTier: 'free', expired: true, expiresAt: new Date(Date.now() - 1000).toISOString() };
  assert.equal(frontend.isFeatureAccessGranted('parameter-image'), false, 'Expired Pro falls back to Free when configured');
  state.userPlanStatus = null;
  currentUser = 'Bob';
  assert.equal(frontend.isFeatureAccessGranted('size-image'), false, 'A PLM account switch never inherits the previous user permission flag');
  frontend.PRODUCT_DEVELOPMENT_TASK_TABS = [{ id: 'detail', label: '详情' }, { id: 'review', label: '侵权图' }];
  frontend.normalizeProductDevelopmentTaskTab = (view) => view || 'detail';
  frontend.escapeHtml = (text) => text;
  const tabsSource = read('src/product-development/pd-task-sync.module.js');
  vm.runInContext(tabsSource.slice(0, tabsSource.indexOf('  function setupProductDevelopmentTaskTabs')), frontend);
  const tabs = frontend.productDevelopmentTaskTabsHtml('detail');
  assert(tabs.includes('is-access-locked'));
  assert(!tabs.includes('<svg') && !tabs.includes('未解锁'), 'Restricted tabs are gray with no visible lock badge');
  assert(!/<button[^>]*\\sdisabled[\\s=>]/.test(tabs), 'Gray tabs remain clickable for permission recheck and Paimon prompt');
  const panelViews = read('src/core-panel-views.module.js');
  const detailTabsHtmlSource = panelViews.slice(panelViews.indexOf('  function detailViewTabsHtml('), panelViews.indexOf('  function setupDetailViewTabs('));
  assert(detailTabsHtmlSource.includes("permissionLocked ? ' aria-disabled=\"true\"'"));
  assert(!detailTabsHtmlSource.includes("disabled aria-disabled=\"true\""), 'Restricted size and parameter tabs remain clickable for Paimon prompt');
  const homeEntries = read('src/core-ledger-detail.module.js');
  const homeEntryHtmlSource = homeEntries.slice(homeEntries.indexOf('  function homeFeatureEntryHtml('), homeEntries.indexOf('  function normalizeProductDevelopmentFeatureGroups('));
  assert(homeEntryHtmlSource.includes("(disabled || locked) && !editing ? ' aria-disabled=\"true\"'"));
  assert(!homeEntryHtmlSource.includes("disabled aria-disabled=\"true\""), 'Restricted homepage cards remain clickable for Paimon prompt');
  assert(read('src/core-events.module.js').includes("if (isNoPermissionPreviewActive() && !isFeatureAccessGranted('size-image'))"));
  assert(read('src/magic-upload-actions.module.js').includes("if (isNoPermissionPreviewActive() || !state.magicUploadAccessLoading) showProUpgradePreviewForLockedFeature(actionTarget);"));
  const home = read('src/core-ledger-detail.module.js');
  const page = home.slice(home.indexOf('  function productDevelopmentHomeFeaturePageHtml()'), home.indexOf('  function playProductDevelopmentHomeFeatureRailAnimation'));
  assert(!page.includes('当前 SKU'));
  const art = read('src/product-development/pd-permission-art.module.js').match(/const PRODUCT_DEVELOPMENT_PERMISSION_ART = ([^;]+);/)[1];
  assert.match(art, /permission-paimon-v1\.webp/, 'Permission preview art loads from the versioned static asset bundle');
  const adminMarkup = worker.renderUserPlanAdminSection([{ user_name: 'Alice', script_version: '3.1.20', sku_count: 42 }], '');
  assert(adminMarkup.includes('data-user-search'), 'Admin plan list exposes live user search');
  assert(adminMarkup.includes('data-user-filter="expiring"'), 'Admin plan list exposes the expiring filter');
  assert(adminMarkup.includes('value="set">重设剩余</option>'), 'Admin plan rows expose reset-remaining mode');
  new vm.Script(adminMarkup.match(/<script>([\s\S]*?)<\/script>/)[1]);
  worker.isAdminSession = async () => true;
  const existingProExpiry = new Date(Date.now() + 365 * 86400000).toISOString();
  let savedPlanValues = null;
  let savedPlanLog = null;
  const planEnv = { DB: { prepare(sql) {
    return { bind(...values) { this.values = values; return this; }, async first() { return { plan_tier: 'pro', pro_expires_at: existingProExpiry, pro_fallback_tier: 'free' }; }, async run() {
      if (sql.startsWith('INSERT INTO feature_access (')) savedPlanValues = this.values;
      if (sql.startsWith('INSERT INTO feature_access_logs')) savedPlanLog = this.values;
      return {};
    } };
  } } };
  async function saveProPlan(mode) {
    const body = new URLSearchParams({ userName: 'Alice', planTier: 'pro', proDurationMode: mode, proDurationDays: '30' });
    const req = new Request('https://test/admin/access/plan', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
    return worker.handleAdminAccessPlanSave(req, planEnv);
  }
  let beforeSave = Date.now();
  await saveProPlan('set');
  let resetExpiry = Date.parse(savedPlanValues[10]);
  assert(Math.abs(resetExpiry - (beforeSave + 30 * 86400000)) < 2000, 'Reset remaining time starts from now');
  assert.equal(savedPlanLog[1], 'plan:pro:set:30d', 'Reset action is logged with its mode');
  beforeSave = Date.now();
  await saveProPlan('extend');
  const extendedExpiry = Date.parse(savedPlanValues[10]);
  assert(Math.abs(extendedExpiry - (Date.parse(existingProExpiry) + 30 * 86400000)) < 2000, 'Extend mode adds days after the existing expiry');
  assert.equal(savedPlanLog[1], 'plan:pro:extend:30d', 'Extend action is logged with its mode');
  console.log('Development access: Free/CBT/Pro expiry calculation, reset/extend duration modes, admin search/filter UI, signed identity, API denial, persistent no-permission preview, clickable gated entrances, workspace routing and Paimon prompt passed.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
