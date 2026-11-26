const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require(process.env.PLM_DOM_MODULE || '../tmp/sku-render-check/node_modules/linkedom');
const source = fs.readFileSync(path.join(__dirname, '../src/core-panel-views.module.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../cloudflare/plm-cloud-backup/ui-src/modules/shared-layout.css'), 'utf8');
const start = source.indexOf('  function ensureLauncher()');
const end = source.indexOf('\n  function suppressPanelTooltips(', start);
assert(start >= 0 && end > start);
const { document } = parseHTML('<html><body><div id="panel" class="is-collapsed" style="display:none"></div></body></html>');
const panel = document.getElementById('panel');
const state = { expanded: false, launcherClickAt: 0, launcherSuppressClickUntil: 0 };
let draggableCount = 0;
const context = vm.createContext({
  document, state, PANEL_ID: 'panel', LAUNCHER_ID: 'launcher', L: { mini: '浮绒', noDrawer: '' },
  window: { clearTimeout() {}, setTimeout: () => 1 },
  escapeHtml: String, ensurePanel: () => panel, positionLauncher() {}, applyThemeToView() {},
  makeLauncherDraggable() { draggableCount++; }, renderShell() {}, closeMyProfile() {},
  suppressPanelTooltips() {}, resetPanelActionHover() {},
  isPanelVisible: () => panel.style.display !== 'none' && !panel.classList.contains('is-collapsed'),
});
vm.runInContext(source.slice(start, end), context);
const launcher = context.ensureLauncher();
const eyes = launcher.querySelector('svg');
assert.equal(launcher.getAttribute('aria-expanded'), 'false');
assert.equal(eyes.getAttribute('fill'), 'currentColor');
assert.equal(eyes.querySelectorAll('path').length, 2, 'each eye can close around its own center');
assert.equal(launcher.textContent, '浮绒');
context.expandPanel({ render: false });
assert.equal(launcher.getAttribute('aria-expanded'), 'true');
context.collapsePanel(true);
assert.equal(launcher.getAttribute('aria-expanded'), 'false');
assert.equal(context.ensureLauncher().querySelector('svg'), eyes, 'state changes retain the animated paths');
assert.equal(draggableCount, 1, 'state changes do not rebind dragging');
assert.match(css, /aria-expanded="false"[^\{]*\.pfh-launcher-eyes path\s*\{[^}]*scaleY\(/);
assert.match(css, /prefers-reduced-motion:\s*reduce/);
console.log('PASS: launcher eyes follow panel state, retain the original paths, and respect reduced motion');
