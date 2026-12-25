const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../src/core-panel-views.module.js'), 'utf8');
const config = fs.readFileSync(path.join(__dirname, '../src/core-config.module.js'), 'utf8');
const uiLoader = fs.readFileSync(path.join(__dirname, '../src/ui-loader.module.js'), 'utf8');
const storage = fs.readFileSync(path.join(__dirname, '../src/core-storage.module.js'), 'utf8');
const themeConfig = config.slice(config.indexOf('  const DEFAULT_THEME_ID'), config.indexOf('  const TUTORIAL_SEEN_KEY'));
const themeFunctions = uiLoader.slice(uiLoader.indexOf('  function normalizeThemeId('), uiLoader.indexOf('  async function loadLuluThemeResource('));
const settingsStorage = storage.slice(storage.indexOf('  function loadSettings('), storage.indexOf('  function loadTutorialSeen('));
const pages = source.slice(source.indexOf('  const SETTINGS_PAGES ='), source.indexOf('  function normalizeShortcutBindings('));
const render = source.slice(source.indexOf('  function renderAbout('), source.indexOf('  function renderFirstRunTutorialModal('));
const actions = source.slice(source.indexOf('  function handleShortcutSettingsAction('), source.indexOf('  async function executeShortcut('));
const scroll = source.slice(source.indexOf('  function capturePanelScroll('), source.indexOf('  const CLOUD_RULE_VERSION_CACHE_KEY'));
const detail = {};
const context = {
  state: { settings: {}, settingsPage: 'general', index: [], developerToolsOpen: false, developerInsightsOpen: false },
  imageTraceWatermarkDecoderHtml: () => '',
  L: new Proxy({}, { get: (_, key) => String(key) }),
  CORE_ICON_ASSETS: { settings: '' }, SETTINGS_GROUP_ICONS: {}, SCRIPT_VERSION: 'test',
  escapeHtml: String, getCloudBackupStatusText: () => '', cloudBackupKeyGuideHtml: () => '',
  traceNameInitialsSettingsHtml: () => 'WATERMARK',
  pixelRoomSettingsHtml: () => 'PIXEL_ROOM', workspaceLayoutSettingsHtml: () => 'LAYOUT',
  desktopBridgeSettingsHtml: () => 'DESKTOP', renderSettingsPageStyle: () => '',
  settingsCardHtml: (title, badge, body) => '[' + title + ':' + body + ']',
  settingsGroupHtml: (icon, title, body) => '[' + title + ':' + body + ']',
  renderShortcutSettings: () => 'SHORTCUTS', renderScriptUpdateCard: () => 'SCRIPT_UPDATE',
  renderCloudRuleVersions: () => 'CLOUD_RULES', renderLogSection: () => 'LOGS',
  renderDeveloperTools: () => 'DEVELOPER', renderInsightsSection: () => 'INSIGHTS',
  privacySettingsHtml: () => '',
  isScriptUpdateAvailable: () => true,
  isNoPermissionPreviewActive: () => false, isFeatureAccessGranted: () => false,
  networkDiagnostics: { checking: false, checkedAt: 0 },
  SETTINGS_KEY: 'test:settings', PANEL_ID: 'panel', LAUNCHER_ID: 'launcher', WORKSPACE_PREVIEW: false,
  SKU_LIST_PREFERENCE_VERSION: 1, DEFAULT_HOME_FEATURE_GROUPS: {}, DEFAULT_PRODUCT_DEVELOPMENT_FEATURE_GROUPS: {},
  normalizeHomeFeatureGroups: (value) => value, normalizeProductDevelopmentFeatureGroups: (value) => value,
  redactCloudBackupOwnerMismatch: (value) => value, normalizePixelRoomTime: (value) => value,
  normalizeProductDevelopmentWorkMode: (value) => value, normalizeShortcutBindings: (value) => value,
};
vm.createContext(context);
context.window = { requestAnimationFrame: (callback) => callback() };
vm.runInContext(themeConfig + themeFunctions + settingsStorage + pages + render + actions + scroll, context);
const expected = {
  general: ['LAYOUT', 'PIXEL_ROOM', '黑夜模式'], export: ['pfh-watermark-disabled', 'pfh-keyword-mode', 'pfh-download-mode'],
  data: ['pfh-cloud-backup-key', 'export-cache', 'import-cache'], connect: ['DESKTOP'],
  shortcuts: ['SHORTCUTS'], updates: ['SCRIPT_UPDATE', 'CLOUD_RULES'], runtime: ['LOGS'],
};
for (const [page, markers] of Object.entries(expected)) {
  context.state.settingsPage = page;
  context.renderAbout({ querySelector: () => detail });
  for (const marker of markers) assert.ok(detail.innerHTML.includes(marker), `${page} missing ${marker}`);
  for (const [other, otherMarkers] of Object.entries(expected)) {
    if (other !== page) for (const marker of otherMarkers) assert.ok(!detail.innerHTML.includes(marker), `${page} contains ${other}: ${marker}`);
  }
  assert.match(detail.innerHTML, new RegExp(`data-settings-page="${page}" aria-pressed="true"`));
}
context.state.settingsPage = 'runtime';
context.state.developerToolsOpen = true;
context.state.developerInsightsOpen = true;
context.renderAbout({ querySelector: () => detail });
assert.match(detail.innerHTML, /DEVELOPER.*INSIGHTS.*LOGS/);
assert.match(detail.innerHTML, /pfh-settings-nav-dot/);

const buttons = Object.keys(expected).map((id) => ({
  id, pressed: '', getAttribute(name) { return name === 'data-settings-page' ? this.id : this.pressed; },
  setAttribute(name, value) { if (name === 'aria-pressed') this.pressed = value; },
}));
const tabs = { querySelectorAll: () => buttons };
const content = { innerHTML: '', scrollTop: 280, setAttribute(name, value) { this[name] = value; } };
const originalShell = detail.innerHTML;
detail.querySelector = (selector) => selector === '.pfh-settings-tabs' ? tabs : selector === '.pfh-settings-content' ? content : null;
context.ensurePanel = () => ({ querySelector: () => detail });
context.renderShell = () => { throw new Error('Switching settings categories must not redraw the shell'); };
context.state.settingsPage = 'general';
context.state.shortcutRecording = 'search';
assert.equal(context.handleShortcutSettingsAction('settings-page', buttons.find((button) => button.id === 'shortcuts')), true);
assert.equal(context.state.settingsPage, 'shortcuts');
assert.equal(context.state.shortcutRecording, '');
assert.equal(detail.innerHTML, originalShell);
assert.equal(buttons.find((button) => button.id === 'shortcuts').pressed, 'true');
assert.equal(buttons.find((button) => button.id === 'general').pressed, 'false');
assert.equal(content.innerHTML, 'SHORTCUTS');
assert.equal(content.scrollTop, 0);
assert.equal(content['aria-label'], '快捷键');
content.scrollTop = 42;
context.handleShortcutSettingsAction('settings-page', buttons.find((button) => button.id === 'shortcuts'));
assert.equal(content.scrollTop, 42, 'reselecting the current category preserves its scroll position');
context.handleShortcutSettingsAction('settings-page', buttons.find((button) => button.id === 'updates'));
assert.match(content.innerHTML, /SCRIPT_UPDATE.*CLOUD_RULES/);
assert.equal(content.scrollTop, 0);
assert.equal(detail.innerHTML, originalShell);
const oldScroll = { scrollTop: 230, scrollLeft: 0, getAttribute: () => '' };
const newScroll = { scrollTop: 0, scrollLeft: 0, getAttribute: () => '' };
const snapshot = context.capturePanelScroll({ querySelector: (selector) => selector === '.pfh-settings-content' ? oldScroll : null });
context.restorePanelScroll({ querySelector: (selector) => selector === '.pfh-settings-content' ? newScroll : null }, snapshot);
assert.equal(newScroll.scrollTop, 230, 'a settings redraw preserves the content scroll position');

let savedSettings = null;
context.GM_getValue = () => savedSettings;
context.GM_setValue = (_, value) => { savedSettings = structuredClone(value); };
context.showToast = () => {};
const themeTargets = new Map(['panel', 'launcher', 'panel-upload-progress', 'panel-parameter-editor-overlay'].map((id) => [
  id, { dataset: {}, style: { setProperty(name, value) { this[name] = value; } } },
]));
const portal = { dataset: {}, classList: { add() {} }, style: { setProperty(name, value) { this[name] = value; } } };
context.document = { getElementById: (id) => themeTargets.get(id), querySelectorAll: () => [portal] };
context.applyThemeToPortal(portal);
assert.equal(portal.dataset.pfhTheme, 'default');
context.state.settings = context.loadSettings();
assert.equal(context.state.settings.theme, 'default', 'new installs start with the default theme');
context.state.settingsPage = 'general';
context.renderAbout({ querySelector: () => detail });
assert.match(detail.innerHTML, /data-action="theme-select" data-theme-id="night" aria-pressed="false"/);
assert.match(detail.innerHTML, /data-action="theme-resource-enable" data-theme-id="lulu" aria-pressed="false" aria-disabled="true"/);
const themeName = { textContent: '' };
const themeCard = { querySelectorAll: () => themeButtons, querySelector: () => themeName, scrollTop: 120 };
const themeButtons = ['default', 'night', 'lulu'].map((id) => ({
  id, closest: () => themeCard, getAttribute: () => id,
  setAttribute(name, value) { this[name] = value; },
  classList: { toggle(key, value) { this[key] = value; } },
}));
context.selectPanelTheme(themeButtons[1]);
assert.equal(context.loadSettings().theme, 'night', 'night theme survives a settings reload');
assert.equal(themeName.textContent, '黑夜模式');
assert.equal(themeButtons[1]['aria-pressed'], 'true');
assert.equal(themeButtons[1].classList['is-selected'], true);
assert.equal(themeButtons[0]['aria-pressed'], 'false');
assert.equal(themeCard.scrollTop, 120);
for (const target of themeTargets.values()) {
  assert.equal(target.dataset.pfhTheme, 'night');
  assert.equal(target.style['--pfh-theme-surface'], '#1c1d29');
}
assert.equal(portal.dataset.pfhTheme, 'night');
assert.equal(portal.style['--pfh-theme-text'], '#eeedf7');
context.renderAbout({ querySelector: () => detail });
assert.match(detail.innerHTML, /data-action="theme-select" data-theme-id="night" aria-pressed="true"/);
context.selectPanelTheme(themeButtons[0]);
assert.equal(context.loadSettings().theme, 'default');
for (const target of themeTargets.values()) {
  assert.equal(target.dataset.pfhTheme, 'default');
  assert.equal(target.style['--pfh-theme-surface'], '#ffffff');
}
assert.equal(portal.dataset.pfhTheme, 'default');
console.log('Settings categories, stable navigation, developer visibility, and theme switching verified.');
