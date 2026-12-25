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
const deterministicMath = Object.create(Math);
deterministicMath.random = () => .5;
const context = vm.createContext({
  document, state, Math: deterministicMath, PANEL_ID: 'panel', LAUNCHER_ID: 'launcher', L: { mini: '浮绒', noDrawer: '' },
  window: {
    clearTimeout() {}, setTimeout: () => 1,
    requestAnimationFrame(fn) { frames.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame(id) { frames.delete(id); },
    matchMedia() { return { matches: reduced }; },
  },
  escapeHtml: String, ensurePanel: () => panel, positionLauncher() {}, applyThemeToView() {},
  makeLauncherDraggable() { draggableCount++; }, renderShell() {}, closeMyProfile() {},
  ensureLauncherMoveGuide() {},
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
assert.equal(frames.size, 1, 'idle motion starts once opening settles');
const idle = launcher.pfhLauncherEyes.idle;
idle.nextBlink = 1730;
runFrame(1716);
const idleShape = firstEye.getAttribute('d');
runFrame(1725);
assert.notEqual(firstEye.getAttribute('d'), idleShape, 'idle gaze moves independently of blinking');
runFrame(1730);
runFrame(1770);
assert(launcher.pfhLauncherEyes.progress < .9, 'the reference blink queue closes the eye');
assert.notEqual(firstEye.getAttribute('d'), idleShape, 'blink visibly changes the eye geometry');
runFrame(1880);
runFrame(2030);
runFrame(2160);
assert(launcher.pfhLauncherEyes.progress > .95, 'eyes reopen after the queued blink');
const eyePair = launcher.pfhLauncherEyes.eyes;
function slope(points) {
  const mx = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const my = points.reduce((sum, p) => sum + p[1], 0) / points.length;
  return points.reduce((sum, p) => sum + (p[0] - mx) * (p[1] - my), 0);
}
assert(slope(eyePair[0].expression) > 0 && slope(eyePair[1].expression) < 0, 'the alternate expression has the requested V-shaped eyes');
idle.nextExpression = 2200;
for (let time = 2200; time <= 3200; time += 100) runFrame(time);
assert(launcher.pfhLauncherEyes.expression > .95, 'idle motion changes to the alternate expression');
idle.nextExpression = 3300;
for (let time = 3300; time <= 4300; time += 100) runFrame(time);
assert(launcher.pfhLauncherEyes.expression < .05, 'the original expression returns');
idle.nextExpression = 4400;
for (let time = 4400; time <= 5400; time += 100) runFrame(time);
assert(launcher.pfhLauncherEyes.expression > .95);
context.collapsePanel(true);
assert.equal(launcher.getAttribute('aria-expanded'), 'false');
assert.equal(launcher.pfhLauncherEyes.idle, null, 'collapsing stops the idle loop');
assert.equal(frames.size, 1, 'only the closing transition is scheduled');
runFrame(5500);
runFrame(6200);
assert.equal(firstEye.getAttribute('d'), closedShape, 'closing returns to the rounded sleeping shape');
assert.equal(frames.size, 0, 'no idle frames run while collapsed');
assert.equal(launcher.pfhLauncherEyes.expression, 0, 'reopening starts from the original expression');
reduced = true;
context.expandPanel({ render: false });
assert.equal(frames.size, 1, 'explicit launcher animation still runs when the system reduces motion');
runFrame(6300);
runFrame(6450);
assert.notEqual(firstEye.getAttribute('d'), closedShape);
runFrame(7000);
assert.equal(frames.size, 1, 'idle animation continues after opening');
context.collapsePanel(true);
runFrame(7100);
runFrame(7800);
assert.equal(frames.size, 0, 'idle animation stops after closing');
assert.equal(context.ensureLauncher().querySelector('svg'), eyes, 'state changes retain the animated paths');
assert.equal(draggableCount, 1, 'state changes do not rebind dragging');
assert.doesNotMatch(css, /scaleY\(\.14\)/, 'the old flattened-eye rule is removed');
console.log('PASS: launcher changes expressions and blinks while expanded and stops on collapse');
