// Run the actual shipped script against an inert DOM, with no network or timers.
// This catches initialization-order failures that isolated function tests miss.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const { parseHTML } = require(process.env.PLM_DOM_MODULE || '../tmp/sku-render-check/node_modules/linkedom');
const root = path.resolve(__dirname, '..');

function checkStartup(file, login, cached) {
  const { document } = parseHTML('<html><head></head><body></body></html>');
  const location = new URL(login ? 'https://auth.westmonth.com/auth/login' : 'https://plm.westmonth.com/');
  const storage = { getItem: () => null, setItem() {}, removeItem() {} };
  const window = {
    document, location, localStorage: storage, innerWidth: 1440, innerHeight: 900,
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    requestAnimationFrame: () => 1, cancelAnimationFrame() {}, addEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  window.top = window; window.self = window;
  const context = vm.createContext({
    window, document, location, localStorage: storage, navigator: { onLine: true, userAgent: 'test' },
    console, URL, URLSearchParams, TextEncoder, TextDecoder, Blob, Uint8Array, atob, btoa,
    setTimeout: window.setTimeout, clearTimeout: window.clearTimeout,
    setInterval: window.setInterval, clearInterval: window.clearInterval,
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1', getPropertyValue: () => '' }),
    GM_getValue: (key, fallback) => cached && key === 'plm-floating-helper:tutorial-seen' ? true
      : cached && key === 'plm-floating-helper:index' ? [{ sku: 'SKU00065456', name: 'Test product' }]
      : fallback,
    GM_setValue() {}, GM_listValues: () => [],
    fetch: async () => ({ ok: false, status: 503, headers: { get: () => null }, json: async () => ({}) }),
    fflate: { gunzipSync: zlib.gunzipSync, strFromU8: (value) => Buffer.from(value).toString('utf8') },
    MutationObserver: class { observe() {} disconnect() {} },
  });
  const source = fs.readFileSync(path.join(root, 'outputs', file), 'utf8');
  vm.runInContext(source, context, { timeout: 10000, filename: file });
  assert(document.getElementById('plm-floating-helper'), file + ': panel is created');
  assert(document.getElementById('plm-floating-helper-launcher'), file + ': launcher is created');
  assert(document.querySelector('#plm-floating-helper .pfh-main').textContent.trim(), file + ': main panel is rendered');
  if (login) assert(document.querySelector('#plm-floating-helper .pfh-full').textContent.includes('缓存模式'), file + ': login cache mode is active');
}

for (const file of ['plm-material-summary.user.js', 'plm-material-summary.min.user.js',
  'plm-material-summary.workspace-preview.user.js', 'plm-material-summary.workspace-preview.min.user.js']) {
  checkStartup(file, false);
  checkStartup(file, false, true);
  checkStartup(file, true);
}
console.log('Userscript startup checks passed for full and minified builds, including login cache mode.');
