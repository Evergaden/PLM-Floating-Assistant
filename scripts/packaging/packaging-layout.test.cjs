const assert = require('node:assert/strict');
const test = require('node:test');
const { identifyArtwork, extractDimensions, panelGeometry, guidePanels } = require('./packaging-layout.cjs');
const { buildCartonLayout, buildPodLabel, isPodLabel, selectPackagingTemplates, packagingProofJob } = require('../../product-asset-workbench-tauri/src/packaging/proof-plan.mjs');
const { fieldsFromLayer } = require('./copy-style.cjs');

test('separates archive artwork from reference images and keeps multiple dimension pairs', () => {
  assert.deepEqual(identifyArtwork('SKU00000001/03 纸盒标签/纸盒（4.1x4.1x10.5cm）.psd'), {
    kind: 'carton', isArchived: true,
  });
  assert.equal(identifyArtwork('SKU00000001/纸盒效果图.psd').kind, 'reference');
  assert.deepEqual(extractDimensions('标签（41x105mm）与（4×6cm）.psd'), [[4.1, 10.5], [4, 6]]);
});

function cartonRow(withFolds = true) {
  const dimensions = [[4.1, 4.1, 10.5]];
  const guides = [0, 150, 1335, 1380, 2610, 3840, 5070, 5220]
    .filter(px => withFolds || px !== 1380)
    .map(px => ({ axis: 'x', px }))
    .concat([0, 600, 1740, 1785, 1830, 4980, 5070, 6210, 6810].map(px => ({ axis: 'y', px })));
  const row = {
    kind: 'carton', sku: 'SKU00000001', materials: ['MTL00000001'], path: 'example.psd',
    isArchived: true, colorMode: 4, canvasCm: [17.4, 22.7], canvasPx: [5220, 6810], dpi: [762, 762], guides,
    geometry: panelGeometry('carton', dimensions, [17.4, 22.7], guides),
    layers: [
      { index: 3, kind: 'smart-object', visible: true, faceName: 'front', boundsCm: [4.6, 6.1, 8.7, 16.6] },
      { kind: 'text', visible: true, fields: ['directions'], boundsCm: [9.42, 6.417, 12.09, 9.837] },
      { kind: 'text', visible: false, fields: ['origin'], boundsCm: [9.42, 6.417, 12.09, 9.837] },
      { kind: 'pixel', visible: true, boundsCm: [0, 0, 17.4, 22.7] },
    ],
  };
  row.geometry.bodyPanels = guidePanels(row);
  return row;
}

test('keeps actual guide geometry separate from a matching canvas formula', () => {
  const row = cartonRow();
  assert.deepEqual(row.geometry.bodyPanels[1], {
    number: 2, boundsCm: [4.6, 6.1, 8.7, 16.6], fields: [], namedFaces: ['front'],
    panelArtwork: [{ sourceLayerIndex: 3, kind: 'smart-object', faceName: 'front' }],
  });
  assert.deepEqual(row.geometry.bodyPanels[2].fields, ['directions']);
  assert.equal(row.layers[3].panel, undefined);
  const missingFold = cartonRow(false);
  assert.equal(missingFold.geometry.carton.formulaCanvasFits, true);
  assert.equal(missingFold.geometry.bodyPanels, null);
});

test('uses the matched finalized carton and only reserves a side for art when the user supplies it', () => {
  const row = {
    kind: 'carton', sku: 'SKU00000001', materials: ['MTL00000001'], reference: 'example.psd',
    sizeCm: [4.1, 4.1, 10.5], canvasPx: [5220, 6810], canvasCm: [17.4, 22.7], dpi: 762, guides: [],
    front: [4.6, 6.1, 8.7, 16.6], side: [0.5, 6.1, 4.6, 16.6], back: [12.8, 6.1, 16.9, 16.6], copySide: [8.7, 6.1, 12.8, 16.6],
  };
  const product = {
    sku: row.sku, packageCode: row.materials[0], packageNums: [4.1, 4.1, 10.5],
    copywriting: { sections: [
      { key: 'ingredients', text: 'INGREDIENTS: Test' },
      { key: 'directions', text: 'DIRECTIONS: Test' },
      { key: 'euRep', text: 'EU REP Test' },
    ] },
  };
  assert.deepEqual(selectPackagingTemplates({ templates: [row, { ...row, reference: 'zzz.psd' }] }, product, 'carton'), [row]);
  assert.deepEqual(selectPackagingTemplates({ templates: [row] }, { ...product, sku: 'SKU00000002', packageCode: '' }, 'carton'), [row]);
  const different = { ...row, front: row.copySide, reference: 'alt.psd' };
  assert.equal(selectPackagingTemplates({ templates: [row, different] }, product, 'carton').length, 2);
  const noSide = packagingProofJob(row, product, 'front.png', null);
  const withSide = packagingProofJob(row, product, 'front.png', 'side.png');
  assert.deepEqual(noSide.frontBoundsPx, [1380, 1830, 2610, 4980]);
  assert.deepEqual(withSide.sideBoundsPx, [150, 1830, 1380, 4980]);
  assert.equal(noSide.blocks.length, 3);
  assert.equal(withSide.blocks.length, 2);
  assert.match(withSide.blocks[1].text, /EU REP Test/);
});

test('requires a multilingual carton layout and preserves the finalized net-content wording', () => {
  const row = {
    kind: 'carton', sku: 'SKU00000001', materials: ['MTL00000001'], reference: 'single-language.psd',
    sizeCm: [3.2, 3.2, 10.5], canvasPx: [4140, 6270], canvasCm: [13.8, 20.9], dpi: 762, guides: [],
    front: [3.7, 5, 6.9, 15.5], side: [0.5, 5, 3.7, 15.5], back: [10.1, 5, 13.3, 15.5], copySide: [6.9, 5, 10.1, 15.5],
  };
  const product = {
    sku: 'SKU00000002', packageCode: 'MTL00000002', packageNums: row.sizeCm,
    copywriting: { sections: [
      { key: 'functionsHeading', label: '24国语言功效标题', text: 'Functions|Funktionen:' },
      { key: 'functions', label: '24国语言功效内容', text: 'Serum;Serum' },
      { key: 'netContent', label: '净含量', text: '30ML/ 1 FL.OZ' },
    ] },
  };
  const multilingual = {
    ...row, reference: 'multilingual.psd',
    copySlots: [{
      fields: [{ key: 'functionsHeading' }, { key: 'functions' }, { key: 'netContent' }],
      boundsCm: row.back,
      type: { pointSize: 4, lineRatio: 1, alignment: 'left' },
    }],
  };
  assert.deepEqual(selectPackagingTemplates({ templates: [row, multilingual] }, product, 'carton'), [multilingual]);
  assert.throws(() => packagingProofJob(row, product, 'front.png', null), /24 国文案/);
  const proof = packagingProofJob(multilingual, product, 'front.png', null);
  assert.equal(proof.blocks[0].text, 'FUNCTIONS|Funktionen:\nSerum;Serum\n30ML/ 1 FL.OZ');
  assert.deepEqual(proof.omittedFields, []);
});

test('recalculates the panel geometry without an archive or copy snapshot', () => {
  const product = { sku: 'SKU00071306', packageNums: [4.1, 4.1, 9.5], hasInnerCard: true };
  const proof = packagingProofJob(buildCartonLayout(product), product, 'front.png', null);
  assert.equal(proof.sourceReference, null);
  assert.equal(proof.layoutSource, 'dimensions');
  assert.deepEqual(proof.canvasPx, [5220, 6510]);
  assert.deepEqual(proof.frontBoundsPx, [1380, 1830, 2610, 4680]);
  assert.deepEqual(proof.autoCopy.sections, []);
  assert.equal(proof.reservedFields.length, 2);
  const rectangular = buildCartonLayout({ ...product, packageNums: [5.5, 3.5, 13] });
  assert.deepEqual(rectangular.canvasPx, [5700, 7200]);
  assert.deepEqual(rectangular.front, [4, 5.5, 9.5, 18.5]);
  assert.deepEqual(rectangular.side, [0.5, 5.5, 4, 18.5]);
  assert.equal(buildCartonLayout({ packageNums: [4.1, 0, 9.5] }), null);
});

test('builds POD label fields and marks in non-overlapping regions for the current SKU', () => {
  const product = {
    sku: 'SKU00071468', printCode: 'MTL00104387',
    copywriting: { sections: [
      { key: 'productName', text: 'PRODUCT NAME: Body Cream' },
      { key: 'functions', text: 'Body Cream; Crème pour le corps' },
      { key: 'netContent', text: '50G/ 1.76 OZ' },
      { key: 'directions', text: 'DIRECTIONS OF SAFE USE: Apply evenly.' },
    ] },
  };
  assert.equal(isPodLabel(product), true);
  assert.equal(isPodLabel({ ...product, printCode: '' }), false);
  const job = packagingProofJob(buildPodLabel(product), product, 'front.png', null);
  assert.deepEqual(job.canvasPx, [6150, 780]);
  assert.equal(job.layoutSource, 'pod');
  assert.deepEqual(job.podMarks, {
    sku: product.sku, batchFrame: [5581, 122, 6038, 344], barcodeFrame: [5032, 407, 6104, 735],
  });
  assert.equal(job.blocks.length, 3);
  assert.equal(job.blocks[1].text, '50G/ 1.76 OZ');
  for (const block of job.blocks) {
    const [left, top, right, bottom] = block.boundsPx;
    for (const [x1, y1, x2, y2] of [job.podMarks.batchFrame, job.podMarks.barcodeFrame]) {
      assert.ok(right <= x1 || x2 <= left || bottom <= y1 || y2 <= top);
    }
  }
});

test('keeps label physical dimensions and uses its own copy fields and representative slots', () => {
  const item = {
    kind: 'label', sku: 'SKU00000001', materials: ['MTL00000002'], reference: 'label.psd',
    sizeCm: [10, 6], canvasCm: [9, 5.8], canvasPx: [2700, 1740], dpi: 762, guides: [],
    front: [0, 0, 3.7, 5.8], labelCopy: [4, 0.2, 8.8, 3], labelFields: ['origin'],
    labelRepresentatives: [{ key: 'euRep', boundsCm: [4, 3.2, 5.5, 5.5] }],
  };
  const product = {
    sku: 'SKU00000009', printCode: 'MTL00000002', packageNums: [4, 4, 5],
    copywriting: { sections: [
      { key: 'origin', text: 'MADE IN CHINA' }, { key: 'euRep', text: 'EU REP Test' },
      { key: 'ingredients', text: 'Only belongs on carton' },
    ] },
  };
  assert.deepEqual(selectPackagingTemplates({ templates: [item] }, product, 'label'), [item]);
  const proof = packagingProofJob(item, product, 'label-front.png', null);
  assert.deepEqual(proof.canvasPx, [2700, 1740]);
  assert.deepEqual(proof.blocks.map(block => block.text), ['MADE IN CHINA', 'EU REP Test']);
  assert.throws(() => packagingProofJob(item, product, 'label-front.png', 'side.png'), /没有独立侧面/);
});

test('keeps archived banner placement, inline headings and bold styles without old product text', () => {
  const fields = fieldsFromLayer('PRODUCT NAME:\nOld\nINGREDIENTS:Old formula\n\nWARNING: Old warning');
  const row = {
    kind: 'carton', reference: 'archived.psd', canvasCm: [17, 22], canvasPx: [5100, 6600], dpi: 762, guides: [],
    sizeCm: [4, 4, 10], front: [4.5, 6, 8.5, 16], side: [0.5, 6, 4.5, 16],
    back: [12.5, 6, 16.5, 16], copySide: [8.5, 6, 12.5, 16],
    copySlots: [{
      fields, boundsCm: [12.8, 6.3, 16.2, 13], type: { pointSize: 3.95, lineRatio: 1, alignment: 'left' },
    }, {
      fields: [{ key: 'directionsMultilingual' }], boundsCm: [9, 7, 12, 10], type: { pointSize: 3.88, lineRatio: 1, alignment: 'left' },
    }],
  };
  const product = {
    sku: 'SKU00000001', copywriting: { sections: [
      { key: 'productName', text: 'Product name:\nNew name' },
      { key: 'ingredients', text: 'Ingredients:\nAQUA, GLYCERIN' },
      { key: 'warning', text: 'Warning:\nUse as directed.' },
    ] },
  };
  const proof = packagingProofJob(row, product, 'front.png', null);
  assert.equal(proof.layoutSource, 'archived');
  assert.equal(proof.blocks.length, 1);
  assert.equal(proof.blocks[0].text, 'PRODUCT NAME:\nNew name\nINGREDIENTS:AQUA, GLYCERIN\n\nWARNING: Use as directed.');
  assert.deepEqual(proof.blocks[0].boundsPx, [3840, 1890, 4860, 3900]);
  assert.deepEqual(proof.blocks[0].runs.filter(run => run.bold).map(run => run.text), ['PRODUCT NAME:', 'INGREDIENTS:', 'WARNING:']);
  assert.equal(proof.blocks[0].startPt, 3.95);
  assert.equal(proof.reservedFields.length, 1);
});
