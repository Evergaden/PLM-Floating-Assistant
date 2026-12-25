// Verify cloud updates and old-cache/offline recovery without a PLM browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const postcss = require('../cloudflare/plm-cloud-backup/node_modules/postcss');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'outputs/plm-material-summary.user.js'), 'utf8');
const fallback = JSON.parse(source.match(/const MIGRATED_UI_MODULES_GZIP = (.*);/)[1]);
const extract = (name) => {
  const start = source.indexOf('  function ' + name + '(');
  assert(start >= 0, name);
  return source.slice(start, source.indexOf('\n  }', start) + 4);
};
const nodes = new Map();
const ordered = [];
const context = vm.createContext({
  UI_STYLE_ID: 'hosted', SCRIPT_VERSION: 'test', MIGRATED_UI_MODULES_GZIP: fallback,
  cloudUiModuleStyles: new Map(), atob,
  fflate: { gunzipSync: zlib.gunzipSync, strFromU8: (bytes) => bytes.toString('utf8') },
  document: {
    getElementById: (id) => nodes.get(id),
    createElement: () => ({ dataset: {}, textContent: '' }),
    documentElement: { appendChild: (node) => { nodes.set(node.id, node); ordered.push(node); } },
  },
});
for (const name of ['extractUiSourceModule', 'getEmbeddedGzipText', 'getMigratedUiFallbackText', 'refreshCloudUiModuleStyle', 'ensureCloudUiModuleStyle', 'setUiStyleText']) {
  vm.runInContext(extract(name), context);
}
const assetVersion = source.match(/const UI_ASSET_VERSION = '([^']+)'/)[1];
const hostedCss = fs.readFileSync(path.join(root, 'cloudflare/plm-cloud-backup/static/assets/v15/ui-' + assetVersion + '.css'), 'utf8');
const fallbackCss = context.getMigratedUiFallbackText();
for (const match of fallbackCss.matchAll(/\/\* source: (modules\/[^ ]+) \(module\) \*\//g)) {
  assert.equal(context.extractUiSourceModule(hostedCss, match[1]), context.extractUiSourceModule(fallbackCss, match[1]), 'hosted and fallback modules agree: ' + match[1]);
}
const modulePath = 'modules/sku-search-filters.css';
context.ensureCloudUiModuleStyle('filter', [modulePath]);
const filter = nodes.get('filter');
assert(filter.textContent.includes('.pfh-sku-filter'), 'offline snapshot supplies filter styling');
const oldText = filter.textContent;
context.setUiStyleText('/* older cached stylesheet without module markers */', 'cache');
assert.equal(filter.textContent, oldText, 'old cache retains the snapshot');
const nightPath = 'modules/night-theme.css';
const nightCss = context.extractUiSourceModule(hostedCss, nightPath);
assert(nightCss.includes('color-scheme: dark'));
const stylesheet = postcss.parse(hostedCss);
const panel = '#plm-floating-helper';
function assertThemeProperty(selector, property, role, important = false) {
  const declarations = [];
  stylesheet.walkRules((rule) => {
    if (!rule.selectors.includes(selector)) return;
    rule.walkDecls(property, (declaration) => declarations.push(declaration));
  });
  const winning = declarations.filter((declaration) => Boolean(declaration.important) === important).at(-1);
  assert(winning, selector + ' is missing ' + property);
  assert(winning.value.includes('var(--pfh-night-' + role + ','), selector + ' still pins ' + property + ' to a light color');
}
assertThemeProperty(panel + ' .pfh-graphic-table.pfh-info-grid .pfh-row', 'background', 'raised', true);
assertThemeProperty(panel + ' .pfh-info-grid .pfh-label', 'color', 'muted', true);
assertThemeProperty(panel + ' .pfh-info-grid .pfh-row.is-carton-dim .pfh-value', 'color', 'text', true);
assertThemeProperty(panel + ' .pfh-info-grid .pfh-row.is-product-dim .pfh-value', 'color', 'text', true);
assertThemeProperty(panel + ' .pfh-note button', 'background', 'control', true);
assertThemeProperty(panel + ' .pfh-parameter-controls', 'background', 'surface');
assertThemeProperty(panel + ' .pfh-parameter-drop .pfh-parameter-drop-title', 'color', 'text');
assertThemeProperty(panel + ' .pfh-parameter-fields span', 'color', 'muted');
assertThemeProperty(panel + ' .pfh-parameter-options', 'background', 'raised');
assertThemeProperty(panel + ' .pfh-parameter-preview-card', 'background', 'surface');
assertThemeProperty(panel + ' .pfh-parameter-preview-card span', 'color', 'muted');
assertThemeProperty(panel + ' .pfh-detail-view-indicator', 'background', 'action');
assertThemeProperty('.pfh-effect-intro-card', 'background', 'surface');
assertThemeProperty('.pfh-custom-select-option.is-selected', 'background', 'action');
assertThemeProperty(panel + ' .pfh-pro-preview', '--preview-ink', 'text');
assertThemeProperty(panel + '[data-pfh-theme] .pfh-notification-layer', 'background', 'scrim', true);
assert.equal(context.extractUiSourceModule(nodes.get('hosted').textContent, nightPath), nightCss, 'stale stylesheets get the bundled night palette');
context.setUiStyleText(hostedCss, 'cloud');
assert.equal(nodes.get('hosted').textContent, hostedCss, 'current stylesheets do not receive a second copy of the night palette');
context.setUiStyleText('/* source: ' + modulePath + ' (module) */\n.test-cloud { color: red; }\n\n/* source: modules/other.css (module) */\n.other{}', 'cloud');
assert.equal(filter.textContent, '.test-cloud { color: red; }', 'cloud module replaces fallback without consuming following modules');
context.ensureCloudUiModuleStyle('filter', [modulePath]);
assert.equal(nodes.get('filter'), filter, 'updates preserve the style element and its cascade position');
assert.equal(ordered.filter((node) => node.id === 'filter').length, 1);
context.ensureCloudUiModuleStyle('workspace', ['modules/workspace-preview.css']);
assert(nodes.get('workspace').textContent.includes('.pfh-workspace'), 'missing modules still use the snapshot');
console.log('Cloud UI module checks passed: offline, stale cache, late updates and stable style ordering.');
