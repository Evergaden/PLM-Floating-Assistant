const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../outputs/plm-material-summary.user.js'), 'utf8');
function extract(name, async = false) {
  const from = source.indexOf('  ' + (async ? 'async ' : '') + 'function ' + name + '(');
  assert(from >= 0, name);
  const end = source.indexOf('\n  }', from) + 4;
  return source.slice(from, end);
}
function makePixelCanvas(width, height) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const context = {
    drawImage(image, _x, _y, targetWidth, targetHeight) {
      for (let y = 0; y < targetHeight; y += 1) {
        const sourceY = Math.min(image.height - 1, Math.floor(y * image.height / targetHeight));
        for (let x = 0; x < targetWidth; x += 1) {
          const sourceX = Math.min(image.width - 1, Math.floor(x * image.width / targetWidth));
          const sourceOffset = (sourceY * image.width + sourceX) * 4;
          const targetOffset = (y * width + x) * 4;
          pixels[targetOffset + 3] = image.data[sourceOffset + 3];
        }
      }
    },
    getImageData() { return { data: pixels }; },
  };
  return { getContext: () => context };
}
function createCartonFixture(topPanelIndex, bottomPanelIndex, opening = '') {
  const spec = { length: 4, width: 2, height: 6, extraWidths: [] };
  const bodyWidths = [spec.width, spec.length, spec.width, spec.length];
  const scale = 20;
  const margin = 24;
  const bodyLeft = margin;
  const bodyTop = margin + spec.width * scale;
  const bodyWidth = bodyWidths.reduce((sum, value) => sum + value, 0) * scale;
  const bodyHeight = spec.height * scale;
  const image = {
    width: bodyWidth + margin * 2,
    height: bodyTop + bodyHeight + spec.width * scale + margin,
    data: null,
  };
  image.data = new Uint8ClampedArray(image.width * image.height * 4);
  const fillRect = (x, y, width, height) => {
    for (let row = y; row < y + height; row += 1) {
      for (let column = x; column < x + width; column += 1) image.data[(row * image.width + column) * 4 + 3] = 255;
    }
  };
  const clearRect = (x, y, width, height) => {
    for (let row = y; row < y + height; row += 1) {
      for (let column = x; column < x + width; column += 1) image.data[(row * image.width + column) * 4 + 3] = 0;
    }
  };
  const panelOffset = (index) => bodyWidths.slice(0, index).reduce((sum, value) => sum + value, 0);
  fillRect(bodyLeft, bodyTop, bodyWidth, bodyHeight);
  fillRect(bodyLeft + panelOffset(topPanelIndex) * scale, bodyTop - spec.width * scale, spec.length * scale, spec.width * scale);
  fillRect(bodyLeft + panelOffset(bottomPanelIndex) * scale, bodyTop + bodyHeight, spec.length * scale, spec.width * scale);
  const frontPanelLeft = bodyLeft + panelOffset(1) * scale;
  if (opening === 'window') clearRect(frontPanelLeft + 12, bodyTop + 30, 56, 48);
  if (opening === 'missing-panel') clearRect(frontPanelLeft, bodyTop, spec.length * scale, bodyHeight);
  return { image, spec, bodyWidths, panelOffset };
}
const file = { name: 'carton<&.png' };
const session = { pendingLabelMatches: [{ id: 'pending1', file, cartonError: 'shape <mismatch>' }] };
const calls = [];
let value = 'carton';
const context = vm.createContext({
  state: {}, PANEL_ID: 'panel',
  getActiveSizeImageSku: () => 'SKU1', ensureSizeImageSession: () => session,
  document: { getElementById: () => ({ querySelector: () => ({ value }) }) },
  cssEscape: (text) => text,
  escapeHtml: (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
  formatSizeImageNumber: (number) => String(number), showToast: () => {},
  processSizeImageFile: async (...args) => calls.push(args),
});
vm.runInContext(extract('getFrontBackSizeImageSpecs') + '\n' + extract('sizeImagePendingMatchHtml') + '\n' + extract('confirmPendingSizeImageMatch', true), context);
(async () => {
  const specs = [{ key: 'flat-0', kind: 'label', width: 10, height: 4.3 }];
  const html = context.sizeImagePendingMatchHtml(session, { length: 3.8, width: 3.8, height: 11 }, specs);
  assert(html.includes('<option value="">请选择类型与尺寸</option><option value="carton">纸盒 3.8 × 3.8 × 11 cm</option>'));
  assert(html.includes('value="label:flat-0"'));
  assert(html.includes('shape &lt;mismatch>'));
  assert(!html.includes('carton<&'));
  assert(!context.sizeImagePendingMatchHtml(session, null, specs).includes('value="carton"'));
  await context.confirmPendingSizeImageMatch('pending1');
  assert.equal(calls.at(-1)[1], 'carton');
  value = 'label:flat-0'; await context.confirmPendingSizeImageMatch('pending1');
  assert.equal(calls.at(-1)[1], 'label:flat-0');
  value = 'flat-0'; await context.confirmPendingSizeImageMatch('pending1');
  assert.equal(calls.at(-1)[1], 'label:flat-0', 'old select values remain compatible');
  const count = calls.length;
  value = ''; await context.confirmPendingSizeImageMatch('pending1');
  assert.equal(calls.length, count, 'do not silently select the first label');
  value = 'carton'; context.state.sizeImageBusySku = 'SKU1';
  await context.confirmPendingSizeImageMatch('pending1');
  assert.equal(calls.length, count);

  const layoutContext = vm.createContext({});
  vm.runInContext(extract('getFrontBackSizeImageSpecs') + '\n' + extract('supportsFrontBackLabelLayout') + '\n' + extract('isFrontBackLabelLayout'), layoutContext);
  const singleLabelSpec = [{ key: 'flat-0', kind: 'label', width: 3.5, height: 3.5, printedBag: false }];
  assert.equal(layoutContext.supportsFrontBackLabelLayout(singleLabelSpec), true, 'one label size supports two uploaded faces');
  assert.equal(layoutContext.supportsFrontBackLabelLayout([{ ...singleLabelSpec[0], kind: 'print' }]), true, 'one print size can also pair two faces');
  assert.equal(layoutContext.isFrontBackLabelLayout({ labelLayout: 'front-back' }, singleLabelSpec), true);
  assert.equal(layoutContext.supportsFrontBackLabelLayout([singleLabelSpec[0], singleLabelSpec[0], singleLabelSpec[0]]), false);
  const circleContext = vm.createContext({});
  vm.runInContext(extract('isCircularSizeImageLabel') + '\n' + extract('traceSizeImageCirclePath') + '\n' + extract('sizeImageTitleForCircularContour'), circleContext);
  assert.equal(circleContext.isCircularSizeImageLabel({ kind: 'label', width: 5, height: 5 }, true), false, 'square dimensions alone do not imply a circular contour');
  assert.equal(circleContext.isCircularSizeImageLabel({ kind: 'label', width: 5, height: 5 }, true, { circularContour: true }), true, 'a detected circular alpha outline uses a circular contour');
  assert.equal(circleContext.isCircularSizeImageLabel({ kind: 'label', width: 5, height: 5 }, true, { circularContour: false }), false, 'a square alpha outline takes precedence over equal dimensions');
  assert.equal(circleContext.isCircularSizeImageLabel({ kind: 'label', width: 5, height: 5, labelText: '圆形标签' }, true), true, 'explicit round label metadata remains supported');
  assert.equal(circleContext.isCircularSizeImageLabel({ kind: 'label', width: 5, height: 6.5 }, true, { circularContour: true }), false, 'rectangular labels retain rounded corners');
  assert.equal(circleContext.isCircularSizeImageLabel({ kind: 'label', width: 5, height: 5 }, false, { circularContour: true }), false, 'disabled round-arc setting keeps square labels square');
  assert.equal(circleContext.isCircularSizeImageLabel({ kind: 'print', width: 5, height: 5 }, true, { circularContour: true }), false, 'print panels are never treated as circular labels');
  assert.equal(circleContext.sizeImageTitleForCircularContour('标签（圆弧）', { circularContour: false }, true), '标签（圆弧）');
  assert.equal(circleContext.sizeImageTitleForCircularContour('标签（圆弧）', { circularContour: true }, true), '标签（异形）');
  const circlePath = [];
  circleContext.traceSizeImageCirclePath({
    moveTo: (...args) => circlePath.push(['moveTo', ...args]),
    arc: (...args) => circlePath.push(['arc', ...args]),
  }, 10, 20, 100, 100);
  assert.deepEqual(circlePath[1], ['arc', 60, 70, 50, 0, Math.PI * 2], 'circle path follows the label diameter');
  assert(source.includes('const circularLabel = isCircularSizeImageLabel(spec, includeRoundArc, geometry);'), 'label rendering follows the detected outline instead of dimensions');
  const circleArcs = [];
  let rectangleCount = 0;
  const labelCanvasContext = {
    scale() {}, save() {}, restore() {}, fillRect() {}, fillText() {}, measureText: () => ({ width: 30 }),
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, clip() {}, drawImage() {}, stroke() {},
    arc: (...args) => circleArcs.push(args), rect: () => { rectangleCount += 1; }, strokeRect: () => { rectangleCount += 1; },
    translate() {}, rotate() {}, setLineDash() {}, quadraticCurveTo() {},
  };
  const labelRendererContext = vm.createContext({
    SIZE_IMAGE_BASE_RESOLUTION: 3000, SIZE_IMAGE_EXPORT_RESOLUTIONS: [3000],
    createSizeImageCanvas: (width, height) => ({ width, height, getContext: () => labelCanvasContext }),
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    formatSizeImageNumber: (value) => String(value), getSizeImageTitle: () => '标签',
    isDoubleSidedPrintedBagSizeImage: () => false, drawSizeImageLine: () => {},
    exportSizeImageCanvas: () => 'rendered',
  });
  vm.runInContext([
    extract('isCircularSizeImageLabel'), extract('traceSizeImageCirclePath'), extract('generateLabelSizeImageJpeg'),
  ].join('\n'), labelRendererContext);
  const circularSpec = { kind: 'label', width: 5, height: 5 };
  const circularGeometry = { panelCount: 1, rotated: false, cropX: 0, cropY: 0, cropWidth: 350, cropHeight: 350, circularContour: true };
  assert.equal(labelRendererContext.generateLabelSizeImageJpeg({}, circularGeometry, circularSpec, {}, false, true, false, '', { outputResolution: 3000 }), 'rendered');
  assert.equal(circleArcs.length, 2, 'circular artwork clip and outline are both round');
  assert.equal(rectangleCount, 0, 'circular labels do not receive a square outline');
  const pairedDraws = [];
  const compositeDraws = [];
  let pairedCanvasCount = 0;
  const pairedContext = vm.createContext({
    SIZE_IMAGE_BASE_RESOLUTION: 3000, SIZE_IMAGE_EXPORT_RESOLUTIONS: [3000, 4500, 6000],
    SIZE_IMAGE_FRONT_BACK_GEOMETRY_CACHE: new WeakMap(),
    URL: { createObjectURL: (file) => 'blob:' + file.name, revokeObjectURL() {} },
    createSizeImageCanvas: (width, height) => {
      const canvasIndex = pairedCanvasCount++;
      return {
        width, height,
        getContext: () => ({
          fillRect() {}, clearRect() {}, setTransform() {},
          drawImage(...args) { if (canvasIndex === 0) compositeDraws.push(args); },
          getImageData(_x, _y, scanWidth, scanHeight) {
            const data = new Uint8ClampedArray(scanWidth * scanHeight * 4);
            data.fill(255);
            for (const [x, y] of [[100, 100], [900, 900]]) {
              const offset = (y * scanWidth + x) * 4;
              data[offset] = data[offset + 1] = data[offset + 2] = 0;
            }
            return { data };
          },
        }),
      };
    },
    isFrontBackLabelLayout: (session, specs) => session.labelLayout === 'front-back' && specs.length === 1,
    loadSizeImageSource: async (url) => ({ url, naturalWidth: 350, naturalHeight: 350 }),
    analyzeLabelSizeImageGeometry: (_image, spec) => ({ specKey: spec.key }),
    getSizeImageSpec: () => null, detectSizeImageBarcode: () => false,
    isTransparentSizeImageLabel: () => false,
    generateLabelSizeImageJpeg: (_image, _geometry, spec, _data, _remark, _arc, _batch, _custom, options) => {
      pairedDraws.push({ key: spec.key, offset: options.panelOffsetX, offsetY: options.panelOffsetY, scale: options.panelScale, shared: options.sharedCanvas, skipWatermark: options.skipTraceWatermark });
    },
    exportSizeImageCanvas: (canvas) => canvas.width + 'x' + canvas.height,
  });
  vm.runInContext(extract('getFrontBackSizeImageSpecs') + '\n' + extract('getSizeImageContentBounds') + '\n' + extract('generateFrontBackLabelSizeImageJpeg', true), pairedContext);
  const pairedOutput = await pairedContext.generateFrontBackLabelSizeImageJpeg(singleLabelSpec, {}, {
    labelLayout: 'front-back', flatFiles: {},
    frontBackLabelFiles: { front: { name: 'front.png' }, back: { name: 'back.png' } },
    includeRemark: true, includeRoundArc: true, includeBatchNumber: true, labelRemarkTexts: {},
  }, { outputResolution: 3000 });
  assert.equal(pairedOutput, '3000x3000', 'one dimension exports a square canvas');
  assert.equal(compositeDraws.length, 2, 'both label faces are placed on the output canvas');
  assert(Math.abs(compositeDraws[0][5] - 120) < 1, 'left panel keeps a narrow outer margin');
  assert(Math.abs(compositeDraws[1][5] - compositeDraws[0][5] - compositeDraws[0][7] - 75) < 1, 'the center gap stays narrow');
  assert(Math.abs(compositeDraws[1][5] + compositeDraws[1][7] - 2880) < 1, 'right panel keeps a narrow outer margin');
  assert(pairedDraws.every((item) => item.key === 'flat-0' && item.scale === 1 && item.offset === 0 && item.offsetY === 0 && item.shared && item.skipWatermark));
  assert(source.includes('context.scale(panelScale, panelScale);'), 'shared label panels preserve their aspect ratio while scaling down');

  const geometryContext = vm.createContext({ createSizeImageCanvas: makePixelCanvas, formatSizeImageNumber: (value) => String(value) });
  vm.runInContext(['getSizeImageSourceDimensions', 'getCartonBodyWidths', 'matchFlatSizeImageRatio', 'hasCircularSizeImageAlphaContour', 'analyzeLabelSizeImageGeometry', 'analyzeSizeImageGeometry'].map((name) => extract(name)).join('\n'), geometryContext);
  const makeLabelFixture = (circular, squareInset = 0) => {
    const size = 160;
    const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const insideSquare = x >= squareInset && y >= squareInset && x < size - squareInset && y < size - squareInset;
        if (circular
          ? (x - (size - 1) / 2) ** 2 + (y - (size - 1) / 2) ** 2 <= (size / 2 - 1) ** 2
          : insideSquare) data[(y * size + x) * 4 + 3] = 255;
      }
    }
    return { width: size, height: size, data };
  };
  const opaqueSquareLabelGeometry = geometryContext.analyzeLabelSizeImageGeometry(makeLabelFixture(false), { kind: 'label', width: 11, height: 11 });
  const squareLabelGeometry = geometryContext.analyzeLabelSizeImageGeometry(makeLabelFixture(false, 8), { kind: 'label', width: 11, height: 11 });
  const circleLabelGeometry = geometryContext.analyzeLabelSizeImageGeometry(makeLabelFixture(true), { kind: 'label', width: 11, height: 11 });
  assert.equal(opaqueSquareLabelGeometry.circularContour, null, 'an opaque square is not guessed to be round');
  assert.equal(squareLabelGeometry.circularContour, false, 'transparent square corners preserve a square label outline');
  assert.equal(circleLabelGeometry.circularContour, true, 'transparent circular edges are detected as a round outline');
  assert.throws(() => geometryContext.analyzeLabelSizeImageGeometry(makeLabelFixture(false), { kind: 'print', width: 13.1, height: 13.6 }), /PLM 印刷尺寸 13\.1 × 13\.6 cm/,
    'print ratio mismatch names the print material instead of a label');
  assert.throws(() => geometryContext.analyzeLabelSizeImageGeometry(makeLabelFixture(false), { kind: 'label', width: 13.1, height: 13.6 }), /PLM 标签尺寸 13\.1 × 13\.6 cm/,
    'label ratio mismatch continues to name the label material');
  const rendererContext = vm.createContext({
    SIZE_IMAGE_BASE_RESOLUTION: 3000,
    SIZE_IMAGE_EXPORT_RESOLUTIONS: [3000, 4500, 6000],
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    formatSizeImageNumber: (value) => String(value),
    getSizeImageTitle: () => '纸盒尺寸图',
    drawSizeImageLine: () => {},
    cartonBottomLabelPositions: () => [0, 0],
    exportSizeImageCanvas: (canvas) => canvas,
    getSizeImageSourceDimensions: (image) => ({ width: image.width, height: image.height }),
    getCartonBodyWidths: (spec) => [spec.width, spec.length, spec.width, spec.length].concat(spec.extraWidths || []),
  });
  let renderedCanvas = null;
  rendererContext.createSizeImageCanvas = () => {
    let currentRects = [];
    const output = { clipRects: [], outlinePaths: [] };
    const path = [];
    const drawing = {
      beginPath() { currentRects = []; path.length = 0; },
      rect(x, y, width, height) { currentRects.push({ x, y, width, height }); },
      clip() { output.clipRects.push(currentRects.slice()); },
      moveTo(x, y) { path.push({ type: 'move', x, y }); },
      lineTo(x, y) { path.push({ type: 'line', x, y }); },
      closePath() { output.outlinePaths.push(path.slice()); },
      save() {}, restore() {}, scale() {}, fillRect() {}, fillText() {}, drawImage() {}, stroke() {}, translate() {}, rotate() {},
    };
    renderedCanvas = { width: 3000, height: 3000, output, getContext: () => drawing };
    return renderedCanvas;
  };
  vm.runInContext(['getCartonBodyWidths', 'traceCartonSizeImageOutline', 'generateSizeImageJpeg'].map((name) => extract(name)).join('\n'), rendererContext);
  for (const [label, topPanelIndex, bottomPanelIndex] of [
    ['standard opposite panels', 1, 3],
    ['both flaps on second panel', 1, 1],
    ['both flaps on fourth panel', 3, 3],
    ['reversed opposite panels', 3, 1],
  ]) {
    const fixture = createCartonFixture(topPanelIndex, bottomPanelIndex);
    const geometry = geometryContext.analyzeSizeImageGeometry(fixture.image, fixture.spec);
    assert.equal(geometry.topPanelIndex, topPanelIndex, label + ' top flap panel');
    assert.equal(geometry.bottomPanelIndex, bottomPanelIndex, label + ' bottom flap panel');
    rendererContext.generateSizeImageJpeg(fixture.image, geometry, fixture.spec, {}, true, false, '', { returnCanvas: true });
    const clipRects = renderedCanvas.output.clipRects[0];
    assert.equal(clipRects.length, 3, label + ' clips two flaps and body');
    const scale = clipRects[1].width / fixture.bodyWidths.reduce((sum, value) => sum + value, 0);
    assert(Math.abs((clipRects[0].x - clipRects[1].x) / scale - fixture.panelOffset(topPanelIndex)) < 0.01, label + ' top flap crop');
    assert(Math.abs((clipRects[2].x - clipRects[1].x) / scale - fixture.panelOffset(bottomPanelIndex)) < 0.01, label + ' bottom flap crop');
    const outline = renderedCanvas.output.outlinePaths[0];
    assert(outline.some((point) => point.type === 'line' && point.x === clipRects[0].x && point.y === clipRects[0].y), label + ' top flap outline');
    assert(outline.some((point) => point.type === 'line' && point.x === clipRects[2].x + clipRects[2].width && point.y === clipRects[2].y + clipRects[2].height), label + ' bottom flap outline');
    if (topPanelIndex === bottomPanelIndex) assert.equal(clipRects[0].x, clipRects[2].x, label + ' keeps both flaps aligned on the same panel');
  }
  const windowFixture = createCartonFixture(1, 3, 'window');
  const windowGeometry = geometryContext.analyzeSizeImageGeometry(windowFixture.image, windowFixture.spec);
  assert.equal(windowGeometry.windowed, true, 'recognizes an enclosed transparent window in a front panel');
  assert(Math.abs(windowGeometry.pixelsPerCmX - windowGeometry.pixelsPerCmY) / windowGeometry.pixelsPerCmX < .045,
    'windowed carton uses its full outer body dimensions');
  const missingPanelFixture = createCartonFixture(1, 3, 'missing-panel');
  assert.throws(() => geometryContext.analyzeSizeImageGeometry(missingPanelFixture.image, missingPanelFixture.spec),
    /\u7eb8\u76d2\u4e3b\u4f53\u900f\u660e\u8f6e\u5ed3\u4e0d\u5b8c\u6574/, 'does not treat a missing panel as an open window');
  const workerContext = vm.createContext({ sizeImageWorkerSource: '' });
  [
    'clamp', 'trimNumber', 'formatSizeImageNumber', 'createSizeImageCanvas', 'drawImageTraceWatermark', 'drawNoShelfLifeCallout',
    'exportSizeImageCanvas', 'getSizeImageSourceDimensions', 'getCartonBodyWidths', 'drawSizeImageLine',
    'isDoubleSidedPrintedBagSizeImage', 'drawSizeImageContained', 'drawPrintedBagSealDimension',
    'isCircularSizeImageLabel', 'sizeImageTitleForCircularContour', 'hasCircularSizeImageAlphaContour', 'traceSizeImageCirclePath',
    'traceSizeImageRoundedRect', 'traceCartonSizeImageOutline', 'matchFlatSizeImageRatio',
    'analyzeSizeImageGeometry', 'analyzeLabelSizeImageGeometry', 'hasSizeImageBarcodePixels',
    'detectSizeImageBarcode', 'getLabelBatchNoteText', 'cartonBottomLabelPositions',
    'generateSizeImageJpeg', 'generateLabelSizeImageJpeg',
  ].forEach((name) => { workerContext[name] = function workerStub() {}; });
  const workerGeneratorStart = source.indexOf('  function getSizeImageWorkerSource() {');
  const workerGeneratorEnd = source.indexOf('\n  function sizeImageBlobToDataUrl(', workerGeneratorStart);
  assert(workerGeneratorStart >= 0 && workerGeneratorEnd > workerGeneratorStart, 'worker generator boundaries');
  vm.runInContext([
    'getSizeImageSourceDimensions', 'getCartonBodyWidths', 'traceCartonSizeImageOutline',
    'analyzeSizeImageGeometry', 'generateSizeImageJpeg',
  ].map((name) => extract(name)).join('\n') + '\n' + source.slice(workerGeneratorStart, workerGeneratorEnd), workerContext);
  const workerSource = workerContext.getSizeImageWorkerSource();
  assert(source.includes('纸盒轮廓识别失败：'), 'automatic flat-size errors preserve the carton geometry failure context');
  assert(source.includes("spec && spec.kind === 'print' ? '\\u5370\\u5237' : '\\u6807\\u7b7e'"), 'flat ratio errors select print or label terminology by material kind');
  assert(workerSource.includes('topPanelIndex: useIrregularContour ? null : flapPair.top.panelIndex'), 'worker detects the top flap panel while allowing irregular contours');
  assert(workerSource.includes('bottomPanelIndex: useIrregularContour ? null : flapPair.bottom.panelIndex'), 'worker detects the bottom flap panel while allowing irregular contours');
  assert(workerSource.includes('windowed: windowRects.length > 0'), 'worker carries the open-window classification');
  assert(workerSource.includes('panelOffset(topPanelIndex)'), 'worker clips the detected top flap panel');
  assert(workerSource.includes('panelOffset(bottomPanelIndex)'), 'worker clips the detected bottom flap panel');
  new vm.Script(workerSource);

  const imagePath = process.argv[2];
  if (imagePath) {
    const { createCanvas, loadImage } = require(process.env.PLM_CANVAS_MODULE || '@napi-rs/canvas');
    const geometryContext = vm.createContext({ createSizeImageCanvas: createCanvas });
    for (const name of ['getSizeImageSourceDimensions', 'getCartonBodyWidths', 'analyzeSizeImageGeometry']) vm.runInContext(extract(name), geometryContext);
    const image = await loadImage(imagePath);
    const spec = { length: 3.8, width: 3.8, height: 11, extraWidths: [] };
    const geometry = geometryContext.analyzeSizeImageGeometry(image, spec);
    assert(Math.abs(geometry.pixelsPerCmX - geometry.pixelsPerCmY) / geometry.pixelsPerCmX < .045);
    console.log('Attached transparent carton passes geometry check at 3.8 x 3.8 x 11 cm.');
  }
  console.log('PASS: carton/label routing plus same/opposite-side flap detection, crop and outline geometry.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
