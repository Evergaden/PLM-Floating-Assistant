const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../outputs/plm-material-summary.user.js'), 'utf8');
const code = source.slice(source.indexOf('  function runSearch('), source.indexOf('  function clearSearch('));
function search(query, matches, filtered = false, unfiltered = []) {
  const input = { value: query };
  const notices = [];
  const renderCalls = [];
  const context = {
    state: { selectedSku: 'OLD', data: { sku: 'OLD' }, view: 'detail' },
    normalizeDetailViewTab: (value) => value,
    getCurrentDetailViewTab: () => 'detail',
    ensurePanel: () => ({ querySelector: () => input }),
    rememberSkuSearchQuery() {},
    hideSkuSearchHistoryDropdown() {},
    normalizeSearchInput: (value) => value.trim(),
    parseSearchTokens: (value) => value.trim() ? value.trim().split(/\s+/) : [],
    hasSkuFilters: () => filtered,
    getFilteredSearchMatches: () => matches,
    getSearchMatches: () => unfiltered,
    loadData: (sku) => ({ sku }), normalizeData: (data) => data,
    updateSearchClear() {}, resetExcelState() {}, expandPanel() {},
    renderShell: (status, results) => renderCalls.push(results),
    showToast: (text, options) => notices.push({ text, options }),
  };
  const compare = source.slice(source.indexOf('  function compareSkuIndexOrder('), source.indexOf('  function getSortedIndex('));
  vm.createContext(context); vm.runInContext(code + '\n' + compare, context); context.runSearch('detail');
  return { notices, state: context.state, renderCalls };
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
const unordered = [{ sku: 'SKU001', updatedAtMs: 100 }, { sku: 'SKU002', pinned: true }];
const pinned = search('SKU', unordered);
assert.equal(pinned.state.selectedSku, 'SKU002', 'Search selects the same first SKU without sorting the catalog');
assert.equal(pinned.renderCalls[0], unordered, 'Search passes the filtered results to the sidebar');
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
let recordReads = 0;
let sorts = 0;
const searchContext = vm.createContext({
  state: { index },
  getSortedIndex: (items) => { sorts++; return items; },
  loadData: (sku) => { recordReads++; return records[sku]; },
});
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
assert.equal(recordReads, index.length, 'Legacy records are read only once across repeated searches');
const initialSorts = sorts;
assert.deepEqual(Array.from(searchContext.getSearchMatches('30ml', false), (item) => item.sku), ['SKU001']);
assert.equal(sorts, initialSorts, 'The sidebar can sort its filtered matches without the intermediate sort');
assert.equal(recordReads, index.length);
index[0].searchData = searchContext.buildSkuSearchData({ netContent: '8ml', printSizeText: '2x6cm' });
assert.deepEqual(find('30ml'), []);
assert.deepEqual(find('净含量8ml 标签尺寸 2x6cm'), ['SKU001']);
assert.equal(recordReads, index.length, 'Updated indexed measurements are immediately searchable without loading records');
console.log('SKU specification searches passed for cached fields, legacy axes, units, exact values, and zero warm reads');

const storedRows = Array.from({ length: 72 }, (_, i) => ({ sku: 'SKU' + (100 + i), updatedAtMs: 1000 }));
const migrationRows = structuredClone(storedRows);
const queued = [];
let migrationReads = 0;
let writes = 0;
Object.assign(searchContext, {
  state: { index: migrationRows },
  window: { setTimeout: (callback) => queued.push(callback) },
  loadData: () => { migrationReads++; return { netContent: '30ml', printSizeText: '5x6cm' }; },
  loadIndex: () => structuredClone(storedRows),
  writeSkuIndex: (items) => { writes++; storedRows.splice(0, storedRows.length, ...items); },
});
searchContext.rebuildSkuSearchIndex();
assert.equal(migrationReads, 0, 'Launching the upgrade does not synchronously read all SKU records');
queued.shift()();
assert.equal(migrationReads, 24);
const nextTabRecord = searchContext.buildSkuSearchData({ netContent: '10ml' });
storedRows[0].searchData = nextTabRecord;
storedRows[0].pinned = true;
storedRows[1].updatedAtMs++;
storedRows.pop();
storedRows.push({ sku: 'SKU200', updatedAtMs: 2000 });
while (queued.length) queued.shift()();
assert.equal(migrationReads, 72);
assert.equal(writes, 1);
assert.equal(storedRows[0].searchData.net[0], '10ml', 'Keeps the other tab’s newer SKU projection');
assert.equal(storedRows[0].pinned, true);
assert.equal(storedRows[1].searchData, undefined, 'Skips a concurrently updated row');
assert.equal(storedRows.some((item) => item.sku === 'SKU171'), false, 'Does not restore deleted rows');
assert.equal(storedRows.at(-1).sku, 'SKU200', 'Keeps rows added by another tab');
assert.equal(storedRows[2].searchData.net[0], '30ml');
searchContext.state.index = storedRows.filter((item) => item.searchData);
assert.equal(searchContext.getSearchMatches('30ml').length, 69);
assert.equal(migrationReads, 72, 'A new session can search the persisted index without reading full records');
console.log('Legacy search index migration passed for batches, persistence, and concurrent catalog changes');
