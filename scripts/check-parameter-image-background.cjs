const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../src/parameter-image.module.js'), 'utf8');
function extract(name) {
  const start = source.indexOf('    function ' + name + '(');
  assert(start >= 0, name);
  for (let end = source.indexOf('}', start); end >= 0; end = source.indexOf('}', end + 1)) {
    const candidate = source.slice(start, end + 1);
    try { new vm.Script('(' + candidate + ')'); return candidate; } catch (_) {}
  }
  throw new Error(name);
}
const sandbox = vm.createContext({ sizeText: String, inchText: (value) => (value / 2.54).toFixed(2), number: Number, applyParameterImageWatermark() {} });
for (const name of [
  'removeConnectedWhiteBackground', 'dimensionLabel', 'dimensionLayoutBox', 'dimensionOverlapArea',
  'chooseDimensionPlacement', 'editorDimensionGeometry', 'isParameterPngFile', 'fitSource', 'line',
  'rectWidthEdges', 'horizontalDimensionPlacement', 'drawHorizontalDimension', 'drawPairedHorizontalDimensions',
  'drawAngledDimension', 'drawVerticalDimension', 'cartonHeightSide', 'mapRect', 'mapPoint',
  'drawTopologyDimensions', 'axisValue', 'cartonTopologyHeightEdge', 'manualPathCenter', 'outwardNormalSign',
  'completeManualPath', 'drawProductModule', 'baseCanvas', 'generateProductImage', 'generateEnglishImage',
  'drawBrandHeader', 'drawFittedMultilineText', 'fitText', 'wrapCanvasText',
]) vm.runInContext(extract(name), sandbox);
const pixels = new Uint8ClampedArray(20 * 20 * 4).fill(255);
for (let y = 5; y < 15; y++) for (let x = 5; x < 15; x++) {
  if (x === 5 || x === 14 || y === 5 || y === 14) pixels.set([220, 220, 220, 255], (y * 20 + x) * 4);
}
assert.equal(sandbox.removeConnectedWhiteBackground(pixels, 20, 20), 300);
assert.equal(pixels[(10 * 20 + 10) * 4 + 3], 255, 'enclosed white packaging stays opaque');
assert.equal(pixels[3], 0, 'frame-connected white is removed');
assert.equal(pixels[(5 * 20 + 5) * 4 + 3], 255, 'low contrast carton edge is retained');
for (const name of ['a.jpg', 'a.JPEG', 'a.webp', 'a.png']) assert(sandbox.isParameterPngFile({ name }));
assert(!sandbox.isParameterPngFile({ name: 'a.svg', type: 'image/svg+xml' }));
const ctx = { save() {}, restore() {}, measureText: () => ({ width: 280 }) };
const diagonalStroke = sandbox.dimensionLayoutBox(10, 0, { x: 500, y: 500 }, { x: 0, y: 0 }, { x: 100, y: 100 }).lineBox;
assert.equal(sandbox.dimensionOverlapArea(diagonalStroke, { left: 5, top: 75, right: 20, bottom: 90 }), 0, 'Empty corners of a diagonal line bounding box must not trigger avoidance');
assert(sandbox.dimensionOverlapArea(diagonalStroke, { left: 45, top: 45, right: 55, bottom: 55 }) > 0, 'A real line crossing remains an obstacle');
const parallelStroke = sandbox.dimensionLayoutBox(10, 0, { x: 500, y: 500 }, { x: 0, y: 60 }, { x: 40, y: 100 }).lineBox;
assert.equal(sandbox.dimensionOverlapArea(diagonalStroke, parallelStroke), 0, 'Overlapping line bounding boxes must not displace parallel, separated lines');
const clearPlacement = sandbox.chooseDimensionPlacement(ctx, { x: 600, y: 1200 }, { x: 800, y: 1200 }, 4, -1, { avoidBoxes: [{ left: 900, top: 400, right: 1050, bottom: 1100 }], bounds: { left: 30, top: 30, right: 1570, bottom: 1530 } });
assert.equal(clearPlacement.lineOffset, 36, 'Unobstructed dimension retains its standard offset');
assert.equal(clearPlacement.tangentShift, 0, 'Unobstructed label remains centered above its line');
const cartonBounds = { left: 470, top: 230, right: 842, bottom: 1305, strokePadding: 3 };
const topDepth = sandbox.chooseDimensionPlacement(ctx, { x: 470, y: 255 }, { x: 550, y: 230 }, 4, -1, { avoidBoxes: [cartonBounds], bounds: { left: 30, top: 30, right: 1570, bottom: 1530 } });
assert.equal(topDepth.lineOffset, 36, 'Short top depth line stays close to the carton when the bounding-box corner is empty');
assert.equal(topDepth.tangentShift, 0, 'Short top depth label stays centered when it clears its line');
assert.equal(topDepth.textAngle, 0, 'Short top depth label stays horizontal');
assert(sandbox.dimensionOverlapArea(diagonalStroke, { left: 45, top: 45, right: 55, bottom: 55, strokePadding: 3 }) > 0, 'Product collision still detects a real crossing');
for (const slope of [-10, -5, -2, 2, 5, 10]) {
  const almostHorizontal = sandbox.chooseDimensionPlacement(ctx, { x: 550, y: 1300 }, { x: 840, y: 1300 + slope }, 4, 1, { avoidBoxes: [], bounds: { left: 30, top: 30, right: 1570, bottom: 1530 } });
  assert.equal(almostHorizontal.lineOffset, 36, 'Slightly tilted line retains its original position');
  assert.equal(almostHorizontal.tangentShift, 0, 'Slightly tilted label must not avoid its own line');
}
const geometry = sandbox.editorDimensionGeometry(ctx, { x: 400, y: 100 }, { x: 400, y: 1100 }, 13.2, 1, {}, 1);
assert.equal(geometry.angle, -Math.PI / 2, 'left height text faces the product');
const obstacles = [{ left: 400, top: 200, right: 700, bottom: 1000 }, { left: 720, top: 200, right: 1100, bottom: 1040 }];
const placement = sandbox.chooseDimensionPlacement(ctx, { x: 675, y: 1000 }, { x: 720, y: 960 }, 4.6, 1, { avoidBoxes: obstacles.slice(), bounds: { left: 30, top: 30, right: 1570, bottom: 1530 } });
assert.equal(placement.textAngle, 0, 'short depth dimension can use horizontal text');
for (const rect of obstacles) {
  assert.equal(sandbox.dimensionOverlapArea(placement.box.textBox, rect), 0, 'text avoids products');
  assert.equal(sandbox.dimensionOverlapArea(placement.box.lineBox, rect), 0, 'line avoids products');
}
const fit = sandbox.fitSource(null, { sourceWidth: 3000, sourceHeight: 3000, box: { left: 400, top: 600, right: 1000, bottom: 2400 }, product: { left: 1100, top: 900, right: 2000, bottom: 2400 } }, { x: 380, y: 230, width: 840, height: 1080 });
assert.equal(fit.scale, .525, 'white source margins do not shrink the product');

function recordCanvas() {
  let state = { x: 0, y: 0, angle: 0 };
  let start;
  const stack = [], labels = [], strokes = [];
  return {
    labels, strokes, font: '42px Arial',
    save() { stack.push({ state: { ...state }, font: this.font, lineWidth: this.lineWidth }); },
    restore() { const saved = stack.pop(); state = saved.state; this.font = saved.font; this.lineWidth = saved.lineWidth; },
    translate(x, y) { state.x += x; state.y += y; },
    rotate(angle) { state.angle += angle; },
    fillText(label, x, y) { labels.push({ label, x: x + state.x, y: y + state.y, angle: state.angle, size: Number(this.font.match(/(\d+)px/)[1]) }); },
    measureText(label) { return { width: label.length * .52 * Number(this.font.match(/(\d+)px/)[1]) }; },
    moveTo(x, y) { start = { x, y }; },
    lineTo(x, y) { strokes.push({ start, end: { x, y }, width: this.lineWidth }); },
    fillRect() {}, strokeRect() {}, setLineDash() {}, drawImage() {}, beginPath() {}, stroke() {}, rect() {}, clip() {},
  };
}

const box = { left: 0, top: 0, right: 380, bottom: 380, width: 380, height: 380 };
const product = { left: 380, top: 97, right: 840, bottom: 377, width: 460, height: 280 };
const analysis = { box, product, sourceWidth: 840, sourceHeight: 380 };
const session = { frontIsLength: true, fields: { englishName: 'Repair Balm', packageLength: 6.5, packageHeight: 6.5, productLength: 6, productHeight: 6 } };
let rendered;
sandbox.context = {};
sandbox.document = {
  createElement() {
    rendered = recordCanvas();
    return { getContext: () => rendered, toDataURL: () => '' };
  },
};
for (const [generate, area, size, scale] of [
  [sandbox.generateProductImage, { x: 380, y: 230, width: 840, height: 1080 }, 42, 1],
  [sandbox.generateEnglishImage, { x: 960, y: 300, width: 470, height: 1040 }, 30, .72],
]) {
  generate({}, analysis, session, {}, null);
  const mappedBox = sandbox.mapRect(box, sandbox.fitSource(null, analysis, area));
  const mappedProduct = sandbox.mapRect(product, sandbox.fitSource(null, analysis, area));
  const widths = rendered.labels.filter(({ label, angle }) => label.endsWith('inch') && angle === 0);
  assert.deepEqual(widths.map(({ label }) => label), ['6.5cm/2.56inch', '6cm/2.36inch']);
  assert(widths.every((label) => label.size === size), 'export uses the intended size for dimension labels');
  assert(Math.abs(widths[0].y - (mappedBox.bottom + 82 * scale)) < 1e-8, 'carton width sits close below the carton');
  assert(Math.abs(widths[1].y - (mappedProduct.top - 82 * scale)) < 1e-8, `product width sits close above the product (${widths[1].y} vs ${mappedProduct.top})`);
  const ruler = rendered.strokes.find(({ start, end }) => start.y === end.y && start.y < mappedProduct.top && end.x - start.x >= mappedProduct.width - 12 * scale - 1e-8);
  assert.equal(ruler.width, 3.5 * scale, 'stroke scales with the dimension labels');
  const tick = rendered.strokes.find(({ start, end }) => start.x === ruler.start.x && end.x === ruler.start.x && Math.abs((start.y + end.y) / 2 - ruler.start.y) < 1e-8);
  assert(Math.abs(Math.abs(tick.end.y - tick.start.y) - 32 * scale) < 1e-8, 'tick scales with the stroke');
}

const crowded = recordCanvas();
const layout = { avoidBoxes: [], bounds: { left: 30, top: 365, right: 1570, bottom: 1530 } };
const crowdedCarton = { left: 400, top: 500, right: 760, bottom: 830 };
const crowdedProduct = { left: 800, top: 400, right: 1100, bottom: 800 };
sandbox.drawPairedHorizontalDimensions(crowded, sandbox.rectWidthEdges(crowdedCarton), 6.5, crowdedProduct, 6, layout);
assert.equal(crowded.labels[0].y, crowdedCarton.top - 82, 'the carton moves up to leave the bottom for the product');
assert.equal(crowded.labels[1].y, crowdedProduct.bottom + 82, 'use the bottom when the upper label has no room');
assert.equal(layout.avoidBoxes.length, 4, 'only the chosen labels and rulers occupy layout space');

const frontCorners = [{ x: 5, y: 0 }, { x: 375, y: 0 }, { x: 375, y: 380 }, { x: 5, y: 380 }];
sandbox.generateProductImage({}, { ...analysis, transparentTopology: { sideFace: 'none', frontAxis: 'boxDepth', frontCorners } }, {
  ...session, topologyApplied: true, fields: { ...session.fields, packageWidth: 5.5 },
});
const topologyWidths = rendered.labels.filter(({ label, angle }) => label.endsWith('inch') && angle === 0);
assert.deepEqual(topologyWidths.map(({ label }) => label), ['5.5cm/2.17inch', '6cm/2.36inch'], 'paired widths preserve the topology axis assignment');
assert(topologyWidths[0].y > topologyWidths[1].y, 'topology widths also sit on opposite sides');
console.log('Parameter white background, input formats, facing direction and collision placement checks passed');
module.exports = { extract, source };
