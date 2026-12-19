const assert = require('node:assert/strict');
const test = require('node:test');
const { identifyArtwork, extractDimensions, panelGeometry, guidePanels } = require('./packaging-layout.cjs');
const { chooseCarton, buildCartonJob } = require('../create-packaging-proof.cjs');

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
  const row = cartonRow();
  const product = {
    sku: row.sku, packageCode: row.materials[0], packageNums: [4.1, 4.1, 10.5],
    copywriting: { sections: [
      { key: 'ingredients', text: 'INGREDIENTS: Test' },
      { key: 'directions', text: 'DIRECTIONS: Test' },
      { key: 'euRep', text: 'EU REP Test' },
    ] },
  };
  assert.equal(chooseCarton([{ ...row, isArchived: false }, row], product), row);
  assert.equal(chooseCarton([row], { ...product, sku: 'SKU00000002', packageCode: '' }), row);
  assert.equal(chooseCarton([row, { ...row, path: 'zzz.psd' }], product), row);
  const different = { ...row, geometry: { ...row.geometry, bodyPanels: row.geometry.bodyPanels.map((panel, index) => ({
    ...panel, namedFaces: index === 2 ? ['front'] : [],
  })) } };
  assert.throws(() => chooseCarton([row, different], product), /single verified/);
  const noSide = buildCartonJob(row, product, 'front.png', null, 'proofs');
  const withSide = buildCartonJob(row, product, 'front.png', 'side.png', 'proofs');
  assert.deepEqual(noSide.frontBoundsPx, [1380, 1830, 2610, 4980]);
  assert.deepEqual(withSide.sideBoundsPx, [150, 1830, 1380, 4980]);
  assert.equal(noSide.blocks.length, 3);
  assert.equal(withSide.blocks.length, 2);
  assert.match(withSide.blocks[1].text, /EU REP Test/);
});
