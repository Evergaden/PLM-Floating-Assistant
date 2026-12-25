const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../src/copywriting-parser.module.js'), 'utf8');
const codeVersion = Number(source.match(/COPYWRITING_PARSER_CODE_VERSION = (\d+)/)?.[1] || 0);
const fallback = require('../cloudflare/plm-cloud-backup/static/assets/v1/copywriting-parser-rules/17.json');
const manifest = require('../cloudflare/plm-cloud-backup/static/assets/manifest.json');
const releaseFile = (descriptor) => path.join(__dirname, '../cloudflare/plm-cloud-backup/static/assets', descriptor.path);
const released = require(releaseFile(manifest.assets.copywritingParserRules));

const context = vm.createContext({
  BUILTIN_COPYWRITING_PARSER_RULES: fallback,
  BRAND_COMPLIANCE_DATA: [{
    brand: 'TEST BRAND', distributed_by: 'Test Importer', address: 'Test Street',
    eu_rep: { company: 'EU Agent', address: 'EU Street' },
    uk_rep: { company: 'UK Agent', address: 'UK Street' },
    us_rep: { company: 'US Agent', address: 'US Street' },
  }],
  L: { unknown: '未知' },
  trimNumber: (value) => String(value),
});
vm.runInContext(source, context);
assert.equal(context.compileCopywritingParserRules(released).version, String(released.version));

const parsed = context.buildMainstreamCopywriting({ rows: [
  [['产品名称'], ['PRODUCT NAME:', 'Persimmon Deodorizing Soap'], ['柿子清爽沐浴皂']],
  [['成分活性 / 非活性成分'], [
    'ACTIVE INGREDIENTS:', 'DIOSPYROS KAKI FRUIT EXTRACT,CAMELLIA SINENSIS LEAF EXTRACT,MENTHA HAPLOCALYX EXTRACT',
    'INACTIVE INGREDIENTS:', 'SODIUM PALMATE,STEARIC ACID,GLYCERIN,1,2-HEXANEDIOL,DISODIUM EDTA',
  ], [
    '活性成分：', '柿果提取物、茶叶提取物、薄荷提取物',
    '非活性成分：棕榈油酸钠、硬脂酸、甘油、1,2 - 己二醇、EDTA 二钠',
  ]],
]}, { brand: 'TEST BRAND', netContent: '30ml' });

assert.equal(parsed.ingredientSplit, true, 'slash-separated Chinese row labels must keep the active/inactive split');
assert.equal(parsed.sections.find((section) => section.key === 'activeIngredients').text,
  'ACTIVE INGREDIENTS:\nDIOSPYROS KAKI FRUIT EXTRACT,CAMELLIA SINENSIS LEAF EXTRACT,MENTHA HAPLOCALYX EXTRACT');
assert.equal(parsed.sections.find((section) => section.key === 'inactiveIngredients').text,
  'INACTIVE INGREDIENTS:\nSODIUM PALMATE,STEARIC ACID,GLYCERIN,1,2-HEXANEDIOL,DISODIUM EDTA');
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
assert.equal(multilineIngredients.ingredientEnglish, 'ALLANTOIN, AQUA, GLYCERIN');
assert.equal(multilineIngredients.ingredientChinese, '尿囊素、水、甘油');
assert.equal(multilineIngredients.sections.find((section) => section.key === 'activeIngredients').text, 'ACTIVE INGREDIENTS:\nALLANTOIN');
assert.equal(multilineIngredients.sections.find((section) => section.key === 'inactiveIngredients').text, 'INACTIVE INGREDIENTS:\nAQUA,GLYCERIN');

const translated = context.buildMainstreamCopywriting({ rows: [
  [['24国语言功效内容'], ['United States; Canada; Australia'], ['美国; 加拿大; 澳大利亚']],
]}, { brand: 'TEST BRAND' });
assert.equal(translated.sections.some((section) => section.key === 'address'), true,
  'distributor address remains available when translations exist');
assert.equal(translated.sections.filter((section) => ['euRep', 'ukRep', 'usRep'].includes(section.key)).map((section) => section.key).join(','), 'euRep,ukRep,usRep');

async function testRuleRefresh() {
  let checks = 0;
  let downloads = 0;
  let stored = null;
  let error;
  let payload = JSON.stringify({
    ...released, version: released.version + 1,
    rowLabels: { ...released.rowLabels, productName: '^(?:产品名称|商品标题)$' },
    headings: { ...released.headings, productName: '^(?:PRODUCT\\s+NAME|title)\\s*[:：]?$' },
  });
  const newVersion = released.version + 1;
  const runtime = {
    BUILTIN_COPYWRITING_PARSER_RULES: fallback,
    BRAND_COMPLIANCE_DATA: [], L: { unknown: '未知' },
    hasCurrentPrivacyConsent: () => true,
    withCopywritingTimeout: (promise) => promise,
    GM_getValue: () => stored,
    GM_setValue: (_key, value) => { stored = value; },
    cloudAssetRequest: async () => {
      checks += 1;
      if (error) throw error;
      return { assets: { copywritingParserRules: { path: `v1/copywriting-parser-rules/${newVersion}.json`, sha256: '1'.repeat(64) } } };
    },
    fetchCloudAsset: async () => { downloads += 1; return payload; },
  };
  const client = vm.createContext({ ...runtime });
  vm.runInContext(source, client);
  const entries = [[['商品标题'], ['title: Example'], ['示例']]];
  assert.equal(client.buildMainstreamCopywriting(entries, {}).missingSections.includes('产品名称'), true);
  await Promise.all([client.ensureCopywritingParserRules(), client.ensureCopywritingParserRules(true)]);
  assert.equal(checks, 1);
  assert.equal(downloads, 1);
  const parsed = client.buildMainstreamCopywriting(entries, {});
  assert.equal(parsed.parserVersion, String(Math.max(newVersion, codeVersion)));
  assert.equal(parsed.sections.find((section) => section.key === 'productName').text, 'title:\nExample');
  await client.ensureCopywritingParserRules();
  assert.equal(checks, 1, 'Recent rules do not make an extra cloud request');

  payload = '{}';
  await assert.rejects(client.ensureCopywritingParserRules(true), /版本不匹配/);
  assert.equal(client.getCopywritingParserVersion(), String(Math.max(newVersion, codeVersion)));
  error = new Error('Offline');
  const secondTab = vm.createContext({ ...runtime });
  vm.runInContext(source, secondTab);
  await assert.rejects(secondTab.ensureCopywritingParserRules(true), /Offline/);
  assert.equal(secondTab.getCopywritingParserVersion(), String(Math.max(newVersion, codeVersion)));
  stored = null;
  const freshOfflineClient = vm.createContext({ ...runtime });
  vm.runInContext(source, freshOfflineClient);
  await freshOfflineClient.ensureCopywritingParserRules();
  assert.equal(freshOfflineClient.getCopywritingParserVersion(), String(Math.max(codeVersion, fallback.version)));
}

testRuleRefresh().then(() => console.log('Copywriting DOCX rules: sections, independent upgrades and offline fallback passed')).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
