// Focused Node checks. No PLM browser session or stored user data is touched.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { gunzipSync } = require('node:zlib');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'outputs/plm-material-summary.user.js'), 'utf8');
function functionText(name) {
  const start = source.indexOf('  function ' + name + '(');
  assert.ok(start >= 0, 'Missing function ' + name);
  const end = source.indexOf('\n  }', start);
  return source.slice(start, end + 4);
}
const state = {
  view: 'detail', selectedSku: 'SKU0', searchQuery: '', skuPage: 1,
  settings: { skuListMode: 'waterfall' }, skuFilters: {},
};
let catalog = Array.from({ length: 23 }, (_, n) => ({
  sku: 'SKU' + n, name: n === 0 ? '<Product & "quoted">' : 'Product ' + n,
  developerName: 'Developer', projectStatus: 'Assigned',
  skuImageUrl: n === 0 ? 'https://example.com/effect.png?a=1&b=2' : '',
}));
let filtersRun = 0;
let sortsRun = 0;
const context = vm.createContext({
  lucianEmptySearchHtml: () => 'No matches',
  WORKSPACE_PREVIEW: true, state,
  loadData: (sku) => catalog.find((item) => item.sku === sku),
  getProductThumbUrl: (data) => data.skuImageUrl,
  getLedgerThumbnailUrl: (url) => url,
  iconHtml: (name) => '<i class="icon-' + name + '"></i>',
  TOOLTIP: { pin: 'Pin', unpin: 'Unpin' },
  parseSearchTokens: (query) => query ? [query] : [],
  getFilteredSearchMatches: (tokens) => {
    filtersRun++;
    return catalog.filter((item) => !tokens.length || item.sku === tokens[0]);
  },
  sortSkuListItems: (items) => { sortsRun++; return items; },
  clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
  getSkuListSort: () => 'assigned', renderSkuFilterPanel: () => '',
  renderCompactPager: () => '', L: { noSearchResult: 'No matches', emptyList: 'Empty' },
  setupSkuViewFusion: () => {}, syncSkuImageColorControls: () => {}, renderSkuFilterModal: () => {}, scheduleSkuDimensionBackfill: () => {}, document: {}, window: {}, URL,
});
Object.defineProperty(state, 'index', { get: () => catalog });
[
  'escapeHtml', 'isWorkspaceLayoutEnabled', 'isWorkspaceSkuView', 'getSkuListMode', 'getSkuListImageUrl',
  'getSkuPlaceholderUrl', 'skuProgressiveImageHtml', 'workspaceSkuRowHtml',
  'renderSkuListHtml', 'syncWorkspaceSkuSelection', 'renderSkuList',
  'setupSkuProgressiveImages', 'workspaceNavigationButtonHtml', 'workspaceInitialSkuItem',
].forEach((name) => vm.runInContext(functionText(name), context));
assert.equal(context.getSkuListMode(), 'list');
assert.equal(state.settings.skuListMode, 'waterfall', 'Saved waterfall preference stays intact');
let html = context.renderSkuListHtml();
const closedSignature = context.renderSkuListHtml(true);
state.skuFilterOpen = true;
assert.equal(context.renderSkuListHtml(true), closedSignature, 'Opening filter dialog does not invalidate SKU image DOM');
state.skuFilterOpen = false;
assert.ok(!html.includes('pfh-sku-filter-panel'), 'SKU list has no inline filter panel');
assert.equal((html.match(/class="pfh-workspace-row(?: is-active)?"/g) || []).length, 10);
assert.ok(html.includes('&lt;Product &amp; &quot;quoted&quot;&gt;'));
assert.ok(html.includes('https://example.com/effect.png?a=1&amp;b=2'));
assert.ok(html.includes('data-sku-reveal="pending"'), 'Uses progressive image error handling');
assert.ok(html.includes('pfh-workspace-image-empty'), 'Missing images have a placeholder');
assert.ok(html.includes('Developer') && html.includes('Assigned'));
state.skuPage = 3;
assert.equal((context.renderSkuListHtml().match(/class="pfh-workspace-row(?: is-active)?"/g) || []).length, 3);
state.searchQuery = 'SKU21';
html = context.renderSkuListHtml();
assert.equal(state.skuPage, 1, 'Filter clamps an out-of-range page');
assert.equal((html.match(/class="pfh-workspace-row(?: is-active)?"/g) || []).length, 1);
state.searchQuery = 'missing';
assert.ok(context.renderSkuListHtml().includes('No matches'));
state.searchQuery = '';
catalog[0].name = 'A'.repeat(500);
assert.ok(context.workspaceSkuRowHtml(catalog[0], 'SKU0').includes('A'.repeat(500)));

// Selection changes must retain the list subtree, images and scroll container.
vm.runInContext(functionText('updateSkuSidebarMarkup'), context);
let writes = 0;
const list = { querySelector: () => ({}) };
Object.defineProperty(list, 'innerHTML', { set: () => { writes++; } });
const row = { dataset: { sku: 'SKU1' }, classList: { toggle: (_, value) => { row.active = value; } }, setAttribute: (_, value) => { row.pressed = value; } };
const panel = { querySelector: (selector) => selector === '.pfh-list' ? list : null, querySelectorAll: () => [row] };
const previousFilters = filtersRun;
const previousSorts = sortsRun;
context.renderSkuList(panel);
assert.equal(filtersRun, previousFilters + 1, 'Signature and list markup reuse the same filter pass');
assert.equal(sortsRun, previousSorts + 1, 'Signature and list markup reuse the same sort pass');
state.selectedSku = 'SKU1';
context.renderSkuList(panel);
assert.equal(writes, 1, 'Selecting another SKU preserves list and image DOM');
assert.equal(row.active, true);
assert.equal(row.pressed, 'true');
state.skuPage = 2;
context.renderSkuList(panel);
assert.equal(writes, 2, 'Changing page refreshes list contents');
state.index = catalog;
assert.equal(context.workspaceInitialSkuItem().sku, 'SKU1', 'Existing selection survives reopening');
state.selectedSku = '';
assert.equal(context.workspaceInitialSkuItem().sku, 'SKU10', 'No selection defaults to the current page first row');
state.searchQuery = 'missing';
assert.equal(context.workspaceInitialSkuItem(), null, 'Empty filtered lists do not choose an unrelated SKU');
state.searchQuery = '';

// A failed image must enable the existing fallback rather than stay blank.
const classes = new Set();
const frame = { querySelector: () => null, classList: { add: (name) => classes.add(name) } };
const attrs = { 'data-sku-image': 'https://example.com/broken.png' };
const image = { getAttribute: (name) => attrs[name], removeAttribute: (name) => delete attrs[name], closest: () => frame };
context.setLocalImageSource = (image, url) => { image.src = url; };
context.setupSkuProgressiveImages({ querySelectorAll: () => [image] });
assert.equal(image.src, 'https://example.com/broken.png');
image.onerror();
assert.ok(classes.has('is-image-error'));
let nav = context.workspaceNavigationButtonHtml({ id: 'detail', action: 'open-first-detail', title: 'Details', icon: 'folder' });
assert.ok(nav.includes('aria-current="page"'));
nav = context.workspaceNavigationButtonHtml({ id: 'magicUpload', action: 'home-magic-upload', title: 'Locked', icon: 'upload', disabled: true });
assert.ok(nav.includes(' disabled'));
state.view = 'home';
assert.equal(context.getSkuListMode(), 'waterfall');

const full = fs.readFileSync(path.join(root, 'outputs/plm-material-summary.workspace-preview.user.js'), 'utf8');
const min = fs.readFileSync(path.join(root, 'outputs/plm-material-summary.workspace-preview.min.user.js'), 'utf8');
const normal = fs.readFileSync(path.join(root, 'outputs/plm-material-summary.min.user.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'cloudflare/plm-cloud-backup/ui-src/modules/workspace-preview.css'), 'utf8').replace(/\r\n/g, '\n');
const filterCss = fs.readFileSync(path.join(root, 'cloudflare/plm-cloud-backup/ui-src/modules/sku-search-filters.css'), 'utf8').replace(/\r\n/g, '\n');
const fallbackDeclaration = source.match(/const MIGRATED_UI_MODULES_GZIP = (.*);/);
const moduleFallback = gunzipSync(Buffer.from(JSON.parse(fallbackDeclaration[1]), 'base64')).toString();
assert.ok(moduleFallback.includes(filterCss.trim()));
assert.ok(normal.includes('pfh-sku-color-dot'), 'Normal minified build includes the filter dialog styles');
assert.ok(full.includes('const WORKSPACE_PREVIEW = true;'));
assert.ok(moduleFallback.includes(css.trim()));
const bundledDeclaration = full.match(/const BUNDLED_UI_CSS_GZIP = ("[^"]+");/);
assert.ok(bundledDeclaration, 'Full preview includes the compiled stylesheet snapshot');
const copywritingDeclaration = source.match(/const PRODUCT_DEVELOPMENT_COPYWRITING_CSS_GZIP = ("[^"]+");/);
assert.ok(copywritingDeclaration, 'The copywriting CSS fallback is compressed in the source artifact');
const copywritingModules = ['product-development-copywriting.css', 'bom-material-form.css', 'product-development-file-review.css'];
const copywritingCss = copywritingModules.map((name) => fs.readFileSync(path.join(root, 'cloudflare/plm-cloud-backup/ui-src/modules', name), 'utf8')).join('\n');
const copywritingContext = vm.createContext({
  PRODUCT_DEVELOPMENT_COPYWRITING_CSS_GZIP: JSON.parse(copywritingDeclaration[1]), atob,
  fflate: { gunzipSync, strFromU8: (bytes) => bytes.toString('utf8') },
});
vm.runInContext(functionText('getEmbeddedGzipText'), copywritingContext);
vm.runInContext(functionText('getProductDevelopmentCopywritingCss'), copywritingContext);
assert.equal(copywritingContext.getProductDevelopmentCopywritingCss(), copywritingCss, 'Compressed copywriting CSS preserves its source modules');
const assetVersion = source.match(/const UI_ASSET_VERSION = '([^']+)'/)[1];
const compiledCss = fs.readFileSync(path.join(root, 'cloudflare/plm-cloud-backup/static/assets/v15', 'ui-' + assetVersion + '.css'), 'utf8');
const previewContext = vm.createContext({
  BUNDLED_UI_CSS_GZIP: JSON.parse(bundledDeclaration[1]),
  MIGRATED_UI_MODULES_GZIP: '',
  atob,
  fflate: { gunzipSync, strFromU8: (bytes) => bytes.toString('utf8') },
});
vm.runInContext(functionText('getEmbeddedGzipText'), previewContext);
vm.runInContext(functionText('getBundledUiStyleText'), previewContext);
vm.runInContext(functionText('getMigratedUiFallbackText'), previewContext);
assert.equal(previewContext.getBundledUiStyleText(), compiledCss, 'Preview can load the exact release stylesheet without the hosted asset');
assert.equal(previewContext.getMigratedUiFallbackText(), compiledCss, 'Preview reuses the full stylesheet for module fallbacks');
previewContext.BUNDLED_UI_CSS_GZIP = '';
assert.equal(previewContext.getBundledUiStyleText(), '', 'The normal package uses the hosted stylesheet');
assert.equal(full
  .replace('const WORKSPACE_PREVIEW = true;', 'const WORKSPACE_PREVIEW = false;')
  .replace(bundledDeclaration[0], "const BUNDLED_UI_CSS_GZIP = '';")
  .replace("const MIGRATED_UI_MODULES_GZIP = '';", fallbackDeclaration[0])
  .replace('// @description  [布局验证版] ', '// @description  '), source, 'Full test package matches current source');
assert.ok(min.includes('布局验证版') && min.includes('pfh-workspace-stage'));
assert.ok(normal.includes('pfh-workspace-stage'), 'Normal minified build includes optional layout CSS');
assert.ok(normal.includes('使用新版三栏视图'), 'Normal minified build exposes the layout switch');
assert.ok(compiledCss.includes(css.trim()), 'Hosted stylesheet includes canonical layout CSS');
assert.ok(compiledCss.includes(filterCss.trim()), 'Hosted stylesheet includes filter CSS');
const metadataVersion = source.match(/@version\s+(\S+)/)[1];
assert.equal(metadataVersion, source.match(/const SCRIPT_VERSION = '([^']+)'/)[1]);
assert.ok(full.includes('@version      ' + metadataVersion));
assert.ok(min.includes('@version      ' + metadataVersion));
checkWorkspaceLayoutSwitch();
checkProjectDetailAutoOpenSetting();
console.log('Workspace preview checks passed: rows, images, pagination, filtering, selection DOM, permissions, isolated builds.');

function checkWorkspaceLayoutSwitch() {
  const stored = new Map([['classic-size', { width: 780, height: 800 }]]);
  const settings = { skuListMode: 'waterfall', theme: 'test-theme' };
  const testState = { settings, selectedSku: 'KEEP', skuPage: 3, view: 'about' };
  let renders = 0;
  const runtime = vm.createContext({
    WORKSPACE_PREVIEW: true, state: testState, SIZE_KEY: 'classic-size', WORKSPACE_SIZE_KEY: 'workspace-size',
    DEFAULT_PANEL_WIDTH: 890, DEFAULT_PANEL_HEIGHT: 943, PANEL_ID: 'test',
    GM_getValue: (key, fallback) => stored.get(key) || fallback,
    GM_setValue: (key, value) => stored.set(key, JSON.parse(JSON.stringify(value))),
    saveSettings: (value) => stored.set('settings', JSON.stringify(value)), renderShell: () => renders++,
    document: { getElementById: () => null }, window: { innerWidth: 1600, innerHeight: 1200 },
    getPanelMaxHeight: () => 1100, clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    settingsCardHtml: (title, badge, body) => title + badge + body,
  });
  ['isWorkspaceLayoutEnabled', 'isWorkspaceSkuView', 'getSkuListMode', 'getPanelSizeStorageKey', 'loadPanelSize', 'savePanelSize', 'setWorkspaceLayoutEnabled', 'workspaceLayoutSettingsHtml'].forEach((name) => vm.runInContext(functionText(name), runtime));
  assert.equal(runtime.isWorkspaceLayoutEnabled(), true, 'Existing preview installations default to new view');
  assert.equal(runtime.loadPanelSize().width, 780, 'New size starts from legacy preference');
  runtime.savePanelSize({ width: 1100, height: 940 });
  runtime.setWorkspaceLayoutEnabled(false);
  assert.equal(runtime.isWorkspaceLayoutEnabled(), false);
  assert.equal(testState.panelSize.width, 780);
  assert.equal(runtime.getSkuListMode(), 'waterfall', 'Classic view restores the saved list preference');
  assert.ok(runtime.workspaceLayoutSettingsHtml().includes('aria-checked="false"'));
  runtime.savePanelSize({ width: 560, height: 700 });
  runtime.setWorkspaceLayoutEnabled(true);
  assert.equal(testState.panelSize.width, 1100);
  assert.equal(testState.panelSize.height, 940);
  runtime.setWorkspaceLayoutEnabled(false);
  assert.equal(testState.panelSize.width, 560, 'Manual narrow width survives round trip');
  assert.equal(stored.get('workspace-size').width, 1100);
  assert.equal(stored.get('classic-size').width, 560);
  assert.equal(JSON.parse(stored.get('settings')).workspaceLayout, 'classic', 'Selection persists');
  assert.equal(testState.selectedSku, 'KEEP'); assert.equal(testState.skuPage, 3);
  assert.equal(testState.settings.theme, 'test-theme');
  const before = renders; runtime.setWorkspaceLayoutEnabled(false); assert.equal(renders, before, 'Unchanged switch does not redraw');
  assert.equal(renders, 3);
  runtime.WORKSPACE_PREVIEW = false;
  delete testState.settings.workspaceLayout;
  assert.equal(runtime.isWorkspaceLayoutEnabled(), false, 'Normal installation defaults to classic');
  assert.ok(runtime.workspaceLayoutSettingsHtml().includes('使用新版三栏视图'), 'Normal installation displays the switch');
  runtime.setWorkspaceLayoutEnabled(true);
  assert.equal(runtime.isWorkspaceLayoutEnabled(), true, 'Normal installation can enable the new layout');
  assert.equal(testState.panelSize.width, 1100, 'Normal installation retains separate workspace size');
  runtime.setWorkspaceLayoutEnabled(false);
  assert.equal(testState.panelSize.width, 560);

  // Simulated DOM verifies the original nodes return to their original slots.
  const list = { id: 'list' }, splitter = { id: 'splitter', listener: 'keep' }, detail = { id: 'detail' }, search = { id: 'search', value: 'keep search' };
  const close = { id: 'close' }, buttonIds = ['home-main', 'notifications', 'about'];
  const buttons = Object.fromEntries(buttonIds.map((id) => [id, { id, classList: { remove: () => {} }, removeAttribute: () => {} }]));
  const actions = { children: [close], querySelector: () => close, insertBefore: (node, target) => actions.children.splice(actions.children.indexOf(target), 0, node) };
  const heading = { children: [], appendChild: (node) => heading.children.push(node) };
  const main = { children: [], appendChild: (node) => main.children.push(node) };
  let removed = false;
  const workspace = {
    querySelector: (selector) => ({ '.pfh-list': list, '.pfh-splitter': splitter, '.pfh-detail': detail }[selector] || buttons[(selector.match(/data-action="([^"]+)"/) || [])[1]]),
    remove: () => { removed = true; main.children = main.children.filter((node) => node !== workspace); },
  };
  main.children.push(workspace);
  const panel = { dataset: { workspacePreview: 'true' }, pfhWorkspaceSearch: search, querySelector: (selector) => ({
    '.pfh-workspace': removed ? null : workspace, '.pfh-main': main, '.pfh-header .pfh-actions': actions,
    '.pfh-heading': heading,
  }[selector]) };
  vm.runInContext(functionText('restoreWorkspaceClassicShell'), runtime);
  runtime.restoreWorkspaceClassicShell(panel);
  assert.deepEqual(main.children, [list, splitter, detail]);
  assert.deepEqual(actions.children.map((node) => node.id), [...buttonIds, 'close']);
  assert.equal(heading.children[0], search); assert.equal(search.value, 'keep search');
  assert.equal(splitter.listener, 'keep'); assert.equal(panel.dataset.workspacePreview, undefined);
  runtime.restoreWorkspaceClassicShell(panel); // Idempotent after classic mode is restored.
}

function checkProjectDetailAutoOpenSetting() {
  const settings = { skuListMode: 'waterfall' };
  const runtime = vm.createContext({
    state: { settings }, WORKSPACE_PREVIEW: false,
    isWorkspaceLayoutEnabled: () => false,
    settingsCardHtml: (title, badge, body) => body,
  });
  vm.runInContext(functionText('workspaceLayoutSettingsHtml'), runtime);
  const html = runtime.workspaceLayoutSettingsHtml();
  assert.match(html, /pfh-auto-open-project-detail-enabled[^>]*aria-checked="true"[^>]*checked/);
  assert.match(html, /点击 PLM 详情时自动弹出浮绒/);
  assert.match(html, /浮绒内主动打开详情不受影响/);
  assert.match(source, /state\.settings\.autoOpenProjectDetail === false[\s\S]*?suppressedManualProjectDetail/);
  assert.match(source, /manualDetailSuppression\.sku === sku[\s\S]*?return;/);

  class FakeElement {}
  const row = {};
  const detailButton = {
    innerText: '详情',
    closest: (selector) => selector === 'tr' ? row : null,
  };
  const target = new FakeElement();
  target.closest = () => detailButton;
  const drawer = {};
  let openingFeedbackCount = 0;
  let expandCount = 0;
  const interaction = vm.createContext({
    Element: FakeElement,
    state: { settings: { autoOpenProjectDetail: false }, view: 'detail', workMode: 'daily', openingProjectDetailSku: '' },
    PANEL_ID: 'panel', location: { pathname: '/projectManagementChemicalNew' },
    compactText: (value) => String(value || '').trim(), findProjectSkuForActionRow: () => 'SKU0001',
    loadData: () => null, showProjectDetailOpeningFeedback: () => openingFeedbackCount++, getProjectDrawer: () => drawer,
    getVisibleText: () => '', getProjectDrawerHeaderSku: () => 'SKU0001', expandPanel: () => expandCount++,
  });
  vm.runInContext(functionText('handleUserDrawerTabClick'), interaction);
  vm.runInContext(functionText('handleDrawerState'), interaction);
  interaction.handleUserDrawerTabClick({ isTrusted: true, target });
  interaction.handleDrawerState();
  assert.equal(interaction.state.suppressedManualProjectDetail.sku, 'SKU0001');
  assert.equal(interaction.state.suppressedManualProjectDetail.waiting, false);
  assert.equal(openingFeedbackCount, 0, 'Disabled setting skips the opening feedback flow');
  assert.equal(expandCount, 0, 'Disabled setting keeps the floating panel collapsed');
  interaction.state.settings.autoOpenProjectDetail = true;
  interaction.handleUserDrawerTabClick({ isTrusted: true, target });
  assert.equal(openingFeedbackCount, 1, 'Enabled setting preserves the existing click behavior');
  assert.equal(interaction.state.suppressedManualProjectDetail, null);
}
