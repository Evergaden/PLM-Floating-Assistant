const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../outputs/plm-material-summary.user.js'), 'utf8');
function extractFunction(name) {
  const match = new RegExp('\\bfunction\\s+' + name + '\\s*\\(').exec(source);
  assert(match, 'Missing function ' + name);
  for (let end = source.indexOf('}', match.index); end >= 0; end = source.indexOf('}', end + 1)) {
    const candidate = source.slice(match.index, end + 1);
    try { new vm.Script('(' + candidate + ')'); return candidate; } catch (_) {}
  }
  throw new Error('Cannot extract ' + name);
}

const historyKey = 'plm-floating-helper:sku-search-history:v1';
const saved = new Map();
const context = vm.createContext({
  SKU_SEARCH_HISTORY_KEY: historyKey,
  SKU_SEARCH_HISTORY_LIMIT: 8,
  skuSearchHistoryCache: null,
  GM_getValue: (key, fallback) => saved.has(key) ? saved.get(key) : fallback,
  GM_setValue: (key, value) => saved.set(key, value),
  normalizeSearchInput: (value) => String(value || '').replace(/[\r\n,，;；、|/\\]+/g, ' ').replace(/\s+/g, ' ').trimStart(),
  escapeHtml: (value) => String(value || '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]),
});
for (const name of [
  'normalizeSkuSearchHistory', 'getSkuSearchHistory', 'writeSkuSearchHistory', 'rememberSkuSearchQuery',
  'removeSkuSearchHistory', 'clearSkuSearchHistory', 'renderSkuSearchHistoryDropdown', 'hideSkuSearchHistoryDropdown',
]) vm.runInContext(extractFunction(name), context);

context.rememberSkuSearchQuery('SKU0001, SKU0002');
context.rememberSkuSearchQuery('护手霜');
context.rememberSkuSearchQuery('sku0001 SKU0002');
assert.deepEqual(Array.from(context.getSkuSearchHistory()), ['sku0001 SKU0002', '护手霜'], 'Repeated queries move to the front instead of making duplicates');
assert.deepEqual(Array.from(saved.get(historyKey)), ['sku0001 SKU0002', '护手霜'], 'History persists through the userscript manager');

context.writeSkuSearchHistory(Array.from({ length: 12 }, (_, index) => 'SKU' + index));
assert.equal(context.getSkuSearchHistory().length, 8, 'History is capped at eight recent queries');
assert.equal(context.getSkuSearchHistory()[0], 'SKU0');
context.removeSkuSearchHistory('sku3');
assert(!Array.from(context.getSkuSearchHistory()).includes('SKU3'), 'One history entry can be removed');

const input = { value: 'SKU4', attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } };
const menu = { hidden: true, innerHTML: '' };
const panel = { querySelector: (selector) => selector === '.pfh-search-input' ? input : selector === '.pfh-search-history' ? menu : null };
context.renderSkuSearchHistoryDropdown(panel);
assert.equal(menu.hidden, false);
assert.match(menu.innerHTML, /SKU4/);
assert.doesNotMatch(menu.innerHTML, /data-search-query="SKU3"/, 'Typing filters the visible history');
assert.match(menu.innerHTML, /search-history-clear/);
assert.match(menu.innerHTML, /search-history-remove/);
input.value = '';
context.writeSkuSearchHistory(['<img src=x onerror=1>']);
context.renderSkuSearchHistoryDropdown(panel);
assert.match(menu.innerHTML, /&lt;img/);
assert.doesNotMatch(menu.innerHTML, /<img src=x/);
context.hideSkuSearchHistoryDropdown(panel);
assert.equal(menu.hidden, true);
assert.equal(input.attributes['aria-expanded'], 'false');
context.clearSkuSearchHistory();
assert.equal(context.getSkuSearchHistory().length, 0, 'All history can be cleared');

console.log('Search history: persistent, deduplicated, capped, filterable and safely escaped.');
