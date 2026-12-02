const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/core-sku-dimension-backfill.module.js'), 'utf8');
const reads = fs.readFileSync(path.join(__dirname, '../src/core-plm-sku-read.module.js'), 'utf8');
const state = {
  expanded: true, selectedSku: '', view: 'detail', settings: { collectionEnabled: true },
  index: [
    { sku: 'SKU0001', name: '未命名产品' },
    { sku: 'SKU0002', name: 'Label', printSizeText: '5cm × 2cm' },
    { sku: 'SKU0003', name: 'Carton', projectRowId: '33' },
    { sku: 'SKU0004', name: 'Serum' },
    { sku: 'SKU0005', name: 'Outside current page' },
    { sku: 'SKU0006', name: 'Rate limited', projectRowId: '66' },
  ],
};
const storage = new Map([['SKU0003', { name: '', copywriting: { fullText: 'Keep this' } }]]);
const requests = [];
const renders = [];
const timers = [];
const events = new Map();
let clock = 1000;
let page = ['SKU0001', 'SKU0002', 'SKU0003', 'SKU0004'];
let completeCarton;
const panel = {};
const list = {
  isConnected: true,
  querySelectorAll: () => page.map((sku) => ({ dataset: { sku } })),
  closest: () => panel,
};
const document = { hidden: false, addEventListener: (event, callback) => events.set(event, callback) };
const context = vm.createContext({
  state, document, navigator: { onLine: true }, location: { hostname: 'plm.westmonth.com' },
  window: { setTimeout: (callback, delay) => timers.push({ callback, delay }), addEventListener: () => {} },
  Date: { now: () => clock }, PANEL_ID: 'panel',
  materialApiRefreshTasks: new Map(),
  loadData: (sku) => storage.get(sku),
  saveData: (sku, data, options) => {
    assert.equal(options.preserveSelection, true);
    assert.equal(options.suppressChangeTracking, true);
    storage.set(sku, data);
  },
  renderDetail: (node) => renders.push(node),
  normalizeProductNameValue: (value) => value || '',
  hasCurrentPrivacyConsent: () => true,
  isWestmonthLoginPage: () => false,
  getPlmBearerToken: () => 'test-session',
  formatPlmApiMessage: String,
  getProjectIdForMaterialApi: (data) => data.projectRowId,
  getApiListItems: (payload) => payload.list,
  getApiProductListItems: (payload) => payload.list,
  getApiPayloadDataObject: (payload) => payload.data,
  extractApiMaterialPackaging: (payload) => payload.data || {},
  resolveApiMaterialPackageSource: () => 'plm-project-pms',
  extractApiProductSnapshot: (_product, _info, content) => ({ productNums: content?.dimensions }),
  isApiSingleBottleProduct: () => false,
  isToyDimensionProduct: () => false,
  fetchPlmJsonRequest: async (url, options) => {
    assert.equal(options.singleAttempt, true);
    requests.push(url);
    if (url.endsWith('id=33')) return new Promise((resolve) => { completeCarton = resolve; });
    if (url.endsWith('id=66')) throw Object.assign(new Error('HTTP 429'), { status: 429 });
    if (url.endsWith('id=77')) return { data: { project: { product_id: 7, product_main_id: 2, category_id: 1 } } };
    if (url.includes('product_codes=SKU0004')) return { list: [{ id: '88', product_code: 'SKU00040' }] };
    if (url.includes('codes=SKU0004')) return { list: [
      { id: '88', product_code: 'SKU00040' },
      { product_id: 4, product_code: 'SKU0004', product_version_id: 2, category_id: 1 },
    ] };
    if (url.includes('GetDetailContent')) {
      assert.match(url, /product_id=[47]&/);
      return { dimensions: [1, 2, 3] };
    }
    assert.fail('Unexpected request ' + url);
  },
});
vm.runInContext(reads + '\n' + source, context);
function runTimer() {
  const next = timers.shift();
  assert.ok(next);
  clock += next.delay;
  return next.callback();
}

(async () => {
  assert.equal(context.hasCachedSkuDimensions({ packageNums: [0, 2, 3] }), false);
  assert.equal(context.hasCachedSkuDimensions({ printSizeText: '10x0x5cm' }), false);
  assert.equal(context.hasCachedSkuDimensions({ packageNums: [2, 2, 4], materialDimensionUnitIssues: { package: {} } }), false);
  context.scheduleSkuDimensionBackfill(list);
  context.scheduleSkuDimensionBackfill(list);
  assert.equal(timers.length, 1);
  const first = runTimer();
  assert.deepEqual(requests, ['/api/ChemicalNew/GetProjectDetail?id=33']);
  context.scheduleSkuDimensionBackfill(list);
  assert.equal(timers.length, 0, 'Only one background SKU may read at a time');
  storage.get('SKU0003').copywriting.fullText = 'Edited while reading';
  completeCarton({ data: { packageSizeText: '2x3x4cm', packageNums: [2, 3, 4] } });
  await first;
  assert.equal(storage.get('SKU0003').copywriting.fullText, 'Edited while reading');
  assert.equal(storage.get('SKU0003').packageSizeText, '2x3x4cm');
  assert.equal(state.selectedSku, '');
  assert.equal(renders.length, 0);
  assert.ok(timers[0].delay >= 3000);

  document.hidden = true;
  await runTimer();
  assert.equal(requests.length, 1);
  document.hidden = false;
  state.selectedSku = 'SKU0004';
  events.get('visibilitychange')();
  await runTimer();
  assert.deepEqual(storage.get('SKU0004').plmProductNums, [1, 2, 3]);
  assert.deepEqual(renders, [panel]);
  await runTimer();
  assert.equal(requests.length, 4);

  const linked = await context.fetchSkuBackfillDimensions({ sku: 'SKU0007', projectRowId: '77' });
  assert.deepEqual(linked.plmProductNums, [1, 2, 3]);
  assert.deepEqual(requests.slice(4), [
    '/api/ChemicalNew/GetProjectDetail?id=77',
    '/api/Product/GetDetailContent?is_edit=false&product_id=7&product_version_id=2&category_id=1',
  ], 'Complete product linkage in the project response skips the SKU product list');

  page = ['SKU0006'];
  context.scheduleSkuDimensionBackfill(list);
  await runTimer();
  assert.equal(requests.at(-1), '/api/ChemicalNew/GetProjectDetail?id=66');
  assert.ok(timers[0].delay >= 5 * 60 * 1000, 'Rate limiting pauses the whole background queue');
  console.log('Named SKU dimension backfill passed for cache, page scope, selection, visibility, and rate limits');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
