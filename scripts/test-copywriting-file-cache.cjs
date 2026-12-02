const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../src/core-plm-api.module.js'), 'utf8');
const reads = fs.readFileSync(path.join(__dirname, '../src/core-plm-sku-read.module.js'), 'utf8');
const start = source.indexOf('  async function fetchApiCopywritingFile(');
const end = source.indexOf('\n  function getApiMaterialCode(', start);
assert(start >= 0 && end > start, 'copywriting API file locator must exist');

let metadataRequests = 0;
const context = vm.createContext({
  apiCopywritingFileCache: Object.create(null),
  COPYWRITING_CHECK_WINDOW_MS: 30 * 60 * 1000,
  addLog() {},
  isWestmonthLoginPage: () => false,
  hasCurrentPrivacyConsent: () => true,
  getPlmBearerToken: () => 'test-session',
  getApiProductListItems: (payload) => payload.data.list,
  fetchPlmJson: async (url) => {
    metadataRequests += 1;
    if (url.includes('GetProductList')) return { data: { list: [{ product_code: 'SKU1', product_id: 1, product_version_id: 2, category_id: 3 }] } };
    return { data: {} };
  },
  extractApiCopywritingFileIds: () => [42],
  fetchPlmApiJson: async () => {
    metadataRequests += 1;
    return { data: [{ file_name: '产品文案_SKU1.docx', file_path: 'archive/copy.docx', file_format: 'docx' }] };
  },
  getApiArchiveFileRecords: (payload) => payload.data,
  escapeRegExp: (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  extractCopywritingFileTimestamp: () => '',
  buildApiArchiveFileUrl: (filePath) => 'https://files.example/' + filePath,
  redactCopywritingUrl: () => '[cached URL]',
});
vm.runInContext(reads + '\n' + source.slice(start, end), context);

(async () => {
  const data = { sku: 'SKU1' };
  const [first, concurrent] = await Promise.all([
    context.fetchApiCopywritingFile(data),
    context.fetchApiCopywritingFile(data),
  ]);
  assert.equal(first.found, true);
  assert.equal(concurrent.url, first.url);
  assert.equal(metadataRequests, 3);
  const second = await context.fetchApiCopywritingFile(data);
  assert.equal(second.url, first.url);
  assert.equal(metadataRequests, 3, 'repeat download reuses the resolved link during the cache window');
  await context.fetchPlmSkuProductRow('sku1');
  await context.fetchPlmSkuProductContent(1, 2, 3);
  assert.equal(metadataRequests, 3, 'The product record and content are available to other SKU consumers');
  await context.fetchApiCopywritingFile(data, { force: true });
  assert.equal(metadataRequests, 6, 'an explicit refresh still rechecks PLM attachment metadata');
  console.log('Copywriting file cache: reuse and forced refresh passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
