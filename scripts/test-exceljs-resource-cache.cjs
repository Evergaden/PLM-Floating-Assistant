const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src/core-lazy-externals.module.js'), 'utf8');
const artifact = fs.readFileSync(path.join(root, 'outputs/plm-material-summary.user.js'), 'utf8');
const metadata = artifact.slice(0, artifact.indexOf('// ==/UserScript=='));
assert.match(metadata, /@resource\s+ExcelJS\s+https:\/\/cdn\.jsdelivr\.net\/npm\/exceljs@4\.4\.0\/dist\/exceljs\.min\.js/);
assert.match(metadata, /@grant\s+GM_getResourceText/);

function createHarness(resourceText) {
  const page = {};
  const scripts = [];
  const diagnostics = [];
  const sandbox = vm.createContext({
    window: page,
    unsafeWindow: page,
    document: { head: {}, documentElement: {} },
    GM_getResourceText: resourceText === undefined ? undefined : () => resourceText,
    GM_addElement: (_parent, _tag, attributes) => {
      const listeners = {};
      const script = { addEventListener: (name, callback) => { listeners[name] = callback; } };
      scripts.push({ attributes, listeners, script });
      return script;
    },
    offerNetworkDiagnostics: (message) => diagnostics.push(message),
    console: { warn() {} },
  });
  vm.runInContext(source, sandbox);
  return { page, sandbox, scripts, diagnostics };
}

(async () => {
  const cachedSource = 'window.ExcelJS = { Workbook: function Workbook() {} };' + ';'.repeat(100100);
  const cached = createHarness(cachedSource);
  const localRuntime = await cached.sandbox.ensureExcelJsLoaded();
  assert.equal(typeof localRuntime.Workbook, 'function');
  assert.equal(cached.scripts.length, 0, 'cached userscript resource avoids a runtime CDN request');

  const broken = createHarness('window.ExcelJS = ; /* ExcelJS */' + ';'.repeat(100100));
  const recovered = broken.sandbox.ensureExcelJsLoaded();
  await Promise.resolve();
  assert.equal(broken.scripts.length, 1, 'an invalid cached resource falls back to the CDN');
  broken.page.ExcelJS = { Workbook: function Workbook() {} };
  broken.scripts[0].listeners.load();
  assert.equal(typeof (await recovered).Workbook, 'function');

  const fallback = createHarness(undefined);
  const pending = fallback.sandbox.ensureExcelJsLoaded();
  await Promise.resolve();
  assert.equal(fallback.scripts.length, 1, 'older managers retain the existing CDN fallback');
  assert.equal(fallback.scripts[0].attributes.src, 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
  fallback.page.ExcelJS = { Workbook: function Workbook() {} };
  fallback.scripts[0].listeners.load();
  const remoteRuntime = await pending;
  assert.equal(typeof remoteRuntime.Workbook, 'function');
  console.log('PASS: manager-cached ExcelJS loads locally first; legacy CDN fallback remains available');
})().catch((error) => { console.error(error); process.exitCode = 1; });
