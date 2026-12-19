const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../outputs/plm-material-summary.user.js'), 'utf8');
const helperStart = source.indexOf('  function setSizeImagePreviewIndex(');
const helperEnd = source.indexOf('\n  function getSizeImageDefaultBatchNumber', helperStart);
assert(helperStart >= 0 && helperEnd > helperStart, 'preview selection helper is present');
const helperSource = source.slice(helperStart, helperEnd);

function makeElement(attributes = {}) {
  const values = { ...attributes };
  const classes = new Set();
  return {
    attributes: values,
    classList: {
      toggle(name, enabled) {
        if (enabled) classes.add(name);
        else classes.delete(name);
      },
      contains(name) { return classes.has(name); },
    },
    style: {},
    disabled: false,
    textContent: '',
    getAttribute(name) { return Object.prototype.hasOwnProperty.call(values, name) ? values[name] : null; },
    setAttribute(name, value) { values[name] = String(value); },
    removeAttribute(name) { delete values[name]; },
    querySelector(selector) { return this.children && this.children[selector] || null; },
  };
}

const thumbs = [
  makeElement({ 'data-size-image-preview-label': '纸盒', 'data-size-image-preview-alt': 'SKU1 纸盒尺寸图', 'data-size-image-preview-no-shelf-life-anchor': 'true' }),
  makeElement({ 'data-size-image-preview-label': '标签 10×4.5cm', 'data-size-image-preview-alt': 'SKU1 标签尺寸图' }),
  makeElement({ 'data-size-image-preview-label': '印刷 8×5cm', 'data-size-image-preview-alt': 'SKU1 印刷尺寸图' }),
];
thumbs.forEach((thumb, index) => {
  thumb.children = { img: makeElement() };
  thumb.children.img.setAttribute('src', 'data:image/png;base64,preview' + index);
});
const mainImage = makeElement();
const controls = makeElement();
const controlsToggle = makeElement({ 'aria-expanded': 'true' });
const canvas = makeElement();
canvas.children = { '.pfh-size-image-main-preview': mainImage };
canvas.querySelector = (selector) => canvas.children[selector] || null;
const workspace = makeElement();
workspace.querySelector = (selector) => ({
  '.pfh-size-image-preview-canvas': canvas,
  '.pfh-size-image-controls': controls,
  '[data-action=\"size-image-controls-toggle\"]': controlsToggle,
}[selector] || null);
workspace.querySelectorAll = (selector) => selector === '.pfh-size-image-thumbnail' ? thumbs : [];
const panel = { querySelector: (selector) => selector === '.pfh-size-image-workspace' ? workspace : null };
const session = {};
const context = vm.createContext({
  getActiveSizeImageData: () => ({ sku: 'SKU1' }),
  ensureSizeImageSession: () => session,
});
vm.runInContext(helperSource, context);

assert.equal(context.setSizeImagePreviewIndex(panel, 1), true);
assert.equal(session.previewIndex, 1);
assert.equal(mainImage.getAttribute('src'), 'data:image/png;base64,preview1');
assert.equal(mainImage.getAttribute('alt'), 'SKU1 标签尺寸图');
assert.equal(mainImage.getAttribute('data-no-shelf-life-anchor'), null);
assert.equal(thumbs[0].classList.contains('is-active'), false);
assert.equal(thumbs[1].classList.contains('is-active'), true);
assert.equal(thumbs[1].getAttribute('aria-pressed'), 'true');

assert.equal(context.setSizeImagePreviewIndex(panel, 99), true, 'out-of-range selection clamps to the last preview');
assert.equal(session.previewIndex, 2);

assert.equal(context.setSizeImagePreviewIndex(panel, 0), true);
assert.equal(mainImage.getAttribute('data-no-shelf-life-anchor'), 'true');
assert.equal(mainImage.style.cursor, 'crosshair');
assert.equal(mainImage.getAttribute('title'), '点击纸盒图中虚线框位置，重新点击可更改');
assert.equal(context.setSizeImagePreviewIndex(panel, Number.NaN), false);

assert.equal(context.setSizeImageControlsCollapsed(panel, true), true);
assert.equal(session.controlsCollapsed, true);
assert.equal(controls.getAttribute('aria-hidden'), 'true');
assert.equal(controls.getAttribute('inert'), '');
assert.equal(controls.classList.contains('is-collapsed'), true);
assert.equal(controlsToggle.getAttribute('aria-expanded'), 'false');
assert.equal(controlsToggle.getAttribute('aria-label'), '展开编辑栏');
assert(controlsToggle.innerHTML.includes('m13 8 4 4-4 4'), 'collapsed toggle points back toward the open panel');

assert.equal(context.setSizeImageControlsCollapsed(panel, false), true);
assert.equal(session.controlsCollapsed, false);
assert.equal(controls.getAttribute('aria-hidden'), null);
assert.equal(controls.getAttribute('inert'), null);
assert.equal(controls.classList.contains('is-collapsed'), false);
assert.equal(controlsToggle.getAttribute('aria-expanded'), 'true');
assert.equal(controlsToggle.getAttribute('aria-label'), '收起编辑栏');
assert(controlsToggle.innerHTML.includes('m17 8-4 4 4 4'), 'expanded toggle points toward the collapsed panel');

assert(source.includes('data-action=\"size-image-preview-select\"'), 'thumbnail buttons expose delegated selection actions');
assert(!source.includes('data-action=\"size-image-preview-step\"'), 'all previews stay available without page-turn controls');
assert(source.includes('data-action=\"size-image-controls-toggle\"'), 'the editor column remains reachable through its card toggle');
assert(source.includes('function setSizeImagePreviewIndex('), 'the rendered image can be changed without a full rerender');
assert(source.includes('function setSizeImageControlsCollapsed('), 'the editor column can collapse without rerendering');
assert(source.includes('function sizeImageControlsToggleIconHtml('), 'the collapse control uses panel icons');
assert(source.includes('class="pfh-size-image-canvas-save" data-action="size-image-save-all"'), 'the save action is rendered as a canvas control');
assert(source.includes('controlsToggle + saveButton + barcodeWarning'), 'save and persistent barcode warning stay on the canvas');
assert(source.includes('processSizeImageFiles(imageFiles, { collapseControlsOnPaste: true })'), 'pasting a dieline requests an automatic collapse');
assert(source.includes('generated && session && options && options.collapseControlsOnPaste'), 'the editor collapses after successful image generation');
const barcodeCheckStart = source.indexOf('  function queueSizeImageBarcodeCheck(');
const barcodeCheckEnd = source.indexOf('\n  function getLabelBatchNoteText', barcodeCheckStart);
const barcodeCheckSource = source.slice(barcodeCheckStart, barcodeCheckEnd);
assert(barcodeCheckSource.includes('if (mismatches.length) {\n          session.barcodeCheckWarning = warning;'), 'only a positively identified barcode mismatch becomes persistent');
const workspaceCss = fs.readFileSync(path.join(__dirname, '../cloudflare/plm-cloud-backup/ui-src/modules/size-image-workspace.css'), 'utf8');
const controlsCss = workspaceCss.match(/\.pfh-size-image-controls \{([\s\S]*?)\n\}/);
assert(controlsCss && controlsCss[1].includes('transition: transform .48s cubic-bezier(.22,.78,.22,1);'), 'the entire card folds as one unit');
assert(controlsCss && !/transition:[^;]*(width|opacity)/.test(controlsCss[1]), 'card width and opacity do not animate');
assert(controlsCss && controlsCss[1].includes('background: rgba(255,255,255,.18);'), 'the visible surface stays on the animated outer card');
assert(workspaceCss.includes('.pfh-size-image-controls.is-collapsed {\n  transform: scaleX(0);'), 'the whole card collapses without changing its layout width');
assert(workspaceCss.includes('.pfh-size-image-controls-card {\n  width: 100%;'), 'the text stays at full sidebar width while the whole card collapses');
assert(workspaceCss.includes('.pfh-size-image-controls.is-collapsed .pfh-size-image-controls-card {\n  visibility: hidden;'), 'only the content hides while the card surface folds');
assert(workspaceCss.includes('transition: visibility 0s linear .48s;'), 'the text appears after the card finishes opening');
assert(workspaceCss.includes('flex-wrap: wrap;'), 'all preview thumbnails can fit in the single canvas');
assert(workspaceCss.includes('.pfh-size-image-scroll {\n  display: flex;\n  flex-direction: column;\n  overflow: hidden;'), 'the page uses the available viewport without an outer scroll');
assert(workspaceCss.includes('height: auto;\n  min-height: 0;\n  flex: 1 1 0;'), 'the canvas shrinks to the remaining page height');
assert(workspaceCss.includes('.pfh-size-image-canvas-save {\n  position: absolute;'), 'the save control is overlaid on the canvas');
assert(workspaceCss.includes('--pfh-size-image-controls-padding: 42px 13px 13px;'), 'the editor content starts closer to the top');
assert(workspaceCss.includes('--pfh-size-image-control-inset: 22px;'), 'canvas controls have comfortable card insets');
const shadowDeclarations = workspaceCss.match(/(?:^|\n)\s*box-shadow\s*:\s*[^;]+/g) || [];
assert(shadowDeclarations.every((value) => /:\s*none\s*$/.test(value)), 'the size image page has no box shadows');
assert(!/\n\s*filter\s*:\s*drop-shadow\(/.test(workspaceCss), 'the preview image has no drop shadow');
console.log('PASS: one-page previews, card-only collapse motion and carton anchor behavior.');
