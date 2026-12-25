const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('src/core-tools-size-image.module.js', 'utf8');
const config = fs.readFileSync('src/core-config.module.js', 'utf8');
const events = fs.readFileSync('src/core-events.module.js', 'utf8');
const home = fs.readFileSync('src/core-ledger-detail.module.js', 'utf8');
const take = (text, start, end) => text.slice(text.indexOf(start), text.indexOf(end, text.indexOf(start)));

const groups = vm.runInNewContext(take(config, 'const HOME_FEATURE_DEFINITIONS', '  const DEFAULT_THEME_ID') + '\nnormalizeHomeFeatureGroups({common:["upload"],more:["detail"]})');
assert.equal(groups.common.includes('freeSizeImage'), true);
assert.equal(groups.more.includes('detail'), true);
assert.match(home, /entry\.id === 'freeSizeImage'[\s\S]*?entry\.disabled = !isFeatureAccessGranted\('size-image'\)/);
assert.match(events, /action === 'home-size-image' \|\| action === 'home-free-size-image'[\s\S]*?if \(isNoPermissionPreviewActive\(\) && !isFeatureAccessGranted\('size-image'\)\)[\s\S]*?openSizeImageTrialPreview\(actionTarget, action\)/);

const values = { sku: '', packageSizeText: '2×3×4cm', flatSizeText: '10×2cm', flatKind: 'label', packageTitle: '纸盒', flatTitle: '标签' };
const panel = { querySelector(selector) {
  const key = selector.match(/data-size-image-custom-key="([^"]+)"/)?.[1];
  return key ? { value: values[key] || '', checked: true } : null;
} };
let regenerated = 0;
const state = { sizeImageFreeMode: true, sizeImageCustomData: null, sizeImageSessions: {}, view: 'sizeImage' };
const context = vm.createContext({ state, ensurePanel: () => panel, normalizeData: (x) => x,
  getSizeImageDefaultBatchNumber: () => '',
  getSizeImageSpec: (x) => x.packageSizeText ? { length: 2, width: 3, height: 4 } : null,
  getLabelSizeImageSpecs: (x) => x.printSizeText ? [{ key: x.printSizeText, kind: x.sizeImageCustomFlatKind }] : [],
  isPrintedBagPackageDimensionData: () => false, expandPanel: () => {}, renderShell: () => {}, showToast: () => {},
  regenerateCurrentSizeImages: () => { regenerated += 1; } });
vm.runInContext(take(source, '  function readSizeImageCustomField(', '  function sizeImageViewHtml(') + '\n' + take(source, '  function ensureSizeImageSession(', '  function sizeImagePendingMatchHtml('), context);
context.saveSizeImageCustomConfig();
assert.equal(state.sizeImageCustomData.sizeImageNoSku, true);
assert.equal(state.sizeImageCustomData.sku, '__PFH_FREE_SIZE__');
assert.equal(state.sizeImageCustomData.sizeImageFreeSku, '');
assert.equal(regenerated, 0);
let session = state.sizeImageSessions.__PFH_FREE_SIZE__;
session.cartonFile = { name: 'box.png' };
session.flatFiles['10×2cm'] = { name: 'label.png' };
session.cartonResultDataUrl = 'old-result';
session.flatResults['10×2cm'] = { dataUrl: 'old-result' };
values.packageSizeText = '3×3×5cm';
values.flatSizeText = '11×2cm';
values.sku = 'SKU123';
context.saveSizeImageCustomConfig();
session = state.sizeImageSessions.__PFH_FREE_SIZE__;
assert.equal(state.sizeImageCustomData.sizeImageFreeSku, 'SKU123');
assert.equal(session.cartonFile.name, 'box.png');
assert.equal(session.flatFiles['11×2cm'].name, 'label.png');
assert.equal(session.cartonResultDataUrl, undefined);
assert.equal(Object.keys(session.flatResults).length, 0);
assert.equal(regenerated, 1);

// The standalone workflow updates the existing workspace without the modal,
// retains imported artwork and remarks, and never keeps an old preview.
const freeStatus = { textContent: '' };
const freePreview = { style: {} };
const freePanel = { querySelector(selector) {
  if (selector === '[data-size-free-status]') return freeStatus;
  if (selector === '.pfh-size-image-preview-grid') return freePreview;
  return null;
}, querySelectorAll: () => [] };
const freeState = { sizeImageFreeMode: true, sizeImageSessions: {}, sizeImageCustomDraft: { flatKind: 'label', packageSizeText: '', flatSizeText: '' } };
let freeRegenerated = 0;
const free = vm.createContext({ state: freeState, normalizeData: (x) => x, ensurePanel: () => freePanel,
  getSizeImageDefaultBatchNumber: () => '',
  getSizeImageSpec: (data) => /^\d+×\d+×\d+$/.test(data.packageSizeText) ? {} : null,
  getLabelSizeImageSpecs: (data) => /^\d+×\d+$/.test(data.printSizeText) ? [{ key: data.printSizeText, kind: data.sizeImageCustomFlatKind, width: 10, height: 2 }] : [],
  renderShell: () => {}, regenerateCurrentSizeImages: () => { freeRegenerated += 1; } });
vm.runInContext(take(source, '  function createFreeSizeImageData(', '  function sizeImageViewHtml(') + '\n' + take(source, '  function ensureSizeImageSession(', '  function sizeImagePendingMatchHtml('), free);
freeState.sizeImageCustomData = free.createFreeSizeImageData(freeState.sizeImageCustomDraft);
freeState.sizeImageCustomDraft.packageSizeText = '2×3×4';
freeState.sizeImageCustomDraft.flatSizeText = '10×2';
free.applyFreeSizeImageDraft();
const freeSession = freeState.sizeImageSessions.__PFH_FREE_SIZE__;
freeSession.cartonFile = { name: 'carton.png' };
freeSession.flatFiles['10×2'] = { name: 'label.png' };
freeSession.labelRemarkTexts['10×2'] = '透明';
freeSession.cartonResultDataUrl = 'old-carton';
freeSession.flatResults['10×2'] = { dataUrl: 'old-label' };
freeState.sizeImageCustomDraft.flatSizeText = '11×2';
free.applyFreeSizeImageDraft();
assert.equal(freeSession.cartonFile.name, 'carton.png');
assert.equal(freeSession.flatFiles['11×2'].name, 'label.png');
assert.equal(freeSession.labelRemarkTexts['11×2'], '透明');
assert.equal(freeSession.cartonResultDataUrl, '');
assert.equal(Object.keys(freeSession.flatResults).length, 0);
assert.equal(freeRegenerated, 1);
freeState.sizeImageCustomDraft.flatSizeText = 'invalid';
free.applyFreeSizeImageDraft();
assert.equal(freeState.sizeImageFreeDirty, true);
assert.equal(freeState.sizeImageCustomData.printSizeText, '11×2');
assert.match(freeStatus.textContent, /宽 × 高/);
assert.equal(freePreview.style.display, 'none');
assert.equal(freeRegenerated, 1);
assert.match(source, /state\.sizeImageFreeMode \? freeFields/);
assert.match(source, /state\.sizeImageFreeMode \? '' : sizeImageCustomModalHtml\(\)/);
console.log('free size image access and edit checks passed');
