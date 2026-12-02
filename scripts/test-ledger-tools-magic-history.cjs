const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require(process.env.PLM_DOM_MODULE || '../tmp/sku-render-check/node_modules/linkedom');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'outputs/plm-material-summary.user.js'), 'utf8');
const { document } = parseHTML('<html><body><main><section class="pfh-ledger-tools-panel">' +
  '<button class="pfh-ledger-tools-toggle" aria-expanded="true"><span data-ledger-tools-state>收起</span></button>' +
  '<div class="pfh-ledger-tools-body"><input></div></section></main></body></html>');
const state = { ledgerToolsCollapsed: false };
const panel = document.querySelector('main');
const body = panel.querySelector('.pfh-ledger-tools-body');
const toggle = panel.querySelector('button');
const toggleStart = source.indexOf("    if (action === 'ledger-toggle-tools') {");
const toggleEnd = source.indexOf("    if (action === 'ledger-view-design'", toggleStart);
const context = vm.createContext({
  state, ensurePanel: () => panel,
  escapeHtml: (value) => String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]),
  iconHtml: () => '',
});
vm.runInContext('function handleAction(action) {\n' + source.slice(toggleStart, toggleEnd) + '}\n', context);
context.handleAction('ledger-toggle-tools');
assert.equal(body.hasAttribute('hidden'), true);
assert.equal(toggle.getAttribute('aria-expanded'), 'false');
assert.equal(toggle.textContent, '展开');
context.handleAction('ledger-toggle-tools');
assert.equal(body.hasAttribute('hidden'), false);
assert.equal(toggle.getAttribute('aria-expanded'), 'true');
assert.equal(toggle.textContent, '收起');
assert.equal(panel.querySelector('.pfh-ledger-tools-body'), body, 'collapse preserves existing form controls');
assert.match(source, /id="pfh-ledger-tools-body"' \+ \(toolsCollapsed \? ' hidden' : ''\)/);

const from = source.indexOf('  const magicHistoryDateFormat');
const to = source.indexOf('  function magicToyLabelViewHtml(', from);
vm.runInContext(source.slice(from, to), context);
const fullFileName = 'AMZ 珍珠钻石花朵桌面饰品套装 & 包装图包含完整规格 SKU00049398.zip';
const entries = Array.from({ length: 300 }, (_, index) => ({ sku: 'SKU' + index, id: index }));
panel.innerHTML = context.magicHistoryDialogHtml('上传历史', 'magic-upload', entries, (entry) =>
  context.magicHistoryEntryHtml(entry, '成功', fullFileName, '22 / 22 个文件', 1796106728000));
assert.equal(panel.querySelector('[role="dialog"]').getAttribute('aria-labelledby'), 'pfh-magic-history-title');
assert.equal(panel.querySelector('[data-magic-history-layer]').getAttribute('data-action'), 'magic-upload-history-close');
assert.equal(panel.querySelectorAll('.pfh-magic-history-item').length, 300);
assert.equal(panel.querySelector('.pfh-magic-history-source').textContent, fullFileName);
assert.equal(panel.querySelector('.pfh-magic-history-status').textContent, '成功');
assert.match(panel.querySelector('.pfh-magic-history-meta').textContent, /22 \/ 22 个文件/);
assert.match(panel.querySelector('time').getAttribute('datetime'), /T.*Z$/);
assert.doesNotMatch(context.magicHistoryTimeHtml('旧记录'), /Invalid Date/);
assert.match(context.magicHistoryDialogHtml('上传历史', 'magic-upload', [], () => ''), /还没有上传历史/);

const css = fs.readFileSync(path.join(root, 'cloudflare/plm-cloud-backup/ui-src/modules/magic-upload-layout.css'), 'utf8');
assert.match(css, /\.pfh-magic-page \* \{\s*font-weight: 400;/);
assert.doesNotMatch(css, /font-weight:\s*(?:700|bold|var\(--pfh-magic-weight-bold)/);
assert.match(css, /\.pfh-magic-history-modal\{[^}]*inset:0;[^}]*place-items:center;[^}]*background:rgba\(15,20,32,\.18\)/);
assert.match(css, /\.pfh-magic-history-source,[^}]*overflow-wrap:anywhere;/);
console.log('Ledger tools collapse, regular upload type, and full readable history entries passed');
