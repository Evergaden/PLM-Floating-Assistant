const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../src/core-panel-views.module.js'), 'utf8');
const pages = source.slice(source.indexOf('  const SETTINGS_PAGES ='), source.indexOf('  function normalizeShortcutBindings('));
const render = source.slice(source.indexOf('  function renderAbout('), source.indexOf('  function renderFirstRunTutorialModal('));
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
vm.runInContext(pages + render, context);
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
console.log('Settings categories and developer visibility verified.');
