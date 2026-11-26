const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../src/core-panel-views.module.js'), 'utf8');
const pages = source.slice(source.indexOf('  const SETTINGS_PAGES ='), source.indexOf('  function normalizeShortcutBindings('));
const render = source.slice(source.indexOf('  function renderAbout('), source.indexOf('  function renderFirstRunTutorialModal('));
const actions = source.slice(source.indexOf('  function handleShortcutSettingsAction('), source.indexOf('  async function executeShortcut('));
const scroll = source.slice(source.indexOf('  function capturePanelScroll('), source.indexOf('  const CLOUD_RULE_VERSION_CACHE_KEY'));
const detail = {};
const context = {
  state: { settings: {}, settingsPage: 'general', index: [], developerToolsOpen: false, developerInsightsOpen: false },
  L: new Proxy({}, { get: (_, key) => String(key) }),
  CORE_ICON_ASSETS: { settings: '' }, SETTINGS_GROUP_ICONS: {}, THEME_OPTIONS: [], SCRIPT_VERSION: 'test',
  escapeHtml: String, getCloudBackupStatusText: () => '', cloudBackupKeyGuideHtml: () => '',
  traceNameInitialsSettingsHtml: () => 'WATERMARK', normalizeThemeId: String, getActiveTheme: () => ({ name: 'theme' }),
  pixelRoomSettingsHtml: () => 'PIXEL_ROOM', workspaceLayoutSettingsHtml: () => 'LAYOUT',
  desktopBridgeSettingsHtml: () => 'DESKTOP', renderSettingsPageStyle: () => '',
  settingsCardHtml: (title, badge, body) => '[' + title + ':' + body + ']',
  settingsGroupHtml: (icon, title, body) => '[' + title + ':' + body + ']',
  renderShortcutSettings: () => 'SHORTCUTS', renderScriptUpdateCard: () => 'SCRIPT_UPDATE',
  renderCloudRuleVersions: () => 'CLOUD_RULES', renderLogSection: () => 'LOGS',
  renderDeveloperTools: () => 'DEVELOPER', renderInsightsSection: () => 'INSIGHTS',
  isScriptUpdateAvailable: () => true,
};
vm.createContext(context);
context.window = { requestAnimationFrame: (callback) => callback() };
vm.runInContext(pages + render + actions + scroll, context);
const expected = {
  general: ['LAYOUT', 'PIXEL_ROOM'], export: ['WATERMARK', 'pfh-keyword-mode', 'pfh-download-mode'],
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
console.log('Settings categories, stable navigation, and developer visibility verified.');
