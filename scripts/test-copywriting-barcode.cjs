const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'src', name + '.module.js'), 'utf8');
const extract = (text, start, end) => {
  const offset = text.indexOf(start);
  assert(offset >= 0, start);
  const limit = text.indexOf(end, offset);
  assert(limit > offset, end);
  return text.slice(offset, limit);
};
const detail = read('core-ledger-detail');
const workbench = read('core-ledger-workbench');
const events = read('core-events');
const { buildSkuBarcodeSvg } = require('../product-asset-workbench-tauri/src/packaging/sku-barcode-svg.mjs');
const asset = path.join(__dirname, '..', 'cloudflare/plm-cloud-backup/static/assets/v1/barcode-glass-3d.png');
assert.deepEqual([...fs.readFileSync(asset).subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);

let downloaded, closed = 0;
const state = { data: { sku: 'SKU00065474', name: '保湿霜' }, index: [] };
const context = vm.createContext({
  state, Blob, L: { sku: 'SKU', noDrawer: '' },
  getCopywritingDisplayRecord: (value) => value,
  designPackagingActionHtml: () => '',
  buildSkuBarcodeSvg,
  plmCopywritingFileReviewUnavailable: () => false,
  CLOUD_BACKUP_API_BASE: 'https://example.test', CLOUD_ASSET_FALLBACK_API_BASE: 'https://fallback.test',
  escapeHtml: (value) => String(value || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
  getSkuListImageUrl: () => '', copywritingHeroControlsHtml: () => '<div>controls</div>',
  loadData: () => null, normalizeData: (value) => value, ensurePanel: () => ({}),
  closeSkuWaterfallContextMenu: () => { closed++; },
  cleanFileNamePart: (value) => String(value || ''),
  downloadBlob: (blob, filename) => { downloaded = { blob, filename }; },
  saveBarcodeBlob: async (blob, filename) => { downloaded = { blob, filename }; return { mode: 'download' }; },
  addLog() {}, showToast() {}, formatErrorMessage: String,
});
vm.runInContext(
  extract(detail, '  function copywritingHeroSectionHtml(', '  function copywritingCopyIconHtml(') +
  extract(workbench, '  async function downloadSkuBarcode(', '  function closeSkuWaterfallContextMenu(') +
  'function clickBarcode(actionTarget) { const action = "sku-context-barcode"; ' +
  extract(events, "    if (action === 'sku-context-barcode')", "    if (action === 'sku-context-delete')") + '}', context);

(async () => {
  const html = context.copywritingHeroSectionHtml(state.data);
  assert.match(html, /data-action="sku-context-barcode" data-sku="SKU00065474"/);
  assert.match(html, /barcode-glass-3d\.png/);
  assert.match(html, /生成条码/);
  assert.doesNotMatch(context.copywritingHeroSectionHtml({}), /sku-context-barcode/);
  context.clickBarcode({ getAttribute: () => state.data.sku });
  assert.equal(closed, 1);
  assert.equal(downloaded.filename, 'SKU00065474 保湿霜.svg');
  assert.equal(downloaded.blob.type, 'image/svg+xml;charset=utf-8');
  const svg = await downloaded.blob.text();
  assert.equal(svg, buildSkuBarcodeSvg(state.data.sku));
  assert.match(svg, /<svg\b/);
  assert.match(svg, />SKU00065474<\/text>/);
  assert.ok((svg.match(/<rect /g) || []).length > 20, 'Generated barcode contains encoded bars');
  console.log('Copywriting barcode: current SKU button, 3D asset and SVG download verified.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
