const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../src/core-detail-copywriting.module.js'), 'utf8');
const start = source.indexOf('  function formatCopywritingNetContent(');
const end = source.indexOf('\n  async function ', start);
assert(start >= 0 && end > start);
const ctx = vm.createContext({
  cleanCopywritingLine: (value) => String(value || '').trim(),
  trimNumber: (value) => String(value),
  L: { unknown: '未知' },
  normalizeCopywritingCompatibilityCharacters: (value) => value,
  normalizeIngredientLocantHyphens: (value) => value,
  formatBrandComplianceSections: (_data, has24CountryTranslations) => has24CountryTranslations ? [{ key: 'address', label: 'ADDRESS', text: 'ADDRESS: Test Street' }] : [],
  normalizeCopywritingRecord: (record) => record ? { ...record } : null,
});
vm.runInContext(source.slice(start, end), ctx);
vm.runInContext(source.slice(source.indexOf('  function getCopywritingDisplayRecord('), source.indexOf('  function extractLabeledCopywritingSection(')), ctx);
vm.runInContext(source.slice(source.indexOf('  function normalizeCopywritingRecord('), source.indexOf('  function isCopywritingCheckFresh(')), ctx);
assert.equal(ctx.formatCopywritingNetContent('80ml').text, '80ML/ 2.71 FL.OZ');
assert.equal(ctx.formatCopywritingNetContent('30ml').text, '30ML/ 1 FL.OZ');
assert.equal(ctx.formatCopywritingNetContent('60g').text, '60G/ 2.12 OZ');
assert.equal(ctx.formatCopywritingNetContent('60capsules').text, '60CAPSULES');
assert.equal(ctx.formatCopywritingNetContent('unknown').text, 'unknown');

const cached = {
  fileName: 'PLM product copy.docx',
  sections: [
    { key: 'productName', label: '产品名称', text: 'Test product' },
    { key: 'origin', label: '原产国', text: 'MADE IN CHINA' },
    { key: 'address', label: 'ADDRESS', text: 'ADDRESS: Test Street' },
  ],
  fullText: 'PRODUCT NAME: Test product\nMADE IN CHINA\nADDRESS: Test Street',
  missingSections: ['净含量', '警告语'],
};
const corrected = ctx.getCopywritingDisplayRecord({ netContent: '30g', copywriting: cached });
assert.equal(corrected.sections.map((section) => section.key).join(','), 'productName,netContent,origin');
assert.equal(corrected.sections[1].text, '30G/ 1.06 OZ');
assert.match(corrected.fullText, /30G\/ 1\.06 OZ/);
assert.doesNotMatch(corrected.fullText, /ADDRESS: Test Street/);
assert.equal(corrected.missingSections.join(','), '警告语');
assert.deepEqual(cached.missingSections, ['净含量', '警告语']);
assert.match(ctx.getCopywritingDisplayRecord({ copywriting: cached }).missingSections.join(','), /净含量/);
assert.equal(ctx.getCopywritingDisplayRecord({ netContent: '30g' }), null);
const translated = ctx.getCopywritingDisplayRecord({
  copywriting: { ...cached, sections: [...cached.sections, { key: 'functions', label: '24国语言功效内容', text: 'Translations present' }] },
});
assert.equal(translated.sections.some((section) => section.key === 'address'), true, 'Show the address when 24-country translations exist');
assert.match(translated.fullText, /ADDRESS: Test Street/);
const including = { key: 'netContent', label: '净含量', text: 'INCLUDING: 3 rolls and 1 pouch' };
const explicit = ctx.getCopywritingDisplayRecord({
  netContent: '30g',
  copywriting: { ...cached, sections: [...cached.sections, including], fullText: cached.fullText + '\n' + including.text },
});
assert.equal(explicit.sections.filter((section) => section.key === 'netContent').length, 1);
assert.equal(explicit.sections.find((section) => section.key === 'netContent').text, including.text);
assert.doesNotMatch(explicit.fullText, /30G/);
assert.equal(explicit.missingSections.join(','), '警告语');
console.log('Design copy net content: cached missing fields, detail fallback, and Word content precedence passed');
