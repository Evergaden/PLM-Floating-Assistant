const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../outputs/plm-material-summary.user.js'), 'utf8');
const code = source.slice(source.indexOf('  function runSearch('), source.indexOf('  function clearSearch('));
function search(query, matches, filtered = false, unfiltered = []) {
  const input = { value: query };
  const notices = [];
  const context = {
    state: { selectedSku: 'OLD', data: { sku: 'OLD' }, view: 'detail' },
    normalizeDetailViewTab: (value) => value,
    getCurrentDetailViewTab: () => 'detail',
    ensurePanel: () => ({ querySelector: () => input }),
    normalizeSearchInput: (value) => value.trim(),
    parseSearchTokens: (value) => value.trim() ? value.trim().split(/\s+/) : [],
    hasSkuFilters: () => filtered,
    getFilteredSearchMatches: () => matches,
    getSearchMatches: () => unfiltered,
    loadData: (sku) => ({ sku }), normalizeData: (data) => data,
    updateSearchClear() {}, resetExcelState() {}, expandPanel() {}, renderShell() {},
    showToast: (text, options) => notices.push({ text, options }),
  };
  vm.createContext(context); vm.runInContext(code, context); context.runSearch('detail');
  return { notices, state: context.state };
}
const blank = search('', []);
assert.match(blank.notices[0].text, /请输入/);
const missing = search('SKU999', []);
assert.match(missing.notices[0].text, /本地资料中未找到“SKU999”/);
assert.equal(missing.state.selectedSku, 'OLD');
assert.equal(missing.state.data.sku, 'OLD');
assert.equal(missing.notices[0].options.diagnostic, false);
assert.match(search('SKU999', [], true, [{ sku: 'SKU999' }]).notices[0].text, /筛选条件/);
const found = search('SKU001', [{ sku: 'SKU001' }]);
assert.equal(found.notices.length, 0);
assert.equal(found.state.selectedSku, 'SKU001');
console.log('Empty queries, missing products, filter exclusions and successful searches passed');

const index = [
  { sku: 'SKU001', name: '精华 A', brand: 'Brand', packageCode: 'PK001' },
  { sku: 'SKU002', name: '精华 B' },
  { sku: 'SKU003', name: '胶囊' },
  { sku: 'SKU004', name: 'Legacy Lotion 50 ml' },
];
const records = {
  SKU001: { netContent: '30mL', packageSizeText: '3.0x4x12cm', printSizeText: '9x2cm；4.2x5cm', productNums: [2.9, 3.9, 11.9] },
  SKU002: { netContent: '130mL', packageSizeText: '13x4x12cm', cartonSpec: '30*40*50cm' },
  SKU003: { netContent: '60SOFTGELS', productLength: '12cm/4.72inch', productWidth: '5cm/1.97inch', productHeight: '5cm/1.97inch' },
};
const searchContext = vm.createContext({ getSortedIndex: () => index, loadData: (sku) => records[sku] });
const tokenizer = source.slice(source.indexOf('  function parseSearchTokens('), source.indexOf('  function extractManualSkuCodes('));
const matcher = source.slice(source.indexOf('  const SKU_SEARCH_NET_AMOUNT'), source.indexOf('  function exportCache('));
vm.runInContext(tokenizer + matcher, searchContext);
const find = (query) => Array.from(searchContext.getSearchMatches(searchContext.normalizeSearchInput(query)), (item) => item.sku);
assert.deepEqual(find('30 mL'), ['SKU001']);
assert.deepEqual(find('精华 净含量：0.03 L'), ['SKU001']);
assert.deepEqual(find('胶囊 30毫升'), []);
assert.deepEqual(find('净含量 60粒'), ['SKU003']);
assert.deepEqual(find('50ml'), ['SKU004']);
assert.deepEqual(find('净含量50ml'), []);
assert.deepEqual(find('纸盒尺寸 30 × 40 × 120 mm'), ['SKU001']);
assert.deepEqual(find('3.0x4x12'), ['SKU001']);
assert.deepEqual(find('标签尺寸 4.2 * 5 厘米'), ['SKU001']);
assert.deepEqual(find('产品尺寸 2.9 x 3.9 x 11.9 cm'), ['SKU001']);
assert.deepEqual(find('产品尺寸 12cm x 5 x 5cm'), ['SKU003']);
assert.deepEqual(find('外箱尺寸30×40×50'), ['SKU002']);
assert.deepEqual(find('标签尺寸30mm'), []);
assert.deepEqual(find('SKU001，SKU003'), ['SKU001', 'SKU003']);
assert.deepEqual(find('brand PK001'), ['SKU001']);
console.log('SKU specification searches passed for cached fields, legacy axes, units and exact values');
