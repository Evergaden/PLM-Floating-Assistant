const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, 'src', name + '.module.js'), 'utf8');
const extract = (source, start, end) => source.slice(source.indexOf(start), source.indexOf(end));
const tabIds = ['detail', 'copywriting', 'parameterImage', 'sizeImage'];
const tabCss = fs.readFileSync(path.join(root, 'cloudflare', 'plm-cloud-backup', 'ui-src', 'modules', 'detail-view-tabs.css'), 'utf8');
assert.match(tabCss, /transition: left \.6s cubic-bezier\(\.25, 1\.2, \.35, 1\), width \.6s cubic-bezier\(\.25, 1\.2, \.35, 1\)/);
assert.doesNotMatch(tabCss, /prefers-reduced-motion|transition:\s*none|transition-duration\s*:/, 'SKU slider keeps its full transition when Windows disables animations');
const state = { view: 'detail', copywritingMode: true, selectedSku: 'A', settings: {} };
const placements = [];
const context = vm.createContext({
  state,
  normalizeData: (data) => data,
  loadData: (sku) => ({ sku }),
  isFeatureAccessGranted: () => true,
  parameterImageFeature: { loadRules() {} },
  expandPanel: () => renderTabs(),
});
const views = read('core-panel-views');
vm.runInContext(extract(views, '  const DETAIL_VIEW_TABS', '  function isWorkspaceLayoutEnabled('), context);
vm.runInContext(extract(read('core-events'), '  function rememberToolEntryTab(', '  async function startSizeImageTrial('), context);

function renderTabs() {
  const style = new Map();
  const indicator = {
    style: {
      setProperty(name, value) { style.set(name, value); },
      removeProperty(name) { style.delete(name); },
    },
    get offsetWidth() {
      placements.push([style.get('left'), style.get('transition')]);
      return 100;
    },
  };
  const buttons = new Map(tabIds.map((id, index) => [id, {
    offsetLeft: index * 100,
    offsetWidth: 100,
    getAttribute: () => id,
    addEventListener() {},
  }]));
  const tabs = {
    querySelector(selector) {
      if (selector === '.pfh-detail-view-indicator') return indicator;
      if (selector === 'button.is-active') return buttons.get(state.view);
      return buttons.get(selector.split('"')[1]);
    },
    querySelectorAll: () => [...buttons.values()],
  };
  context.setupDetailViewTabs({ querySelector: () => tabs });
  placements.push([style.get('left'), style.get('transition')]);
}

context.openParameterImageFromHome({ sku: 'A' }, false);
assert.deepEqual(placements.splice(0), [['100px', 'none'], ['200px', undefined]], 'Parameter image slides from copywriting');
context.openSizeImageFromHome('home-size-image', false);
assert.deepEqual(placements.splice(0), [['200px', 'none'], ['300px', undefined]], 'Size image slides from parameter image');
context.openParameterImageFromHome({ sku: 'A' }, false);
assert.deepEqual(placements.splice(0), [['300px', 'none'], ['200px', undefined]], 'The indicator also slides back from size image');
state.view = 'home';
context.openSizeImageFromHome('home-size-image', false);
assert.deepEqual(placements.splice(0), [['300px', 'none'], ['300px', undefined]], 'Home entry has no previous SKU tab');
console.log('Detail tab motion starts from the previous SKU tab.');

const domModule = process.env.PLM_DOM_MODULE || path.join(root, 'tmp', 'sku-render-check', 'node_modules', 'linkedom');
if (process.env.PLM_DOM_MODULE || fs.existsSync(domModule)) {
  const { parseHTML } = require(domModule);
  const { document } = parseHTML('<html><body><div id="panel"><div class="pfh-detail"></div></div></body></html>');
  const panel = document.getElementById('panel');
  const detail = panel.querySelector('.pfh-detail');
  Object.assign(context, { document, escapeHtml: String, isNoPermissionPreviewActive: () => false });
  vm.runInContext(extract(views, '  function skuSidebarNodeKey(', '  function updateSkuSidebarMarkup('), context);

  const renderView = (id, suffix = '') => {
    const copywriting = id === 'copywriting';
    const frameClass = copywriting ? 'pfh-detail-scroll pfh-copywriting-scroll' : 'pfh-detail-view-frame';
    const status = id === 'detail' ? '<p data-status>Loading</p>' : '';
    context.updateAssistantDetailMarkup(detail, status + '<div class="' + frameClass + '">' +
      context.detailViewTabsHtml(id) + '<section data-content>' + id + suffix + '</section></div>', 'A|' + id);
  };
  renderView('detail');
  const tabs = detail.querySelector('.pfh-detail-view-tabs');
  const frame = tabs.parentElement;
  const indicator = tabs.querySelector('.pfh-detail-view-indicator');
  let startingLayouts = 0;
  Object.defineProperty(indicator, 'offsetWidth', { get: () => (++startingLayouts, 100) });
  const buttons = Array.from(tabs.querySelectorAll('button'));
  buttons.forEach((button, index) => Object.defineProperties(button, {
    offsetLeft: { value: index * 100 },
    offsetWidth: { value: 100 },
  }));
  context.setupDetailViewTabs(panel);
  let previous = 'detail';
  for (const id of ['copywriting', 'parameterImage', 'sizeImage', 'parameterImage', 'copywriting', 'detail', 'sizeImage', 'detail']) {
    const content = frame.querySelector('[data-content]');
    state.detailViewPreviousTab = previous;
    renderView(id);
    context.setupDetailViewTabs(panel);
    assert.ok(detail.querySelector('.pfh-detail-view-tabs') === tabs && tabs.parentElement === frame);
    assert.ok(tabs.querySelector('.pfh-detail-view-indicator') === indicator);
    assert.ok(indicator.isConnected, 'The indicator stays mounted across detail context changes');
    assert.equal(indicator.style.getPropertyValue('left'), tabIds.indexOf(id) * 100 + 'px');
    assert.equal(frame.querySelector('[data-content]').textContent, id);
    assert.ok(frame.querySelector('[data-content]') !== content, 'A different tab gets fresh content');
    assert.equal(detail.querySelector('[data-status]') !== null, id === 'detail');
    assert.equal(tabs.querySelector('[aria-selected="true"]').getAttribute('data-detail-view'), id);
    assert.equal(startingLayouts, 1, 'A live indicator does not reset the transition or jump to the previous tab');
    previous = id;
  }
  renderView('detail', ' refreshed');
  context.setupDetailViewTabs(panel);
  assert.ok(tabs.querySelector('.pfh-detail-view-indicator') === indicator);
  assert.equal(startingLayouts, 1, 'A background refresh does not restart the slide');
  console.log('All four detail views keep the tab frame and indicator mounted through switching and refresh.');
}
