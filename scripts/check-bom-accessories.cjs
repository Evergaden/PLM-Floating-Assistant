const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(require('node:path').join(__dirname, '../outputs/plm-material-summary.user.js'), 'utf8');
function extract(name) {
  const start = source.indexOf('  function ' + name + '(');
  assert.ok(start >= 0, name);
  const next = source.indexOf('\n  function ', start + 1);
  return source.slice(start, next);
}
const context = {
  compactText: (text) => String(text ?? '').replace(/\s+/g, ' ').trim(),
  getApiMaterialDimensions: (item) => {
    const match = String(item.specification || '').match(/(\d+(?:\.\d+)?)[x*](\d+(?:\.\d+)?)(?:[x*](\d+(?:\.\d+)?))?(cm|mm)/i);
    return match ? match.slice(1, 4).filter(Boolean).map((v) => Number(v) / (match[4] === 'mm' ? 10 : 1)) : null;
  },
  formatApiMaterialDimensions: (nums) => nums.join('x') + 'cm',
  formatExcelDimFromParts: (parts) => parts.every(Boolean) ? parts.join('*') + 'CM' : '',
  formatExcelDim: (nums) => nums ? nums.join('*') + 'CM' : '',
  normalizeExcelUnit: (text) => String(text || '').toUpperCase(),
  isUsefulValue: (value) => Array.isArray(value) ? value.length > 0 : Boolean(value),
  hasProductDetailPackage: (item) => item && item.packageSource === 'plm-product-detail',
  mergeApiFieldStates: (...states) => Object.assign({}, ...states),
  mergeMaterialDimensionUnitIssues: () => ({}),
  trimNumber: (value) => String(Number(value.toFixed(4))),
  isVisibleElement: () => true,
  state: { skuEditMode: false },
  isApiBoxCategory: (text) => /纸盒/.test(text),
  isPaperBoxMaterialText: (text) => /纸盒/.test(text),
  isPrintedBagMaterialText: (text) => /印刷袋|袋\/膜类/.test(text),
  isPrintMaterialRow: (text) => /标签/.test(text) && !/印刷袋/.test(text),
  getApiPrintDisplayName: () => '标签',
  getApiTubeMaterialSource: () => '',
  extractApiTubeFields: () => ({}),
  isTubePrintRow: () => false,
  getApiPrintMaterialDimensions: (item) => context.getApiMaterialDimensions(item, 2, true),
  escapeHtml: (text) => String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'),
};
vm.createContext(context);
for (const name of ['getPackageMaterialKind', 'cleanPackageDisplayLabel', 'getApiPackageDisplayName', 'normalizeAccessories', 'getApiMaterialCode', 'getApiMaterialSourceText', 'getApiMaterialUnitIssue', 'getApiMaterialDimensions', 'detectMaterialDimensionUnitIssue', 'normalizeMaterialDimensionUnitIssue', 'normalizeMaterialDimensionUnitIssues', 'extractDimensionString', 'normalizeDimensionText', 'normalizeDimensionParts', 'parseDimension', 'firstNumber', 'formatApiMaterialDimensions', 'extractBomAccessory', 'extractDomAccessories', 'mergeApiPackagingData', 'formatExcelAccessorySize', 'formatExcelQuantityText', 'buildExcelProductSizeWithAccessories', 'buildExcelSpecificationWithAccessories', 'materialSummaryCardHtml', 'accessoryCardsHtml', 'setCell']) vm.runInContext(extract(name), context);
for (const name of ['getApiMaterialItems', 'hasApiMaterialItemsPayload', 'getApiFieldState', 'isApiBoxMaterial', 'extractNetContentFromMaterial', 'extractApiMaterialPackaging', 'retainKnownMaterialFields']) vm.runInContext(extract(name), context);
const sponge = context.extractBomAccessory({ name: '黄色圆形海绵', code: 'JU-C01-0002-01', category_name: '成品 - 家居百货 - 厨房清洁', specification: '黄色圆形海绵,1个,直径7cmx高2cm' });
const api = context.extractApiMaterialPackaging({ data: { pms: [
  { name: '黄色圆形海绵', code: sponge.code, category_name: '成品 - 厨房清洁', specification: sponge.specification },
  { name: '大灯焕新剂纸盒', code: 'MTL00083040', category_name: '包材 - 纸盒', specification: '100ml瓶+1海绵/盒,4.6x4x17.5cm' },
  { name: '大灯焕新剂标签', code: 'MTL00083042', category_name: '包材 - 标签', specification: '10x8cm' },
] } });
assert.equal(api.accessories.length, 1);
assert.equal(api.packageCode, 'MTL00083040');
assert.equal(api.printCode, 'MTL00083042');
const remarkedCarton = context.extractApiMaterialPackaging({ data: { pms: [
  { name: '肌肤紧致护理凝胶纸盒(材质400G)(光膜)', code: 'MTL00095969', category_name: '包材 - 纸盒 - 白卡', specification: '200g/盒,9.4x9.4x7.5cm' },
  { name: '肌肤紧致护理凝胶标签（圆弧 光膜）', code: 'MTL00095971', category_name: '包材 - 标签', specification: '200g/盒,16x4.6cm' },
] } });
assert.equal(remarkedCarton.packageSizeLabel, '纸盒(材质400G)(光膜)');
assert.equal(remarkedCarton.packageCode, 'MTL00095969');
const productDetailPackage = context.mergeApiPackagingData({ packageSource: 'plm-product-detail', packageSizeText: '10x10x8cm', packageNums: [10, 10, 8], packageSizeLabel: '纸盒' }, remarkedCarton);
assert.equal(productDetailPackage.packageSizeText, '10x10x8cm', 'product-detail dimensions retain priority');
assert.equal(productDetailPackage.packageSizeLabel, '纸盒(材质400G)(光膜)', 'BOM remarks still flow into the material label');
const printedBag = context.extractApiMaterialPackaging({ data: { pms: [
  { name: '草本舒缓贴', code: 'MTL00094705', category_name: '包材 - 耗材 - 袋/膜类 - 印刷袋', specification: '12pcs/袋,12x17cm' },
] } });
assert.equal(printedBag.packageCode, 'MTL00094705');
assert.equal(printedBag.packageSizeText, '12x17cm', 'printed bag width and height parse as outer packaging dimensions');
assert.deepEqual(Array.from(printedBag.packageNums), [12, 17]);
assert.equal(printedBag.isPrintedBagOuterPackage, true);
assert.equal(printedBag.apiFieldStates.packageSize, 'value');
const legacyMaterials = context.extractApiMaterialPackaging({ data: { pms: [
  { material_name: '肌肤紧致按摩珠纸盒', jst_old_code: 'MTL00094327', category_name: '包材 - 纸盒', spec_model: '30g/盒，6.7x6.7x6.2cm' },
  { materialName: '肌肤紧致按摩珠标签（圆弧）', jstOldCode: 'MTL00094331', categoryName: '包材 - 标签', specModel: '30g/盒，10x3cm' },
] } });
const knownFields = { packageCode: 'MTL00094327', printCode: 'MTL00094331', netContent: '30g' };
for (const [field, value] of Object.entries(knownFields)) {
  assert.equal(legacyMaterials[field], value);
  assert.equal(legacyMaterials.apiFieldStates[field], 'value');
}
assert.equal(legacyMaterials.packageSizeText, '6.7x6.7x6.2cm');
assert.equal(legacyMaterials.printSizeText, '10x3cm');
const incompleteMaterials = context.extractApiMaterialPackaging({ data: { pms: [
  { name: '肌肤紧致按摩珠标签', category_name: '包材 - 标签', specification: '10x3cm' },
] } });
assert.ok(incompleteMaterials.apiMaterialSource);
const retained = context.mergeApiPackagingData(knownFields, incompleteMaterials);
for (const [field, value] of Object.entries(knownFields)) assert.equal(retained[field], value);
assert.equal(context.mergeApiPackagingData(retained, { netContent: '40g' }).netContent, '40g');
assert.equal(context.mergeApiPackagingData(retained, { packageCode: 'MTL00094328' }).packageCode, 'MTL00094328');
assert.equal(context.mergeApiPackagingData(retained, { printCode: 'MTL00094332' }).printCode, 'MTL00094332');
assert.deepEqual({ ...context.retainKnownMaterialFields({ packageCode: '', printCode: '', netContent: '40g' }, knownFields) },
  { ...knownFields, netContent: '40g' });
assert.equal(context.extractApiMaterialPackaging({ data: { pms: [] } }).apiFieldStates.accessories, 'empty');
assert.equal(context.extractApiMaterialPackaging({}).apiFieldStates.accessories, undefined);
assert.equal(sponge.sizeText, '直径7cm × 高2cm');
assert.equal(sponge.quantity, 1);
assert.equal(sponge.code, 'JU-C01-0002-01');
const brush = context.extractBomAccessory({ name: '刷子', specification: '3x14cm', usage_value: 2, quantity: 1000 });
assert.equal(brush.quantity, 2, 'use BOM usage, not procurement quantity');
assert.equal(brush.sizeText, '3x14cm');
assert.equal(context.extractBomAccessory({ name: '专用连接件', category_name: '配件类', specification: '30x20mm' }).sizeText, '3x2cm');
assert.equal(context.extractBomAccessory({ name: '刮板', specification: '1个,长140mm,宽30mm' }).sizeText, '长14cm × 宽3cm');
for (const name of ['纸盒', '标签', '100ml瓶', '瓶盖', '产品使用说明书']) assert.equal(context.extractBomAccessory({ name, category_name: '包材', specification: '100ml瓶+1海绵/盒,4.6x4x17.5cm' }), null);
assert.equal(context.extractBomAccessory({ name: '大灯焕新剂', category_name: '成品', specification: '100ml' }), null);
assert.equal(context.normalizeAccessories([sponge, sponge]).length, 1);
assert.equal(context.normalizeAccessories(undefined).length, 0);
assert.equal(context.mergeApiPackagingData({ accessories: [sponge] }, { accessories: [], apiFieldStates: { accessories: 'empty' } }).accessories.length, 0);
assert.equal(context.mergeApiPackagingData({ accessories: [sponge] }, {}).accessories.length, 1, 'failed request retains cached accessories');
const cells = ['', 'JU-C01-0002-01', 'hsyx-黄色圆形海绵', '黄色圆形海绵', '成品 - 厨房清洁', '黄色圆形海绵,1个,直径7cmx高2cm'];
const dom = { querySelectorAll: () => [{ querySelectorAll: () => cells.map((textContent) => ({ textContent })) }] };
assert.equal(context.extractDomAccessories(dom)[0].sizeText, sponge.sizeText);
const data = { name: '大灯焕新剂', netContent: '100ml', productNums: [4.4, 3.8, 17.3], accessories: [sponge, brush] };
const size = context.buildExcelProductSizeWithAccessories(data);
assert.match(size, /大灯焕新剂：\n4.4\*3.8\*17.3CM/);
assert.match(size, /黄色圆形海绵：\n直径7cm\*高2cm/);
assert.match(size, /刷子：\n3\*14cm/);
assert.match(context.buildExcelSpecificationWithAccessories(data), /大灯焕新剂：100MLx1，\n黄色圆形海绵x1，\n刷子x2/);
assert.equal(context.buildExcelSpecificationWithAccessories({ netContent: '100ml' }), '100ML');
for (const separator of ['x', 'X', '×', '＊', '*']) {
  assert.equal(context.formatExcelAccessorySize('6.3' + separator + '4.4' + separator + '14cm'), '6.3*4.4*14cm');
  assert.equal(context.buildExcelSpecificationWithAccessories({ netContent: '75g' + separator + '2' }), '75Gx2');
}
assert.equal(brush.sizeText, '3x14cm', 'formatting must not rewrite cached dimensions');
const html = context.materialSummaryCardHtml('package', '纸盒', '4.6x4x17.5cm', 'MTL00083040');
assert.match(html, /data-material-copy-key="packageSizeText"/);
assert.match(html, /data-material-copy-key="packageCode"/);
assert.ok(!html.includes('纸盒编码'));
assert.match(context.accessoryCardsHtml(data), /data-copy-value="JU-C01-0002-01"/);
const cell = {}, row = { height: 96 };
context.setCell({ getCell: () => cell, getRow: () => row }, 'I4', size);
assert.equal(cell.alignment.wrapText, true);
assert.ok(row.height >= size.split('\n').length * 18 + 20);
console.log('BOM accessories: names, quantities, cm/mm dimensions, exclusions, cache clearing, separate copy targets and Excel text passed');
