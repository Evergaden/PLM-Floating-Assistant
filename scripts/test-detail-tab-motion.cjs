const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, 'src', name + '.module.js'), 'utf8');
const extract = (source, start, end) => source.slice(source.indexOf(start), source.indexOf(end));
const tabIds = ['detail', 'copywriting', 'parameterImage', 'sizeImage'];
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
