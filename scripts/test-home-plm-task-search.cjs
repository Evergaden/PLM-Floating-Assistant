const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../outputs/plm-material-summary.user.js'), 'utf8');
const input = { value: '' };
const filters = { brand: 'Other brand' };
const state = {
  view: 'home', selectedSku: 'SKU9999', searchQuery: 'previous', skuFilters: filters,
  index: [{ sku: 'SKU0001', name: 'Cached' }, { sku: 'SKU00010', name: 'Other' }],
};
const requests = [];
const refreshed = [];
const logs = [];
const context = vm.createContext({
  state,
  location: { hostname: 'plm.westmonth.com' },
  ensurePanel: () => ({ querySelector: (selector) => selector === '.pfh-search-input' ? input : null }),
  fetchPlmJson: (url, options) => new Promise((resolve) => requests.push({ url, options, resolve })),
  ASSIGNED_DESIGN_TASK_ENDPOINT: source.match(/const ASSIGNED_DESIGN_TASK_ENDPOINT = '([^']+)'/)[1],
  getApiAssetUrl: String,
  cleanName: String,
  normalizeProductNameValue: String,
  cleanProjectListCell: (value) => String(value ?? ''),
  getSearchMatches: () => state.index,
  sortSkuListItems: (items) => items,
  loadData: (sku) => sku === 'SKU0001' ? state.index[0] : null,
  normalizeData: (data) => data,
  getSkuListMode: () => 'list',
  getSkuListSort: () => 'acquired',
  getSkuListPageSize: () => 50,
  isWorkspaceSkuView: () => false,
  parseSearchTokens: (query) => query.toLowerCase().split(/\s+/).filter(Boolean),
  normalizeSkuFilters: (value) => value,
  skuFilterMatchValue: (value) => value,
  clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
  escapeHtml: String,
  iconHtml: () => '',
  renderCompactPager: () => '',
  skuListCardHtml: (item) => `<div data-sku="${item.sku}"></div>`,
  resetExcelState: () => {},
  expandPanel: () => {},
  renderShell: () => {},
  addLog: (...args) => logs.push(args),
  formatErrorMessage: (error) => error.message,
  refreshMaterialFromApiWithoutDrawer: async (sku) => { refreshed.push(sku); },
});
for (const [start, end] of [
  ['const HOME_PLM_TASK_COUNT_ENDPOINT', 'function homePlmTaskCountsHtml('],
  ['function getApiListItems(', 'function getApiProductListItems('],
  ['function getApiPayloadDataObject(', 'function getApiProductLanguageName('],
  ['function normalizeAssignedDesignTaskRow(', 'function getApiListTotal('],
  ['function getFilteredSearchMatches(', 'function skuFilterOptionsHtml('],
  ['function renderSkuListHtml(', 'function getSkuPlaceholderUrl('],
  ['async function fetchHomePlmTaskSkus(', 'async function openSelectedProjectDetail('],
]) {
  const begin = source.indexOf(`  ${start}`);
  assert.ok(begin >= 0, start);
  const finish = source.indexOf(`  ${end}`, begin);
  assert.ok(finish > begin, end);
  vm.runInContext(source.slice(begin, finish), context);
}

const row = (id, product_code) => ({ id, product_code, product_name: `Task ${id}` });
const response = (total, list) => ({ success: true, data: { total, list } });
const currentSkus = () => Array.from(context.getFilteredSearchMatches([]), (item) => item.sku);
const lastRequest = () => requests.at(-1);

(async () => {
  const design = context.openHomePlmTaskSearch('design_task');
  assert.equal(state.view, 'detail');
  assert.equal(state.selectedSku, '');
  assert.match(context.renderSkuListHtml(), /正在读取 PLM 任务/);
  assert.equal(lastRequest().url, '/api/ChemicalNewDesignTask/GetList?page=1&pageSize=20');
  assert.equal(lastRequest().options.cache, 'no-store');
  const firstPage = [row(1, 'sku0001'), ...Array.from({ length: 19 }, (_, index) => row(index + 2, ''))];
  lastRequest().resolve(response(22, firstPage));
  await new Promise(setImmediate);
  assert.equal(lastRequest().url, '/api/ChemicalNewDesignTask/GetList?page=2&pageSize=20');
  lastRequest().resolve(response(22, [row(21, 'SKU0001'), row(22, 'SKU0002')]));
  await design;
  assert.equal(input.value, 'SKU0001 SKU0002');
  assert.equal(state.searchQuery, input.value);
  assert.deepEqual(currentSkus(), ['SKU0001', 'SKU0002']);
  assert.equal(state.data.name, 'Cached');
  assert.equal(state.homePlmTaskSearch.items.get('SKU0002').projectRowId, '22');
  const list = context.renderSkuListHtml();
  assert.match(list, /设计任务 SKU.*共 2 条/);
  assert.match(list, /data-sku="SKU0002"/);
  assert.doesNotMatch(list, /data-sku="SKU00010"/);
  assert.match(list, /清除任务筛选/);

  const dev = context.openHomePlmTaskSearch('dev_task');
  assert.equal(lastRequest().url, '/api/ChemicalNewDevTask/GetList?page=1&pageSize=20');
  lastRequest().resolve(response(1, [row(25, 'SKU0003')]));
  await dev;
  assert.deepEqual(currentSkus(), ['SKU0003']);
  assert.equal(state.data.projectRowId, '25');
  assert.deepEqual(refreshed, [], 'The task search leaves automatic size reads to the SKU sidebar');

  const audit = context.openHomePlmTaskSearch('task_first_audit');
  assert.equal(lastRequest().url, '/api/ChemicalNewTaskFirstAudit/GetList?page=1&pageSize=20');
  lastRequest().resolve(response(0, []));
  await audit;
  assert.deepEqual(currentSkus(), []);
  assert.match(context.renderSkuListHtml(), /当前任务暂无商品编码/);

  const failing = context.openHomePlmTaskSearch('task_first_audit');
  lastRequest().resolve({ success: false });
  await failing;
  assert.match(context.renderSkuListHtml(), /data-task-field="task_first_audit">重试/);
  assert.equal(logs.length, 1);

  const abandoned = context.openHomePlmTaskSearch('task_first_audit');
  context.clearSearch();
  lastRequest().resolve(response(1, [row(30, 'SKU0004')]));
  await abandoned;
  assert.equal(state.homePlmTaskSearch, null);
  assert.equal(input.value, '');
  assert.equal(state.skuFilters, filters);
  assert.equal(state.selectedSku, '');
  console.log('Home task search passed for all three endpoints, pagination, exact SKU scope, and cancellation');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
