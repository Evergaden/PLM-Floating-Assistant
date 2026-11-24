const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/core-ledger-workbench.module.js'), 'utf8');
const start = source.indexOf('  function renderStatusHtml(');
const end = source.indexOf('\n  function ', start + 1);
assert(start >= 0 && end > start);
const state = { scanRunning: true, openingProjectDetail: false };
const context = vm.createContext({
  state,
  L: { openingDetail: 'Opening', scanning: 'Scanning', checkingMaterial: 'Checking' },
  getCurrentLoadingTip: () => 'Loading tip',
  escapeHtml: (value) => String(value),
});
vm.runInContext(source.slice(start, end), context);

assert.equal(context.renderStatusHtml('Scanning', { name: 'Cached product' }), '', 'cached detail keeps the progress tip out of the content header');
assert.match(context.renderStatusHtml('Scanning', { sku: 'SKU1' }), /pfh-loading-tip/, 'an empty detail still shows foreground progress');
state.openingProjectDetail = true;
assert.match(context.renderStatusHtml('Opening', { name: 'Cached product' }), /Loading tip/, 'opening a new drawer keeps its explicit feedback');
console.log('PASS: cached detail uses background status while empty/opening detail keeps the loading hint');
