const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../src/core-detail-copywriting.module.js'), 'utf8');
const start = source.indexOf('  function splitCopywritingIngredientItems(');
const end = source.indexOf('\n  async function hashCopywritingBuffer(', start);
assert(start >= 0 && end > start, 'copywriting section parser functions must exist');

const context = vm.createContext({
  BRAND_COMPLIANCE_DATA: [{
    brand: 'TEST BRAND', distributed_by: 'Test Importer', address: 'Test Street',
    eu_rep: { company: 'EU Agent', address: 'EU Street' },
    uk_rep: { company: 'UK Agent', address: 'UK Street' },
    us_rep: { company: 'US Agent', address: 'US Street' },
  }],
  L: { unknown: '未知' },
  cleanCopywritingLine: (value) => String(value || '').replace(/[ \t]+/g, ' ').trim(),
  trimNumber: (value) => String(value),
  normalizeCopywritingCompatibilityCharacters: (value) => value,
  normalizeIngredientLocantHyphens: (value) => value,
  normalizeCopywritingRecord: (record) => record ? { ...record } : null,
});
vm.runInContext(source.slice(start, end), context);

const parsed = context.buildMainstreamCopywriting({ rows: [
  [['产品名称'], ['PRODUCT NAME:', 'Persimmon Deodorizing Soap'], ['柿子清爽沐浴皂']],
  [['成分活性 / 非活性成分'], [
    'ACTIVE INGREDIENTS:', 'DIOSPYROS KAKI FRUIT EXTRACT、CAMELLIA SINENSIS LEAF EXTRACT、MENTHA HAPLOCALYX EXTRACT',
    'INACTIVE INGREDIENTS：', 'SODIUM PALMATE、STEARIC ACID、GLYCERIN、1,2-HEXANEDIOL、DISODIUM EDTA',
  ], [
    '活性成分：', '柿果提取物、茶叶提取物、薄荷提取物',
    '非活性成分：棕榈油酸钠、硬脂酸、甘油、1,2 - 己二醇、EDTA 二钠',
  ]],
]}, { brand: 'TEST BRAND', netContent: '30ml' });

assert.equal(parsed.ingredientSplit, true, 'slash-separated Chinese row labels must keep the active/inactive split');
assert.equal(parsed.sections.find((section) => section.key === 'activeIngredients').text,
  'ACTIVE INGREDIENTS:\nDIOSPYROS KAKI FRUIT EXTRACT、CAMELLIA SINENSIS LEAF EXTRACT、MENTHA HAPLOCALYX EXTRACT');
assert.equal(parsed.sections.find((section) => section.key === 'inactiveIngredients').text,
  'INACTIVE INGREDIENTS：\nSODIUM PALMATE、STEARIC ACID、GLYCERIN、1,2-HEXANEDIOL、DISODIUM EDTA');
assert.equal(parsed.sections.some((section) => section.key === 'ingredients'), false);
assert.equal(parsed.sections.some((section) => section.key === 'address'), true,
  'distributor address must remain when 24-country translation content is absent');
assert.equal(parsed.sections.some((section) => ['euRep', 'ukRep', 'usRep'].includes(section.key)), false,
  'regional representatives must be omitted when 24-country translation content is absent');
assert.equal(parsed.sections.find((section) => section.key === 'netContent').text, '30ML/ 1 FL.OZ');

const multilineIngredients = context.buildMainstreamCopywriting({ rows: [
  [['成分\n\n活性成分', '非活性成分'], [
    'ACTIVE INGREDIENTS:', 'ALLANTOIN', 'INACTIVE INGREDIENTS：', 'AQUA、GLYCERIN',
  ], ['活性成分：尿囊素\n\n非活性成分：水、甘油']],
] }, {});
assert.equal(multilineIngredients.missingSections.includes('成分表'), false);
assert.equal(multilineIngredients.ingredientSplit, true);
assert.equal(multilineIngredients.ingredientEnglish, 'ALLANTOIN、AQUA、GLYCERIN');
assert.equal(multilineIngredients.ingredientChinese, '尿囊素、水、甘油');
assert.equal(multilineIngredients.sections.find((section) => section.key === 'activeIngredients').text, 'ACTIVE INGREDIENTS:\nALLANTOIN');
assert.equal(multilineIngredients.sections.find((section) => section.key === 'inactiveIngredients').text, 'INACTIVE INGREDIENTS：\nAQUA、GLYCERIN');

const translated = context.buildMainstreamCopywriting({ rows: [
  [['24国语言功效内容'], ['United States; Canada; Australia'], ['美国; 加拿大; 澳大利亚']],
]}, { brand: 'TEST BRAND' });
assert.equal(translated.sections.some((section) => section.key === 'address'), true,
  'distributor address remains available when translations exist');
assert.equal(translated.sections.filter((section) => ['euRep', 'ukRep', 'usRep'].includes(section.key)).map((section) => section.key).join(','), 'euRep,ukRep,usRep');

console.log('Copywriting DOCX sections: active/inactive ingredients, net content, and conditional address passed');
