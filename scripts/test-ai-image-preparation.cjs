const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/core-ledger-ai.module.js'), 'utf8');
const start = source.indexOf('  const LEDGER_AI_IMAGE_REQUIRED_COPYWRITE_FIELDS =');
const end = source.indexOf('\n  async function loadLedgerAiImagePreparation(', start);
const payloadStart = source.indexOf('  function getLedgerAiImagePreparationPayload(');
const payloadEnd = source.indexOf('\n  function ledgerAiImageLoadingHtml(', payloadStart);
assert(start >= 0 && end > start && payloadStart >= 0 && payloadEnd > payloadStart);
const context = vm.createContext({ getApiScalarText: (value) => value == null ? '' : String(value) });
vm.runInContext(source.slice(start, end) + source.slice(payloadStart, payloadEnd), context);

const preparation = {
  sku: 'SKU00065456',
  copywrite: ['usage', 'selling_points', 'efficacy', 'advantages'].map((type) => ({
    type: 'new_product_' + type, value: 'English text', value_cn: '中文内容',
  })),
  ingredients: {
    product_ingredients_summary_ch: '中文成分', product_ingredients_summary_en: 'Ingredients',
    product_ingredients_efficacy_ch: '成分功效', product_ingredients_efficacy_en: 'Ingredient benefits',
  },
  plmDetailLoaded: true,
  skuImage: { status: 'available' },
};

assert.equal(context.calculateLedgerAiPreparationMissing(preparation).length, 0, 'complete visible fields must not require a hidden recommendation item');
assert.equal(context.getLedgerAiImagePreparationPayload(preparation).code, preparation.sku);
preparation.copywrite.push({ type: 'new_product_recommendation', title: '新品推荐类目', value: 'Skin care' });
assert(context.getLedgerAiImagePreparationPayload(preparation).copywrite.some((item) => item.type === 'new_product_recommendation' && item.value === 'Skin care'), 'recommendation returned by PLM remains in the submission');
preparation.ingredients.product_ingredients_summary_en = '';
assert(context.calculateLedgerAiPreparationMissing(preparation).includes('成分（英文）'), 'missing visible fields remain blocked');
preparation.skuImage.status = 'missing';
assert(context.calculateLedgerAiPreparationMissing(preparation).includes('SKU 效果图'), 'missing product images remain blocked');
console.log('PASS: AI image preflight accepts complete visible fields and preserves PLM recommendation data');
