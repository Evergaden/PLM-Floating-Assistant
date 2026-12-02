const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = (name) => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
const requests = [];
let now = 1000;
let session = 'test-account';
let consent = true;
let finishProject;
const project = { product_id: 10, product_main_id: 20, category_id: 30, domestic_third_tier_price: '2.5' };
const row = { product_code: 'SKU1', product_id: 10, product_version_id: 20, category_id: 30 };
const content = { data: { netContent: '50g', grossWeight: '70g' } };
const context = vm.createContext({
  Date: { now: () => now },
  isWestmonthLoginPage: () => false,
  hasCurrentPrivacyConsent: () => consent,
  getPlmBearerToken: () => session,
  findProjectRowIdBySku: () => '',
  normalizeData: (data) => data,
  addLog() {},
  formatErrorMessage: (error) => error.message,
});
vm.runInContext(source('core-plm-sku-read.module.js') + '\n' + source('core-plm-api.module.js'), context);
Object.assign(context, {
  fetchPlmJson: request,
  fetchPlmJsonRequest: request,
  emptyPackaging: () => ({}),
  extractApiMaterialPackaging: () => ({ packageSizeText: '2x3x4cm' }),
  extractApiInfringementData: () => ({}),
  extractApiProductMetrics: (payload) => payload.data,
  extractApiDomesticThirdTierPrice: ([payload]) => payload?.data?.project?.domestic_third_tier_price || '',
});

async function request(url, options) {
  requests.push({ url, options });
  if (url.endsWith('id=1')) return new Promise((resolve) => { finishProject = resolve; });
  if (url.endsWith('id=2')) throw Object.assign(new Error('HTTP 403'), { status: 403 });
  if (url.endsWith('id=3')) return { success: false, status: 429 };
  if (url.includes('GetProductList')) return { data: { list: [{ product_code: 'SKU10' }, row] } };
  if (url.includes('GetDetailContent')) return content;
  assert.fail('Unexpected route: ' + url);
}

(async () => {
  const background = context.fetchPlmSkuProjectDetail(1, { background: true });
  const materialRead = context.readApiMaterialPackaging('SKU1', 1, {});
  const priceRead = context.fetchApiDomesticThirdTierPrice({ sku: 'SKU1', projectRowId: '1' });
  assert.equal(requests.length, 1, 'Silent dimensions, foreground material and Excel share the in-progress project request');
  assert.equal(requests[0].options.singleAttempt, true);
  finishProject({ data: { project, pms: [] } });
  await background;
  const [material, price] = await Promise.all([materialRead, priceRead]);
  assert.equal(material.packageSizeText, '2x3x4cm');
  assert.equal(material.netContent, '50g');
  assert.equal(material.grossWeight, '70g');
  assert.equal(price, '2.5');
  assert.equal(requests.length, 2, 'The project association lets material skip the product list');

  const product = await context.fetchPlmSkuProductRow(' sku1 ');
  assert.equal(product, row, 'A similar SKU cannot satisfy an exact product lookup');
  await context.readPlmSkuProductContent(product);
  assert.equal(requests.length, 3, 'Product template goes through the same cache across routes');

  const partial = await context.readApiMaterialPackaging('SKU1', 2, {});
  assert.equal(partial.netContent, '50g', 'An inaccessible project still allows product metrics');
  assert.equal(requests.length, 4);

  await context.fetchPlmSkuProductContent(10, 20, 30, { force: true });
  assert.equal(requests.at(-1).options.cache, 'no-store');
  assert.equal(requests.length, 5);
  now += 31000;
  await context.fetchPlmSkuProductContent(10, 20, 30);
  assert.equal(requests.length, 6, 'Expired response goes back to PLM');

  await assert.rejects(context.fetchPlmSkuProjectDetail(3, { background: true }), { status: 429 });
  await assert.rejects(context.fetchPlmSkuProjectDetail(3, { background: true }), { status: 429 });
  assert.equal(requests.length, 8, 'Rate-limit errors propagate and are never cached as a SKU result');

  session = 'another-account';
  await context.fetchPlmSkuProductContent(10, 20, 30);
  assert.equal(requests.length, 9, 'Session changes invalidate shared responses');
  consent = false;
  await assert.rejects(context.fetchPlmSkuProductContent(10, 20, 30), /暂停/);
  assert.equal(requests.length, 9, 'Cached reads still require consent');
  console.log('Shared SKU requests passed for independent consumers, exact IDs, permissions, refresh, rate limits and session scope');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
