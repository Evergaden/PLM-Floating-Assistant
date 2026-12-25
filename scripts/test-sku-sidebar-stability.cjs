const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { parseHTML } = require(process.env.PLM_DOM_MODULE || '../tmp/sku-render-check/node_modules/linkedom');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const source = read('src/core-panel-views.module.js');
const extract = (text, first, next) => text.slice(text.indexOf(first), text.indexOf(next, text.indexOf(first)));
const { document } = parseHTML('<html><body><div id="panel"><aside class="pfh-list"></aside></div></body></html>');
const panel = document.getElementById('panel');
const list = panel.querySelector('.pfh-list');
let setups = 0;
const context = vm.createContext({ document, state: { view: 'detail', skuSortMenuOpen: false },
  ensurePanel: () => panel, isWorkspaceSkuView: () => false,
  scheduleSkuDimensionBackfill: () => {},
  setupSkuViewFusion: () => { setups++; }, syncWorkspaceSkuSelection() {}, renderSkuFilterModal() {}, syncSkuImageColorControls() {},
});
vm.runInContext(extract(source, '  function renderSkuList(', '  function isUploadSkuPickerMode('), context);
const card = (sku, name = sku, url = sku + '.jpg', active = false) => '<button class="pfh-sku-waterfall-card' + (active ? ' is-active' : '') + '" data-sku="' + sku + '"><span class="pfh-sku-waterfall-thumb"><img class="pfh-sku-image-original" data-sku-reveal="pending" data-sku-image="' + url + '"></span><b>' + name + '</b></button>';
const html = (cards, filter = '') => '<div class="pfh-list-head">Products</div><div class="pfh-sku-list-toolbar"><div class="pfh-sku-sort-menu"><button class="pfh-export-menu-button" aria-expanded="false">Sort</button></div></div><div class="pfh-sku-list-content"><div class="pfh-sku-scroll">' + filter + '<div class="pfh-sku-waterfall-grid">' + cards + '</div></div></div>';
let markup = html(card('A') + card('B'));
context.renderSkuListHtml = () => markup;
context.renderSkuList(panel);
const a = list.querySelector('[data-sku="A"]');
const b = list.querySelector('[data-sku="B"]');
const imageA = a.querySelector('img');
const thumb = imageA.parentNode;
const scroll = list.querySelector('.pfh-sku-scroll');
scroll.scrollTop = 123;
imageA.pfhLocalImageSource = 'A.jpg';
imageA.removeAttribute('data-sku-image');
imageA.removeAttribute('data-sku-reveal');
imageA.setAttribute('src', 'blob:decoded-A');
thumb.classList.add('is-image-ready');
let disconnected = false;
imageA.decode = () => { disconnected = true; };
context.renderSkuList(panel);
assert.equal(setups, 1, 'Unchanged background updates do not restart image setup');
assert.equal(list.querySelector('img'), imageA);
context.state.skuSortMenuOpen = true;
context.updateSkuSortMenuVisibility(panel);
assert.equal(list.querySelector('.pfh-export-menu-button').getAttribute('aria-expanded'), 'true');
assert.equal(list.querySelector('img'), imageA, 'Opening sort menu leaves image nodes untouched');
assert.equal(setups, 1);
markup = html(card('B') + card('A', 'New name', 'A.jpg', true));
context.renderSkuList(panel);
assert.equal(list.querySelectorAll('[data-sku]')[0], b, 'Sorting reorders original SKU nodes');
assert.equal(list.querySelectorAll('[data-sku]')[1], a);
assert.equal(a.querySelector('img'), imageA);
assert.equal(imageA.getAttribute('src'), 'blob:decoded-A');
assert(thumb.classList.contains('is-image-ready'));
assert.equal(a.querySelector('b').textContent, 'New name');
assert(a.classList.contains('is-active'), 'Selection state still updates');
assert.equal(list.querySelector('.pfh-sku-scroll'), scroll);
assert.equal(scroll.scrollTop, 123);
markup = html(card('A', 'New name'), '<div class="pfh-search-result-toolbar">Filter results</div>');
context.renderSkuList(panel);
assert.equal(list.querySelector('img'), imageA, 'Adding filter controls preserves overlapping results');
assert.equal(list.querySelector('[data-sku="B"]'), null);
assert.equal(list.querySelectorAll('[data-sku]').length, 1);
markup = html(card('A', 'New name', 'new-A.jpg'));
context.renderSkuList(panel);
assert(!a.querySelector('.pfh-sku-waterfall-thumb').classList.contains('is-image-ready'), 'Changed URLs discard old ready state');
assert.notEqual(a.querySelector('img'), imageA, 'Changed sources get fresh event/decode handlers');
assert.equal(a.querySelector('img').getAttribute('data-sku-image'), 'new-A.jpg');
assert.equal(a.querySelector('img').getAttribute('src'), null);
assert.equal(disconnected, false);
scroll.scrollTop = 95;
markup = markup.replace('class="pfh-sku-scroll"', 'class="pfh-sku-scroll" data-scroll-context="page:2"');
context.renderSkuList(panel);
assert.equal(scroll.scrollTop, 0, 'Changing page/sort context resets the retained scroll container');
// The development workspace must use the same reconciliation path and stable signatures.
const tasks = read('src/product-development/pd-task-views.module.js');
vm.runInContext(extract(tasks, '  function renderProductDevelopmentTaskSidebarList(', '  async function loadProductDevelopmentTasks('), context);
context.state.view = 'productDevelopmentTasks';
context.productDevelopmentTaskListHtml = () => html(card('A', 'Development'));
context.renderProductDevelopmentTaskSidebarList(panel);
const taskImage = list.querySelector('img');
const setupCount = setups;
context.renderProductDevelopmentTaskSidebarList(panel);
assert.equal(list.querySelector('img'), taskImage);
assert.equal(setups, setupCount, 'Development detail refresh does not restart thumbnails');
const workspace = extract(tasks, '  function renderProductDevelopmentTaskWorkspace(', '  function renderProductDevelopmentTaskSidebarList(');
assert(/renderProductDevelopmentTaskSidebarList\(panel\)/.test(workspace), 'Development workspace delegates sidebar updates to the stable list renderer');
const events = read('src/core-events.module.js');
const sortToggle = extract(events, "    if (action === 'sku-sort-toggle')", "    if (action === 'sku-list-sort')");
assert(!/renderShell|renderSkuListContent|renderProductDevelopmentTaskSidebarList/.test(sortToggle));
const dismiss = extract(events, '    if (state.skuSortMenuOpen &&', "    if (action === 'expand')");
assert(!/return;|renderShell/.test(dismiss), 'Dismissing the menu must not swallow the requested button action');
assert(!/return;/.test(extract(events, '    if (state.exportMenuOpen &&', '    if (state.skuSortMenuOpen &&')), 'Export menu dismissal also preserves the requested action');
const fusionSource = extract(source, '  function setupSkuViewFusion(', '  function renderHome(');
let resizeCallback;
const callbacks = [];
const styleValues = {};
const indicator = { isConnected: true, style: { setProperty: (key, value) => { styleValues[key] = value; } } };
const active = { offsetWidth: 0, offsetLeft: 48, pfhSkuViewPointerBound: false, addEventListener() {}, getAttribute: () => 'waterfall' };
const switcher = { isConnected: true, clientLeft: 1, attrs: {},
  querySelector: (selector) => selector.includes('indicator') ? indicator : active,
  querySelectorAll: () => [active], setAttribute: (key, value) => { switcher.attrs[key] = value; } };
const fusionContext = vm.createContext({
  setupSkuProgressiveImages() {},
  ResizeObserver: class { constructor(callback) { resizeCallback = callback; } observe() {} disconnect() {} },
  window: { requestAnimationFrame: (callback) => callbacks.push(callback) },
});
vm.runInContext(fusionSource, fusionContext);
fusionContext.setupSkuViewFusion({ querySelector: () => switcher });
assert.equal(styleValues.width, undefined, 'A hidden switch does not overwrite the indicator width with zero');
active.offsetWidth = 58;
resizeCallback();
assert.equal(styleValues.left, '47px');
assert.equal(styleValues.width, '58px', 'The indicator moves to the selected button when the switch becomes visible');
active.offsetWidth = 64;
resizeCallback();
assert.equal(styleValues.width, '64px', 'Later layout changes update the indicator width');
console.log('SKU sidebar: normal/development refresh, sort/menu, selection, filter, scroll, image replacement and DOM identity passed');
