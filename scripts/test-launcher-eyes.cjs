const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require(process.env.PLM_DOM_MODULE || '../tmp/sku-render-check/node_modules/linkedom');
const source = fs.readFileSync(path.join(__dirname, '../src/core-panel-views.module.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../cloudflare/plm-cloud-backup/ui-src/modules/shared-layout.css'), 'utf8');
const start = source.indexOf('  function launcherEyePath(');
const end = source.indexOf('\n  function suppressPanelTooltips(', start);
assert(start >= 0 && end > start);
const { document } = parseHTML('<html><body><div id="panel" class="is-collapsed" style="display:none"></div></body></html>');
const panel = document.getElementById('panel');
const state = { expanded: false, launcherClickAt: 0, launcherSuppressClickUntil: 0 };
let draggableCount = 0;
let nextFrame = 0, reduced = false;
const frames = new Map();
const context = vm.createContext({
  document, state, PANEL_ID: 'panel', LAUNCHER_ID: 'launcher', L: { mini: '浮绒', noDrawer: '' },
  window: {
    clearTimeout() {}, setTimeout: () => 1,
    requestAnimationFrame(fn) { frames.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame(id) { frames.delete(id); },
    matchMedia() { return { matches: reduced }; },
  },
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
const firstEye = eyes.querySelector('path');
const closedShape = firstEye.getAttribute('d');
const runFrame = (time) => { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(fn => fn(time)); };
context.expandPanel({ render: false });
assert.equal(launcher.getAttribute('aria-expanded'), 'true');
assert.equal(frames.size, 1, 'opening schedules a frame');
runFrame(0);
runFrame(120);
assert.notEqual(firstEye.getAttribute('d'), closedShape, 'eye geometry changes during the transition');
const inProgress = firstEye.getAttribute('d');
context.collapsePanel(true);
assert.equal(frames.size, 1, 'reversing the transition cancels the previous frame');
runFrame(200);
runFrame(900);
assert.equal(firstEye.getAttribute('d'), closedShape, 'a reversed transition reaches the closed shape');
context.expandPanel({ render: false });
runFrame(1000);
runFrame(1120);
runFrame(1350);
assert(launcher.pfhLauncherEyes.progress > 1, 'opening has a visible spring overshoot');
runFrame(1700);
assert.notEqual(firstEye.getAttribute('d'), inProgress, 'eye geometry finishes opening');
assert.equal(frames.size, 0, 'the animation stops after settling');
context.collapsePanel(true);
assert.equal(launcher.getAttribute('aria-expanded'), 'false');
runFrame(1800);
runFrame(2500);
assert.equal(firstEye.getAttribute('d'), closedShape, 'closing returns to the rounded sleeping shape');
reduced = true;
context.expandPanel({ render: false });
assert.equal(frames.size, 1, 'explicit launcher animation still runs when the system reduces motion');
runFrame(2600);
runFrame(2750);
assert.notEqual(firstEye.getAttribute('d'), closedShape);
runFrame(3300);
assert.equal(frames.size, 0, 'the explicitly requested animation settles');
assert.equal(context.ensureLauncher().querySelector('svg'), eyes, 'state changes retain the animated paths');
assert.equal(draggableCount, 1, 'state changes do not rebind dragging');
assert.doesNotMatch(css, /scaleY\(\.14\)/, 'the old flattened-eye rule is removed');
console.log('PASS: launcher eyes animate with spring motion even when the system reduces motion');
