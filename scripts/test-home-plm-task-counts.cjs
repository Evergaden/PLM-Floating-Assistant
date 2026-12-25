const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { gunzipSync } = require('node:zlib');
const { parseHTML } = require(process.env.PLM_DOM_MODULE || '../tmp/sku-render-check/node_modules/linkedom');

const source = fs.readFileSync(path.join(__dirname, '../outputs/plm-material-summary.user.js'), 'utf8');
const countModule = source.slice(source.indexOf('  const HOME_PLM_TASK_COUNT_ENDPOINT'), source.indexOf('  function homeViewHtml('));
assert.match(source, /homePlmTaskCountsHtml\(\) : ''\) \+\s*'<div class="pfh-home-analytics">/);
const { document, MutationObserver } = parseHTML('<html><body><div id="panel"></div><div class="ant-tabs-nav" role="tablist">' +
  ['14010400', '14010800', '14011300'].map((id) => '<button role="tab" id="rc-tabs-1-tab-' + id +
    '"><sup class="ant-badge-count" title="0">0</sup></button>').join('') + '</div></body></html>');
const [, bundledStyles] = source.match(/^  const MIGRATED_UI_MODULES_GZIP = "([^"]+)";$/m);
const loader = vm.createContext({
  document, atob,
  fflate: { strFromU8: (value) => value.toString('utf8'), gunzipSync },
  getEmbeddedGzipText: (value) => gunzipSync(Buffer.from(value, 'base64')).toString('utf8'),
  MIGRATED_UI_MODULES_GZIP: bundledStyles, UI_STYLE_ID: 'test-ui', SCRIPT_VERSION: 'test', cloudUiModuleStyles: new Map(),
});
vm.runInContext(source.slice(source.indexOf('  function extractUiSourceModule('), source.indexOf('  function normalizeThemeId(')), loader);
const oldStyles = '#old { color: black }';
assert.equal(loader.setUiStyleText(oldStyles, 'cached'), true);
const mergedStyles = document.getElementById('test-ui').textContent;
assert.match(mergedStyles, /\.pfh-home-task-counts/);
assert.equal(loader.setUiStyleText(mergedStyles, 'hosted'), true);
assert.equal(document.getElementById('test-ui').textContent, mergedStyles, 'the hosted module is not injected twice');

const location = { hostname: 'plm.westmonth.com', pathname: '/projectManagementChemicalNew' };
const navigator = { onLine: true };
const state = { view: 'home', expanded: true };
const timers = new Map();
let now = Date.parse('2026-12-02T00:00:00Z');
let nextTimer = 0;
let consent = false;
const requests = [];
const context = vm.createContext({
  document, MutationObserver, location, navigator, state, PANEL_ID: 'panel',
  ASSIGNED_DESIGN_TASK_ENDPOINT: '/api/ChemicalNewDesignTask/GetList',
  Date: class extends Date { static now() { return now; } },
  iconHtml: () => '',
  hasCurrentPrivacyConsent: () => consent,
  window: {
    setTimeout: (fn, delay) => { timers.set(++nextTimer, { fn, delay }); return nextTimer; },
    clearTimeout: (id) => timers.delete(id),
  },
  fetchPlmJson: (url, options) => new Promise((resolve, reject) => requests.push({ url, options, resolve, reject })),
});
vm.runInContext(countModule, context);
document.getElementById('panel').innerHTML = context.homePlmTaskCountsHtml();
const cards = Array.from(document.querySelectorAll('[data-home-task-count]'));
assert.equal(document.querySelectorAll('button[data-action="home-plm-task-search"]').length, 3);
const values = () => cards.map((card) => card.textContent);
const status = () => document.querySelector('[data-home-task-sync]').textContent;
const apiCounts = (dev, design, audit) => ({ success: true, data: { dev_task: dev, design_task: design, task_first_audit: audit } });
const runNextPoll = (expectedDelay) => {
  assert.equal(timers.size, 1);
  const [id, { fn, delay }] = Array.from(timers.entries())[0];
  assert.equal(delay, expectedDelay);
  timers.delete(id);
  now += delay;
  return fn();
};

(async () => {
  await context.syncHomePlmTaskCounts();
  assert.equal(requests.length, 0, 'remain silent before user consent');
  assert.deepEqual(values(), ['—', '—', '—']);
  consent = true;
  const initial = context.syncHomePlmTaskCounts();
  await context.syncHomePlmTaskCounts();
  assert.equal(requests.length, 1, 'never start a second request while the first is pending');
  assert.equal(requests[0].url, '/api/ChemicalNew/GetCount?page=1&pageSize=20');
  assert.equal(requests[0].options.cache, 'no-store');
  assert.deepEqual(values(), ['—', '—', '—'], 'initial zero placeholders are not real counts');
  requests[0].reject(new Error('Initial request failed'));
  await initial;
  assert.match(status(), /正在重试/);
  const startupRetry = runNextPoll(5000);
  const previousNav = document.querySelector('.ant-tabs-nav');
  const currentNav = previousNav.cloneNode(true);
  currentNav.querySelector('[id$="-tab-14010400"] .ant-badge-count').setAttribute('title', '14');
  currentNav.querySelector('[id$="-tab-14010800"] .ant-badge-count').setAttribute('title', '6');
  previousNav.replaceWith(currentNav);
  await context.syncHomePlmTaskCounts();
  assert.deepEqual(values(), ['14', '6', '0'], 'already populated badges appear before the pending API response');
  requests[1].resolve(apiCounts(0, 0, 0));
  await startupRetry;
  assert.deepEqual(values(), ['14', '6', '0']);
  assert.match(status(), /同步于 08:00/);

  const polling = runNextPoll(30000);
  const badge = document.querySelector('[id$="-tab-14010400"] .ant-badge-count');
  badge.setAttribute('title', '15');
  await Promise.resolve();
  assert.deepEqual(values(), ['15', '6', '0'], 'a changed badge updates immediately and preserves unrelated API counts');
  requests[2].resolve(apiCounts(14, 6, 0));
  await polling;
  assert.deepEqual(values(), ['15', '6', '0'], 'a request started before the badge update cannot overwrite it');

  const failed = runNextPoll(30000);
  requests[3].resolve(apiCounts(15, 6, null));
  await failed;
  assert.match(status(), /同步中断/);
  assert.deepEqual(values(), ['15', '6', '0'], 'missing data preserves the last valid snapshot');
  const retry = runNextPoll(60000);
  requests[4].resolve(apiCounts(16, '6', 1));
  await retry;
  assert.deepEqual(values(), ['16', '6', '1']);
  assert.match(status(), /同步于/);

  document.hidden = true;
  await context.syncHomePlmTaskCounts();
  assert.equal(timers.size, 0);
  document.hidden = false;
  navigator.onLine = false;
  await context.syncHomePlmTaskCounts();
  assert.match(status(), /离线/);
  assert.equal(timers.size, 0);
  navigator.onLine = true;
  state.expanded = false;
  await context.syncHomePlmTaskCounts();
  assert.equal(timers.size, 0);
  assert.equal(requests.length, 5);

  const resetStartup = () => vm.runInContext('Object.assign(homePlmTaskCounts, { values: null, checkedAt: 0, failed: false, nextAt: 0 });', context);
  resetStartup();
  state.expanded = true;
  await context.syncHomePlmTaskCounts();
  assert.deepEqual(values(), ['15', '6', '0'], 'use existing badges on the initial open');
  assert.equal(requests.length, 5, 'avoid an immediate duplicate request when badges are already loaded');

  location.pathname = '/workbench';
  resetStartup();
  const apiOnly = context.syncHomePlmTaskCounts();
  requests[5].resolve(apiCounts(0, 0, 0));
  await apiOnly;
  assert.deepEqual(values(), ['0', '0', '0'], 'show actual zero values confirmed by PLM');
  console.log('Home PLM task counts passed for live badges, polling, failures, and hidden views');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
