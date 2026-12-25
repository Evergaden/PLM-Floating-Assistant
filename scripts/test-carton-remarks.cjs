const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const source = ['core-material-parse', 'core-tools-size-image', 'core-ledger-workbench']
  .map((name) => fs.readFileSync(path.join(root, 'src', name + '.module.js'), 'utf8')).join('\n');
function extract(name, isAsync = false) {
  const start = source.indexOf('  ' + (isAsync ? 'async ' : '') + 'function ' + name + '(');
  assert(start >= 0, name);
  return source.slice(start, source.indexOf('\n  }', start) + 4);
}
const context = vm.createContext({
  isFeatureAccessGranted: () => true,
  getFrontBackSizeImageSpecs: (specs) => specs,
  compactText: (value) => String(value || '').replace(/\s+/g, ' ').trim(),
  cleanCopywritingLine: (value) => String(value || '').trim(),
  cleanName: (value) => String(value || '').trim(),
  trimNumber: (value) => String(value),
  isPrintedBagPackageDimensionData: () => false,
  parseDimension: () => [9.4, 9.4, 7.5],
  sanitizeDownloadFileName: (name) => name.replace(/[\\/:*?"<>|]/g, '-'),
  getActiveSizeImageSku: () => 'SKU00065456',
  getDirectoryPicker: () => null,
  window: {}, showToast() {},
});
for (const name of ['getPackageMaterialKind', 'cleanPackageDisplayLabel', 'extractMaterialName',
  'collectSizeImageRemark', 'getSizeImageRemarks', 'getSizeImageSpecRemark', 'getSizeImageTitle',
  'syncSizeImageCartonRemark', 'namingSizeText', 'namingCodes', 'packagingNamingEntries',
  'namingProductText', 'namingLine']) vm.runInContext(extract(name), context);
vm.runInContext(extract('saveCurrentSizeImagesToFolder', true), context);

const materialRow = 'MTL00095969 MTL00095969 肌肤紧致护理凝胶纸盒(材质400G)(光膜) 包材 - 纸盒 - 白卡 200g/盒,9.4x9.4x7.5cm';
const cartonLabel = context.cleanPackageDisplayLabel(context.extractMaterialName(materialRow));
assert.equal(cartonLabel, '纸盒(材质400G)(光膜)');
assert.equal(context.cleanPackageDisplayLabel(cartonLabel), cartonLabel, 'normalizing a cached label keeps remarks');
assert.equal(context.cleanPackageDisplayLabel('纸盒某产品(不属于纸盒的说明)'), '纸盒', 'product text and its parentheses do not become remarks');
assert.equal(context.cleanPackageDisplayLabel('纸盒（内卡）（多页）'), '纸盒（内卡）（多页）');
const data = { sku: 'SKU00065456', packageSizeLabel: cartonLabel, packageCode: 'MTL00095969',
  packageNums: [9.4, 9.4, 7.5], brand: 'AMZ', name: '凝胶', printSizeLabel: '标签（圆弧）' };
const remarks = context.getSizeImageRemarks(data);
assert.equal(remarks.carton, '材质400G 光膜');
assert.equal(remarks.label, '圆弧', 'carton and label remarks stay separate');
assert.equal(context.getSizeImageTitle('carton', data, true, true), '纸盒（材质400G 光膜）');
assert.equal(context.getSizeImageTitle('carton', { ...data, sizeImageCustomPackageTitle: cartonLabel }, true, false), '纸盒（材质400G 光膜）', 'custom size defaults do not repeat remarks');
assert.equal(context.getSizeImageTitle('carton', data, false, true), '纸盒');
const naming = context.packagingNamingEntries(data, 'packageSizeText');
assert.equal(context.namingLine(naming[0], data), '纸盒(材质400G)(光膜) （9.4x9.4x7.5cm）MTL00095969 AMZ凝胶');

const session = { includeRemark: true, includeRoundArc: true, flatResults: {}, cartonResultDataUrl: 'carton-data' };
context.syncSizeImageCartonRemark(session, '');
context.syncSizeImageCartonRemark(session, remarks.carton);
assert.equal(session.cartonRemarkText, '材质400G 光膜', 'late PLM refresh updates the untouched default');
session.cartonRemarkText = '手动修改'; session.cartonRemarkEdited = true;
context.syncSizeImageCartonRemark(session, '新资料');
assert.equal(session.cartonRemarkText, '手动修改', 'late refresh preserves user edits');
context.syncSizeImageCartonRemark(session, remarks.carton);
session.cartonRemarkEdited = false; context.syncSizeImageCartonRemark(session, remarks.carton);
context.state = { sizeImageFreeMode: false, sizeImageSessions: { SKU00065456: session } };
context.getActiveSizeImageData = () => data;
context.getLabelSizeImageSpecs = () => [];
context.migrateLegacySizeImageResult = () => {};
let saved;
context.saveImageFiles = async (files) => { saved = files; return { mode: 'saved' }; };
(async () => {
  await context.saveCurrentSizeImagesToFolder();
  assert.equal(saved[0].name, '纸盒（材质400G 光膜）MTL00095969.jpg');
  session.includeRemark = false;
  await context.saveCurrentSizeImagesToFolder();
  assert.equal(saved[0].name, '纸盒MTL00095969.jpg');
  console.log('Carton remarks: PLM name, cache normalization, naming, title, late refresh and JPG export passed.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
