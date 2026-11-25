const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../outputs/plm-material-summary.user.js'), 'utf8');
function extract(name) {
  const syncFrom = source.indexOf('  function ' + name + '(');
  const from = syncFrom >= 0 ? syncFrom : source.indexOf('  async function ' + name + '(');
  assert(from >= 0, name);
  const end = source.indexOf('\n  }', from) + 4;
  assert(end > from + 4, name + ' body');
  return source.slice(from, end);
}
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  const refreshStarted = [];
  let activeRefreshes = 0;
  let maxActiveRefreshes = 0;
  const refreshContext = vm.createContext({
    state: { settings: { collectionEnabled: true }, selectedSku: 'SKU-C' },
    setApiReadStatus() {},
    refreshMaterialFromApiWithoutDrawerNow: async (sku) => {
      refreshStarted.push(sku);
      activeRefreshes += 1;
      maxActiveRefreshes = Math.max(maxActiveRefreshes, activeRefreshes);
      await delay(8);
      activeRefreshes -= 1;
      return sku;
    },
  });
  vm.runInContext([
    'let materialApiRefreshQueue = Promise.resolve();',
    'let materialApiRefreshQueueDepth = 0;',
    'const materialApiRefreshTasks = new Map();',
    extract('refreshMaterialFromApiWithoutDrawer'),
  ].join('\n'), refreshContext);
  const readA = refreshContext.refreshMaterialFromApiWithoutDrawer('SKU-A', { sku: 'SKU-A' });
  const readB = refreshContext.refreshMaterialFromApiWithoutDrawer('SKU-B', { sku: 'SKU-B' });
  const duplicateB = refreshContext.refreshMaterialFromApiWithoutDrawer('SKU-B', { sku: 'SKU-B' });
  const readC = refreshContext.refreshMaterialFromApiWithoutDrawer('SKU-C', { sku: 'SKU-C' });
  assert.equal(readB, duplicateB, 'duplicate SKU clicks share one queued refresh');
  await Promise.all([readA, readB, readC]);
  assert.deepEqual(refreshStarted, ['SKU-A', 'SKU-B', 'SKU-C'], 'unique detail refreshes keep click order');
  assert.equal(maxActiveRefreshes, 1, 'detail refreshes do not overlap');

  const detailOpenOrder = [];
  const openedDrawers = new Set();
  let activeOpens = 0;
  let maxActiveOpens = 0;
  const detailContext = vm.createContext({
    state: { selectedSku: 'SKU-A', data: { sku: 'SKU-A' }, openingProjectDetail: false },
    normalizeData: (data) => data,
    loadData: () => null,
    L: { excelNeedData: '需要 SKU', openingDetail: '打开中', openDetailDone: '已打开' },
    showToast() {},
    getProjectDrawerForSku: (sku) => openedDrawers.has(sku) ? { sku } : null,
    performSelectedProjectDetailOpen: async (_data, sku) => {
      detailOpenOrder.push(sku);
      detailContext.state.openingProjectDetail = true;
      activeOpens += 1;
      maxActiveOpens = Math.max(maxActiveOpens, activeOpens);
      await delay(12);
      openedDrawers.add(sku);
      detailContext.state.openingProjectDetail = false;
      activeOpens -= 1;
    },
  });
  vm.runInContext([
    'let selectedProjectDetailOpenPromise = null;',
    extract('openSelectedProjectDetail'),
  ].join('\n'), detailContext);
  const openA = detailContext.openSelectedProjectDetail();
  detailContext.state.selectedSku = 'SKU-B';
  detailContext.state.data = { sku: 'SKU-B' };
  const openB = detailContext.openSelectedProjectDetail();
  detailContext.state.selectedSku = 'SKU-C';
  detailContext.state.data = { sku: 'SKU-C' };
  const openC = detailContext.openSelectedProjectDetail();
  await Promise.all([openA, openB, openC]);
  assert.deepEqual(detailOpenOrder, ['SKU-A', 'SKU-C'], 'stale drawer requests collapse to the latest selected SKU');
  assert.equal(maxActiveOpens, 1, 'the shared PLM drawer has one opener at a time');

  openedDrawers.clear();
  detailOpenOrder.length = 0;
  detailContext.state.selectedSku = 'SKU-D';
  detailContext.state.data = { sku: 'SKU-D' };
  await Promise.all([
    detailContext.openSelectedProjectDetail(),
    detailContext.openSelectedProjectDetail(),
  ]);
  assert.deepEqual(detailOpenOrder, ['SKU-D'], 'same-SKU detail opens coalesce');
  console.log('Detail refreshes are FIFO and deduplicated; drawer opens serialize and coalesce stale selections.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
