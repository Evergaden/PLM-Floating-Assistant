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
  document.defaultView.Element.prototype.getClientRects = () => [{ width: 1, height: 1 }];
  const location = new URL(login ? 'https://auth.westmonth.com/auth/login' : 'https://plm.westmonth.com/');
  const storage = { getItem: () => null, setItem() {}, removeItem() {} };
  const timeouts = [];
  const window = {
    document, location, localStorage: storage, innerWidth: 1440, innerHeight: 900,
    setTimeout: (callback, delay) => { timeouts.push({ callback, delay }); return timeouts.length; }, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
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
    GM_getValue: (key, fallback) => key === 'plm-floating-helper:privacy-consent:v1' ? { version: '2026-12-04.1', acceptedAt: '2026-12-22T00:00:00.000Z' }
      : cached && key === 'plm-floating-helper:tutorial-seen' ? true
      : cached && key === 'plm-floating-helper:index' ? [{ sku: 'SKU00065456', name: 'Test product' }]
      : fallback,
    GM_setValue() {}, GM_listValues: () => [],
    fetch: async () => ({ ok: false, status: 503, headers: { get: () => null }, json: async () => ({}) }),
    fflate: { gunzipSync: zlib.gunzipSync, strFromU8: (value) => Buffer.from(value).toString('utf8') },
    MutationObserver: class { observe() {} disconnect() {} },
  });
  let source = fs.readFileSync(path.join(root, 'outputs', file), 'utf8');
  const canExpose = file === 'plm-material-summary.user.js';
  if (canExpose) source = source.replace('  startUserscript();', '  startUserscript(); globalThis.__uiTest = { updateUiFallbackState, applyCloudUiStyles };');
  vm.runInContext(source, context, { timeout: 10000, filename: file });
  assert(document.getElementById('plm-floating-helper'), file + ': panel is created');
  assert(document.getElementById('plm-floating-helper-launcher'), file + ': launcher is created');
  assert(document.querySelector('#plm-floating-helper .pfh-main').textContent.trim(), file + ': main panel is rendered');
  if (login) {
    assert(document.querySelector('#plm-floating-helper .pfh-full').textContent.includes('缓存模式'), file + ': login cache mode is active');
    assert(timeouts.some((timer) => timer.delay === 50), file + ': login schedules cloud resource loading');
  }
  if (canExpose && !cached) {
    const skeleton = document.querySelector('#plm-floating-helper .pfh-ui-skeleton');
    assert(skeleton && !skeleton.hidden, 'first run displays a dedicated skeleton');
    assert(skeleton.querySelector('.pfh-sk-header') && skeleton.querySelector('.pfh-sk-analytics') && skeleton.querySelector('.pfh-sk-features'), 'skeleton matches the homepage sections');
    assert(document.querySelector('#plm-floating-helper .pfh-first-run-backdrop'), 'onboarding remains mounted under the loading state');
    const css = document.getElementById('pfh-ui-styles').textContent;
    assert.match(css, /html\.pfh-ui-fallback\s+#plm-floating-helper\s*>\s*:not\(\.pfh-ui-skeleton\)\s*\{\s*visibility:hidden!important;opacity:0!important;pointer-events:none!important/);
    assert.doesNotMatch(css, /pfh-ui-(?:waiting|error|offline)[^{]*\{[^}]*visibility:visible/);
    for (const [state, expected] of [['waiting', '网络较慢'], ['error', '正在重试'], ['offline', '网络不可用'], ['loading', '正在加载']]) {
      context.__uiTest.updateUiFallbackState(state);
      assert(!skeleton.hidden && skeleton.querySelector('.pfh-sk-status').textContent.includes(expected), state + ': safe skeleton and status stay visible');
    }
    assert(context.__uiTest.applyCloudUiStyles('#plm-floating-helper {' + ' '.repeat(10001) + '}'));
    assert(skeleton.hidden && skeleton.style.display === 'none', 'loaded stylesheet reveals the original interface');
    assert(document.querySelector('#plm-floating-helper .pfh-first-run-backdrop'), 'onboarding survives the stylesheet transition');
  }
}

for (const file of ['plm-material-summary.user.js', 'plm-material-summary.min.user.js',
  'plm-material-summary.workspace-preview.user.js', 'plm-material-summary.workspace-preview.min.user.js']) {
  checkStartup(file, false);
  checkStartup(file, false, true);
  checkStartup(file, true);
}
console.log('Userscript startup checks passed for full and minified builds, including login cache mode.');
