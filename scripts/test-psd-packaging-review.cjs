const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const modules = ['pd-psd-review-template', 'pd-file-review'].map((name) =>
  fs.readFileSync(path.join(__dirname, '..', 'src', 'product-development', name + '.module.js'), 'utf8'));
const detail = fs.readFileSync(path.join(__dirname, '../src/core-ledger-detail.module.js'), 'utf8');
const copyValueSource = detail.slice(detail.indexOf('  function copywritingSectionCopyValue('), detail.indexOf('  function isToyCopywritingProduct('));
const eu = {
  company: 'Approved EU company',
  address: '1 Test Street\nParis, France',
  contact: 'Test contact',
  phone: '+33 100000000',
  postal_code: '75002',
};
let productCopywritingRecord = null;
const state = {
  productDevelopmentCopywriting: { content: { directions: [{ en: 'Development draft only' }] } },
  index: [
    { sku: 'SKU00069245', packageCode: 'MTL00101000', printCode: 'MTL00101004', brand: 'AMZ', name: '草本身体护理霜' },
    { sku: 'SKU00069246', packageCode: 'C07-001-0074', printCode: '', brand: 'Test', name: '第二个产品' },
  ],
};
const { reference, assess, render, highlight, unavailable, matchFilename, resolveFileReference, issue } = vm.runInNewContext([copyValueSource, ...modules].join('\n') + `
  ({
    reference: productDevelopmentPsdReviewReference,
    assess: productDevelopmentPsdReviewAssess,
    render: productDevelopmentPsdReviewCurrentHtml,
    highlight: productDevelopmentPsdReviewHighlight,
    unavailable: plmCopywritingFileReviewUnavailable,
    matchFilename: productDevelopmentPsdReviewMatchFileName,
    resolveFileReference: productDevelopmentPsdReviewResolveFileReference,
    issue: productDevelopmentPsdReviewIssue,
  })
`, {
  state,
  normalizeData: (data) => data,
  loadData: (sku) => state.index.find((item) => item.sku === sku),
  hydrateCopywritingForSku: async (sku) => ({ ...state.index.find((item) => item.sku === sku) }),
  getCopywritingDisplayRecord: () => productCopywritingRecord,
  escapeHtml: (value) => String(value).replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
  iconHtml: () => '',
  CORE_ICON_ASSETS: { check: '<svg aria-hidden="true"></svg>' },
});

const automaticMaterialMatch = matchFilename('标签（20.5x2.6cm）MTL00101004 AMZ草本身体护理霜.psd');
assert.equal(automaticMaterialMatch.sku, 'SKU00069245');
assert.equal(automaticMaterialMatch.code, 'MTL00101004');
assert.equal(automaticMaterialMatch.matchedBy, '物料编码');
assert.equal(matchFilename('纸盒 SKU00069246.psd').sku, 'SKU00069246', 'SKU filename can identify a product when material code is absent');
assert.match(matchFilename('纸盒 SKU00069246 MTL00101004.psd').error, /分别指向不同产品/);
assert.match(matchFilename('无编码标签.psd').error, /没有匹配到/);
state.index.push({ sku: 'SKU00069247', packageCode: '', printCode: 'MTL00101004', name: '重复编码产品' });
assert.match(matchFilename('标签 MTL00101004.psd').error, /多个产品/);
assert.equal(matchFilename('标签 MTL00101004 AMZ草本身体护理霜.psd').sku, 'SKU00069245', 'the filename product name disambiguates a reused material code');
assert.equal(matchFilename('标签 SKU00069245 MTL00101004.psd').sku, 'SKU00069245', 'an explicit SKU disambiguates a duplicated material code');
const toolsSource = fs.readFileSync(path.join(__dirname, '../src/core-tools-size-image.module.js'), 'utf8');
assert.match(toolsSource, /\['filereview', 'taskPlan', '文件审核'\]/);
assert.match(toolsSource, /productDevelopmentFileReviewToolPanelHtml\(\)/);

const titles = 'Firming Roll-On;Titre A;Titre B;Titre C;Titre D';
const record = {
  fileName: 'PLM-final.docx',
  sections: [
    ['productName', 'PRODUCT NAME:\nFirming Roll-On'],
    ['functions', titles],
    ['netContent', '50 mL'],
    ['ingredients', 'INGREDIENTS:\nAQUA, 1,2-HEXANEDIOL, GLYCERIN'],
    ['directions', 'Directions of Safe Use:\nMassage onto clean skin.'],
    ['warning', 'WARNINGS: Keep away from children.'],
    ['email', 'e-mail:\ncontact@example.com'],
    ['origin', 'China'],
    ['distributedBy', 'DISTRIBUTED BY: Distributor Inc.'],
    ['address', 'ADDRESS: 1 Test Street, Paris'],
    ['euRep', 'EU REP\n' + Object.values(eu).join('\n')],
  ].map(([key, text]) => ({ key, text })),
};
assert.match(unavailable(null), /获取.*PLM/);
assert.equal(unavailable(record), '');
state.copywritingChecking = true;
assert.match(unavailable(record), /正在获取/);
state.copywritingChecking = false;
state.copywritingError = 'PLM unavailable';
assert.match(unavailable(record), /重新获取/);
state.copywritingError = '';
const expected = reference(record);
assert.equal(expected.directions, 'Massage onto clean skin.');
assert.equal(reference({ ...record, sections: [] }).directions, '');
assert.match(detail, /data-action="copywriting-file-review"/);
assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../src/product-development/pd-copywriting-run.module.js'), 'utf8'), /data-action="product-development-copywriting-file-review"/);
const common = '50ML / 1.69 FL.OZ  MADE IN CHINA\nDISTRIBUTED BY:Distributor Inc.\nADDRESS:1 Test Street,Paris';
const layers = (text) => ({
  hiddenCount: 1,
  smartCount: 2,
  layers: [
    { text, name: 'Content' },
    { text: 'EU', name: 'EU', bounds: { top: 0, bottom: 10, left: 12 } },
    { text: Object.values(eu).join('\n').replace(eu.company, 'Different EU company'), name: 'EU text',
      bounds: { top: 20, left: 10 } },
    { text: 'Task note: Editorial prose for a different surface', name: 'Notes' },
  ],
});
const map = (report) => Object.fromEntries(report.rows.map((row) => [row.key, row]));
const label = assess(layers(titles + '\n' + common), '标签.psd', expected);
assert.equal(label.type, 'label');
// A heading is a row of its own, placed before the copy it introduces.
assert.deepEqual(Object.keys(map(label)), ['name', 'translations', 'net', 'origin', 'title:distributor', 'distributor', 'title:address', 'address', 'eu']);
assert.equal(map(label).name.actual, 'Firming Roll-On', 'a name strip starts with the English product name');
assert.equal(map(label)['title:distributor'].status, 'match');
assert.equal(map(label)['title:distributor'].expected, 'DISTRIBUTED BY');
assert.equal(map(label).net.status, 'match');
assert.equal(map(label).address.status, 'match');
assert.equal(map(label).eu.status, 'difference');
assert.match(map(label).eu.actual, /^Different EU company/);

const cartonText = [
  'PRODUCT NAME:', 'Firming Roll-On', 'Functions|Stray words|Fonctions:', titles,
  'INGREDIENTS:AQUA、1,2-HEXANEDIOL、GLYCERIN',
  'DIRECTIONS OF SAFE USE:Massage onto damp skin.',
  'WARNING:Keep away from children.', 'e-mail: contact@example.com', 'SHELF LIFE: 3 years', common,
].join('\n');
const carton = assess(layers(cartonText), '纸盒.psd', expected);
assert.equal(carton.type, 'carton');
assert.equal(map(carton).name.actual, 'Firming Roll-On');
assert.equal(map(carton).ingredients.status, 'match');
assert.equal(map(carton).directions.status, 'difference');
assert.equal(map(carton).warnings.status, 'match');
assert.equal(map(carton).email.status, 'match');
assert.equal(map(carton)['title:name'].status, 'match');
assert.equal(map(carton)['title:ingredients'].status, 'match');
assert.equal(map(carton)['title:ingredients'].actual, 'INGREDIENTS');
assert.equal(map(carton)['title:directions'].status, 'match', 'heading case style is not a difference');
assert.equal(map(carton)['title:warnings'].status, 'difference', 'a heading is compared with the PLM copy word for word');
assert.equal(map(carton)['title:warnings'].actual, 'WARNING');
assert.equal(map(carton)['title:warnings'].expected, 'WARNINGS');
assert.equal(map(carton).warnings.status, 'match');
assert.equal(map(carton).shelfLife.status, 'reference');
assert.equal(map(carton)['title:shelfLife'], undefined, 'no approved heading to compare with when the PLM copy lacks the block');
// A multilingual title row only exists once the PLM copy provides the approved title.
const titledRecord = { ...record, sections: [...record.sections, { key: 'functionsHeading', text: 'Functions|Funktionen|Fonctions:' }] };
assert.equal(map(carton)['title:translations'], undefined);
assert.equal(map(assess(layers(cartonText), '纸盒.psd', reference(titledRecord)))['title:translations'].actual, 'Functions|Stray words|Fonctions');
assert.equal(map(assess(layers(cartonText), '纸盒.psd', reference(titledRecord)))['title:translations'].status, 'difference');
assert.equal(map(assess(layers(cartonText), '纸盒.psd', reference(titledRecord))).translations.status, 'match');
const retyped = (from, to) => map(assess(layers(cartonText.replace(from, to)), '纸盒.psd', expected));
const uses = retyped('DIRECTIONS OF SAFE USE:', 'USES:');
assert.equal(uses.directions.actual, 'Massage onto damp skin.', 'the copy under a retyped heading is still read and compared');
assert.equal(uses['title:directions'].actual, 'USES');
assert.equal(uses['title:directions'].expected, 'Directions of Safe Use');
assert.equal(uses['title:directions'].status, 'difference');
assert.equal(retyped('INGREDIENTS:', 'INGREDIENTs:').ingredients.status, 'match');
assert.equal(retyped('INGREDIENTS:', 'INGREDIENTs:')['title:ingredients'].status, 'difference');
// A mistyped heading still introduces its copy, and the spelling is reported.
const misspelled = retyped('INGREDIENTS:AQUA、1,2-HEXANEDIOL、GLYCERIN', 'ACTIVE INGREDIENTS:AQUA\nNACTIVE INGREDIENTS:1,2-HEXANEDIOL、GLYCERIN');
assert.equal(misspelled.ingredients.status, 'match');
assert.equal(misspelled['title:inactiveIngredients'].actual, 'NACTIVE INGREDIENTS');
assert.equal(misspelled['title:inactiveIngredients'].status, 'difference');
assert.match(misspelled['title:inactiveIngredients'].note, /拼写错误/);
// A mistyped heading is reported even where the PLM copy has no block of its own.
const shelfTypo = retyped('SHELF LIFE: 3 years', 'SHELF LIIFE: 3 years');
assert.equal(shelfTypo.shelfLife.actual, '3 years');
assert.equal(shelfTypo['title:shelfLife'].status, 'difference');
assert.equal(shelfTypo['title:shelfLife'].expected, 'SHELF LIFE');
const emailWithFollowingCopy = assess(layers(cartonText.replace('e-mail: contact@example.com', 'e-mail: contact@example.com\nINCLUDING: sample set')), '纸盒.psd', expected);
assert.equal(map(emailWithFollowingCopy).email.status, 'match', 'trailing neighboring copy must not make a matching email differ');
const ingredientWithUnicodeHyphen = assess(layers(cartonText.replace('1,2-HEXANEDIOL', '1,2‑HEXANEDIOL')), '纸盒.psd', expected);
assert.equal(map(ingredientWithUnicodeHyphen).ingredients.status, 'match', 'Unicode hyphen variants are typographic equivalents');
assert.equal(map(carton).shelfLife.status, 'reference');
assert.equal(map(assess(layers(cartonText.replace('WARNING:Keep away from children.\n', '')), '纸盒.psd', expected)).warnings.status, 'unread');
assert.equal(map(assess(layers(cartonText.replace('50ML', '150ML')), '纸盒.psd', expected)).net.status, 'difference');
// Artwork is recognized by the copy it carries, whatever the file name says.
assert.equal(assess(layers(cartonText), '标签.psd', expected).type, 'label');
assert.equal(assess(layers(cartonText), '标签.psd', expected).template, '标签 · 24 语言完整版');
const bare = (text) => ({ hiddenCount: 0, smartCount: 0, layers: [{ name: 'Text', text }] });
assert.equal(assess(bare('Unregistered layout'), '标签.psd', expected).rows.length, 0);
assert.equal(assess(bare('Unregistered layout'), '标签.psd', expected).type, '');
// A representative block on its own still identifies the artwork, and asks for the copy a label
// of that kind is expected to carry.
assert.deepEqual(Object.keys(map(assess(layers('Unregistered layout'), '标签.psd', expected))), ['name', 'net', 'eu']);
assert.equal(assess({ layers: [...layers(cartonText).layers, ...label.layers] }, 'combined.psd', expected).type, 'carton');

const herbalNames = [
  'Body Care Moisture Cream', 'Körperpflege-Feuchtigkeitscreme', 'Crème Hydratante Pour Le Soin Du Corps',
  'Crema Hidratante Para El Cuidado Corporal', 'Crema Idratante Per La Cura Del Corpo', 'Kropspleje Fugtighedscreme',
  'Hydratační Krém Pro Péči O Tělo', 'Kroppsvårdsfuktkräm', 'Ενυδατική Κρέμα Περιποίησης Σώματος',
  'Vartalonhoitovoide', 'Creme Hidratante Para Cuidados Corporais', 'Lichaamsverzorgingsvochtcrème',
  'Хидратиращ Крем За Грижа За Тялото', 'Hidratantna Krema Za Njegu Tijela', 'Kehohoolduse Niisutav Kreem',
  'Testápoló Hidratáló Krém', 'Uachtar Taise Cúram Coirp', 'Ķermeņa Kopšanas Mitrinošs Krēms',
  'Kūno Priežiūros Drėkinamasis Kremas', 'Krema Idratanti Għall-Kura Tal-Ġisem',
  'Nawilżający Krem Do Pielęgnacji Ciała', 'Cremă Hidratantă Pentru Îngrijirea Corpului',
  'Hydratačný Krém Na Starostlivosť O Telo', 'Vlažilna Krema Za Nego Telesa',
].join(';');
const herbalRecord = {
  fileName: 'PLM-herbal-body-cream.docx',
  sections: [
    ['productName', 'PRODUCT NAME:\nBody Care Moisture Cream'],
    ['functions', herbalNames],
    ['netContent', '50G / 1.76 OZ'],
    ['ingredients', 'INGREDIENTS:\nAQUA、GLYCERIN、MINERAL OIL、GLYCERYL STEARATE、1,2-HEXANEDIOL、CARBOMER、TRIETHANOLAMINE、ARGININE、ALLANTOIN、ARNICA MONTANA FLOWER EXTRACT、LAVANDULA ANGUSTIFOLIA (LAVENDER) OIL、ZINGIBER OFFICINALE (GINGER) ROOT EXTRACT'],
    ['directions', 'DIRECTIONS OF SAFE USE:\nAfter cleansing and drying the skin, take an appropriate amount and apply it evenly to the body areas needing care.\nMassage gently in circular motions until absorbed. Use as needed daily. Avoid contact with the eyes and broken skin.'],
    ['warning', 'WARNING:\nPlease keep out of reach of children. Do not swallow.Please clean your hands before use to ensure the best results from the product. Discontinue use if signs of irritation or rash occur. Store in a cool and dry place.'],
    ['shelfLife', 'SHELF LIFE: 3 Years'],
    ['email', 'e-mail: zhengyingdai@gmail.com'],
    ['origin', 'China'],
  ].map(([key, text]) => ({ key, text })),
};
const herbalReference = reference(herbalRecord);
const herbalLayers = {
  layers: [
    { name: 'Product name and translations', text: 'PRODUCT NAME: Body Care Moisture Cream\nFunctions|Funktionen|Fonctions|Funciones|Funzioni|Funktioner:\n' + herbalNames },
    { name: 'Ingredients and legal copy', text: 'INGREDIENTS: AQUA,GLYCERIN,MINERAL OIL,GLYCERYL STEARATE,1,2-HEXANEDIOL,CARBOMER,TRIETHANOLAMINE,ARGININE,ALLANTOIN,ARNICA MONTANA FLOWER EXTRACT,LAVANDULA ANGUSTIFOLIA (LAVENDER) OIL,ZINGIBER OFFICINALE (GINGER) ROOT EXTRACT\n50G/ 1.76 OZ     MADE IN CHINA\tSHELF LIFE: 3 Years\nWARNING:Please keep out of reach of children. Do not swallow.Please clean your hands before use to ensure the best results from the product. Discontinue use if signs of irritation or rash occur. Store in a cool and dry place.' },
    { name: 'Directions', text: 'DIRECTIONS OF SAFE USE:\n1. After cleansing and drying the skin, take an appropriate amount and apply it evenly to the body areas needing care.\n2. Massage gently in circular motions until absorbed. Use as needed daily. Avoid contact with the eyes and broken skin.' },
    { name: 'Date and batch', text: 'MFG:12/12/2026\nEXP:12/11/2029\nBATCH NUMBER：\n20261201-01' },
  ],
  hiddenCount: 0,
  unreadableCount: 0,
  smartCount: 2,
};
const herbalLabel = assess(herbalLayers, '标签（20.5x2.6cm）MTL00101004 AMZ草本身体护理霜.psd', herbalReference);
assert.equal(assess(herbalLayers, '标签（20.5x2.6cm）MTL00101000 AMZ草本身体护理霜.psd', herbalReference).type, 'label');
assert.equal(assess(herbalLayers, 'another-sku.psd', herbalReference).type, 'label');
assert.equal(herbalLabel.type, 'label');
assert.equal(herbalLabel.template, 'AMZ 身体护理霜批次标签（20.5×2.6cm）');
assert.equal(map(herbalLabel).name.status, 'match');
assert.equal(map(herbalLabel).translations.status, 'match');
assert.equal(map(herbalLabel).net.status, 'match');
assert.equal(map(herbalLabel).ingredients.status, 'match');
assert.equal(map(herbalLabel).directions.status, 'match');
assert.equal(map(herbalLabel).warnings.status, 'match');
assert.equal(map(herbalLabel).shelfLife.status, 'match');
assert.equal(map(herbalLabel)['title:shelfLife'].status, 'match');
assert.equal(map(herbalLabel)['title:ingredients'].actual, 'INGREDIENTS');
assert.equal(map(herbalLabel)['title:directions'].status, 'match');
assert.equal(map(herbalLabel).email.status, 'unread');
assert.equal(map(herbalLabel).origin.status, 'match');
assert.equal(map(herbalLabel).mfg.actual, '12/12/2026');
assert.equal(map(herbalLabel).exp.actual, '12/11/2029');
assert.equal(map(herbalLabel).batchNumber.actual, '20261201-01');

const separateDistributor = layers(cartonText.replace(/\nDISTRIBUTED BY:[\s\S]+$/, ''));
separateDistributor.layers.push({
  name: 'Distributor panel',
  text: 'DISTRIBUTED\u00a0BY:\nOther Distributor Ltd.\nADDRESS:\n5 Other Street,\nParis',
});
const separateRows = map(assess(separateDistributor, '纸盒.psd', expected));
assert.equal(separateRows.distributor.actual, 'Other Distributor Ltd.');
assert.equal(separateRows.distributor.status, 'difference');
assert.equal(separateRows.address.actual, '5 Other Street,\nParis');
assert.equal(separateRows.address.status, 'difference');
separateDistributor.layers.push({ name: 'Another address panel', text: 'ADDRESS:\n8 Other Street' });
const conflicting = map(assess(separateDistributor, '纸盒.psd', expected));
assert.equal(conflicting.address.status, 'difference');
assert.match(conflicting.address.actual, /5 Other Street,[\s\S]*8 Other Street/);
assert.match(conflicting.address.note, /2 处内容不一致/);

// Cartons usually keep each block in a text layer of its own.
const split = assess({
  hiddenCount: 2,
  smartCount: 4,
  layers: [
    { name: 'Cover', text: '盖' },
    { name: 'Name and titles', text: 'PRODUCT NAME:\nFirming Roll-On\nFunctions|Funktionen|Fonctions:\n' + titles },
    { name: 'Ingredients', text: 'ACTIVE INGREDIENTS: AQUA\nINACTIVE INGREDIENTS: 1,2-HEXANEDIOL, GLYCERIN' },
    { name: 'Directions', text: 'DIRECTIONS OF SAFE USE:\n1. Massage onto\nclean skin.' },
    { name: 'Facts', text: '50ML/ 1.69 FL.OZ\tMADE IN CHINA\nSHELF LIFE: 3 years' },
    { name: 'Legal', text: 'WARNINGS:Keep away from children.\ne-mail: contact@example.com\n' + common.replace(/^.*\n/, '') },
  ],
}, '纸盒（4x4x13cm）.psd', expected);
assert.equal(split.type, 'carton');
assert.equal(split.template, '纸盒 · 24 语言完整版');
assert.equal(split.rows.length, 19);
assert.equal(map(split)['title:activeIngredients'].status, 'match');
assert.equal(map(split).ingredients.status, 'match');
assert.equal(map(split).directions.status, 'match', 'line wraps and list numbers are not copy differences');
assert.equal(map(split).net.status, 'match');
assert.equal(map(split).origin.status, 'match');
assert.equal(split.rows.every((row) => row.status === 'match' || row.status === 'reference'), true);

// Front artwork: net content in any common spelling, and the product name as a line of its own.
const only = (text, name = '标签.psd') => assess({ hiddenCount: 0, smartCount: 1, layers: [{ name: 'Front', text }] }, name, expected);
assert.equal(map(only('50ml')).net.status, 'match');
assert.equal(map(only('Net 50 mL / 1.69 fl. oz')).net.status, 'match');
assert.equal(map(only('NET WT. 1.69 OZ / 50 G')).net.status, 'difference', 'the PLM unit must be present with the same amount');
assert.equal(map(only('（50ML）')).net.status, 'match');
assert.equal(map(only('30 ml/ 1.01 fl. OZ')).net.status, 'difference');
assert.equal(map(only('50ML/1.69FL.0Z')).net.status, 'difference', 'a mistyped unit is reported even when the amount agrees');
assert.match(map(only('50ML/1.69FL.0Z')).net.note, /单位写法/);
assert.equal(only('24M').type, '', 'shelf life in months is not a net content');
assert.equal(only('2 IN 1').type, '');
assert.equal(only('DEEP\nWHITENING').type, '', 'a slogan has nothing to compare with');
assert.equal(issue({ type: '', rows: [], layers: [{ text: 'DEEP WHITENING' }] }), '未识别到可核对的文案字段');
assert.equal(issue({ type: '', rows: [], layers: [] }), '没有可编辑的可见文字');
assert.equal(issue(assess({ layers: [], hiddenCount: 0, smartCount: 2 }, '纸盒.psb', {}), ''), '没有可编辑的可见文字');
const front = assess({ hiddenCount: 0, smartCount: 2, layers: [
  { name: 'Brand', text: 'AMZ' },
  { name: 'Title', text: 'Firming\nRoll-On' },
  { name: 'Net', text: '8G/0.28OZ' },
] }, '标签（透明）.psd', expected);
assert.equal(front.type, 'label');
assert.equal(front.template, '标签 · 品名与净含量');
assert.equal(map(front).name.status, 'match');
assert.equal(map(front).name.actual, 'Firming Roll-On');
assert.equal(map(front).net.status, 'difference');
assert.deepEqual(Object.keys(map(front)), ['name', 'net']);

// Copy set in another language has no approved text to compare with, so it is left to a person.
const spanish = map(assess({ hiddenCount: 0, smartCount: 0, layers: [{ name: 'Texto', text: 'NOMBRE DEL PRODUCTO: Sérum Refirmante\nINGREDIENTES: AGUA, GLICERINA\n50 ML' }] }, '标签.psd', expected));
assert.equal(spanish.name.status, 'unread');
assert.match(spanish.name.note, /西班牙语/);
assert.equal(spanish.name.actual, 'Sérum Refirmante');
assert.equal(spanish.ingredients.status, 'unread');
assert.equal(spanish['title:name'], undefined);
assert.equal(spanish.net.status, 'match');
const localized = map(assess({ hiddenCount: 0, smartCount: 0, layers: [{ name: 'Nombre', text: 'NOMBRE DEL PRODUCTO: Titre A' }] }, '标签.psd', expected));
assert.equal(localized.name.status, 'match', 'a translated product name approved in the PLM copy');
assert.equal(localized.name.expected, 'Titre A');
const draft = map(assess({ layers: [...layers(cartonText).layers, { name: 'Draft', text: 'Lorem Ipsum' }], hiddenCount: 0, smartCount: 0 }, '纸盒.psd', expected));
assert.equal(draft.placeholder.status, 'difference');
assert.equal(draft.placeholder.expected, '（不应出现占位文字）');
const other = map(assess(layers('PRODUCT NAME: Firming Roll-On\nKEY INGREDIENTS: Caffeine\nSTORAGE: Keep cool'), '标签.psd', expected));
assert.equal(other.other.status, 'reference');
assert.equal(other.other.actual, 'KEY INGREDIENTS\nSTORAGE');

const html = render({ report: carton, field: 'directions', filter: 'review', raw: false });
assert.match(html, /设计端 PLM 文案/);
assert.match(html, /PSD 图层原文/);
assert.match(html, /<mark>clean<\/mark>/);
assert.match(html, /<mark>damp<\/mark>/);
assert.doesNotMatch(html, /Editorial prose|Stray words|Development draft only/);
assert.doesNotMatch(html, /class="pfh-psd-pass"/);
assert.match(render({ report: carton, field: 'title:warnings', filter: 'all', raw: false }), /<h4>警示语标题<\/h4>[\s\S]*逐字核对/);
assert.match(render({ report: carton, field: 'title:warnings', filter: 'all', raw: false }), /<mark>WARNING<\/mark>/);
assert.match(render({ report: carton, field: 'title:warnings', filter: 'all', raw: false }), /<mark>WARNINGS<\/mark>/);
assert.match(render({ report: { ...carton, templateId: '' }, field: '', filter: 'all', raw: false }), /识别版面 · 纸盒 · 24 语言完整版/);
assert.match(render({ report: herbalLabel, field: '', filter: 'all', raw: false }), /已登记模板 · AMZ 身体护理霜批次标签/);
assert.match(render({ report: { layers: [{ name: 'Front', text: 'DEEP WHITENING' }], hiddenCount: 0, smartCount: 3, unreadableCount: 0, type: '' }, field: '', filter: 'review', raw: false }), /版面待确认[\s\S]*可核对的字段[\s\S]*查看图层原文/);
assert.match(render({ report: { layers: [], hiddenCount: 0, smartCount: 3, unreadableCount: 0, type: '' }, field: '', filter: 'review', raw: false }), /版面待确认[\s\S]*没有读到可编辑的可见文字[\s\S]*智能对象/);
// PSB large documents are accepted wherever a PSD is.
assert.match(modules[1], /accept="\.psd,\.psb,image\/vnd\.adobe\.photoshop"/);
assert.match(modules[1], /仅支持 PSD\/PSB。/);
assert.match(modules[1], /file\.report \? \(file\.report\.type \? '有问题' : '待确认'\)/);
assert.doesNotMatch(modules[1], /\\\.psd\$/);
assert.doesNotMatch(highlight('<script>', '<img>').join(''), /<(script|img)>/);
const summary = (rows, filter = 'review') => render({ report: { ...label, rows }, field: '', filter, raw: false });
const matches = label.rows.filter(({ status }) => status === 'match');
const onlyExtracted = { ...matches[0], status: 'reference' };
const passed = summary([matches[1], onlyExtracted]);
assert.match(passed, /class="pfh-psd-pass"/);
assert.match(passed, /已核对一致 1 项 · 仅提取 1 项/);
assert.match(summary(matches, 'all'), /class="pfh-psd-pass"/);
assert.match(summary([onlyExtracted]), /暂无可核对字段/);
assert.doesNotMatch(summary([onlyExtracted]), /class="pfh-psd-pass"/);
productCopywritingRecord = record;
resolveFileReference('标签（20.5x2.6cm）SKU00069245 MTL00101004 AMZ草本身体护理霜.psd').then((resolved) => {
  assert.equal(resolved.sku, 'SKU00069245');
  assert.equal(resolved.productName, 'AMZ 草本身体护理霜');
  assert.equal(resolved.copywritingFileName, 'PLM-final.docx');
  assert.equal(resolved.materialCode, 'MTL00101004');
  console.log('PSD product auto-match, batch tool entry, PLM reference resolution, and existing field checks verified');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
