const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = path.resolve(__dirname, '../src');
const detail = fs.readFileSync(path.join(src, 'core-ledger-detail.module.js'), 'utf8');
const ledger = fs.readFileSync(path.join(src, 'core-ledger-data.module.js'), 'utf8');
const moduleCode = ledger.slice(0, ledger.indexOf('  function getMonthKeyFromDateKey(')) +
  detail.slice(detail.indexOf('  const HOME_FINAL_AUDIT_DAYS'), detail.indexOf('  function normalizePixelRoomTime('));
const stored = new Map();
const localStorage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) };
let requests = 0;

function loadPage(today, offline = false) {
  const nodes = new Map();
  const card = { dataset: {}, querySelector(selector) {
    if (!nodes.has(selector)) nodes.set(selector, {});
    return nodes.get(selector);
  } };
  const context = vm.createContext({ localStorage, today, PANEL_ID: 'panel',
    escapeHtml: (value) => String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    state: { expanded: true, view: 'home' }, navigator: { onLine: !offline },
    document: { hidden: false, getElementById: () => ({ querySelector: () => card }) },
    hasCurrentPrivacyConsent: () => true, location: { hostname: 'plm.westmonth.com' },
    findCurrentPlmUserName: () => '', parseHomePlmTaskCount: Number,
    fetchPlmJson: async () => {
      requests++;
      return { success: true, data: { total: 1, list: [
        { id: 57, task_second_audit_at: '2026-12-02 17:00:00', info_audit_at: '2026-12-02 17:01:00' },
      ] } };
    },
  });
  vm.runInContext(moduleCode + '\nhomeFinalAuditDateKey = () => today;', context);
  return {
    sync: () => context.syncHomeFinalAudit(card),
    key: () => context.homeFinalAuditCacheKey(),
    counts: () => Array.from(card.querySelector('[data-final-audit-days]').innerHTML.matchAll(/title="[^"]*?(?:通过 (\d+) 个项目|等待同步)/g), (match) => match[1] || '—'),
    context,
  };
}

(async () => {
  localStorage.setItem('plmUserData', JSON.stringify({ user: { user_id: 123 } }));
  const first = loadPage('2026-12-02');
  await first.sync();
  assert.equal(first.counts().at(-1), '1');
  const saved = localStorage.getItem(first.key());
  assert(saved && !saved.includes('task_second_audit_at'));
  const reload = loadPage('2026-12-02');
  await reload.sync();
  assert.deepEqual(reload.counts(), first.counts());
  assert.equal(requests, 1, 'A fresh, complete cached result survives a reload');
  const nextDay = loadPage('2026-12-03', true);
  await nextDay.sync();
  assert.equal(nextDay.counts().length, 30);
  assert.deepEqual(nextDay.counts().slice(-2), ['1', '—']);
  nextDay.context.navigator.onLine = true;
  nextDay.context.fetchPlmJson = async () => { throw new Error('offline'); };
  await nextDay.sync();
  assert.equal(localStorage.getItem(nextDay.key()), saved, 'A failed refresh preserves the last complete snapshot');
  assert.deepEqual(nextDay.counts().slice(-2), ['1', '—']);
  localStorage.setItem('plmUserData', JSON.stringify({ user: { user_id: 456 } }));
  nextDay.context.navigator.onLine = false;
  await nextDay.sync();
  assert(nextDay.counts().length === 30 && nextDay.counts().every(value => value === '—'), 'Account changes clear the previous display');
  console.log('PASS: final approval cache reload, midnight, failed refresh and account isolation');
})().catch(error => { console.error(error); process.exitCode = 1; });
