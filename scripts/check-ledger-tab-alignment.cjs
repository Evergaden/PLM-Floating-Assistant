const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../outputs/plm-material-summary.user.js'), 'utf8');
const start = source.indexOf('  function setupLedgerTabFusion(');
const shared = fs.readFileSync(path.join(__dirname, '../src/ui-components.module.js'), 'utf8');
const code = shared + '\n' + source.slice(start, source.indexOf('  function skuDataChangeAlertHtml(', start));
const style = new Map();
const indicator = { style: { setProperty(name, value) { style.set(name, value); } } };
function button(action, left, active) {
  const classes = new Set(active ? ['active', 'is-active'] : []);
  return {
    offsetLeft: left, offsetTop: 5, offsetWidth: 180, offsetHeight: 38,
    handlers: {}, dataset: { segment: action.slice('ledger-view-'.length) }, style: { setProperty() {} },
    setAttribute() {},
    getAttribute: () => action,
    addEventListener(name, handler) { this.handlers[name] = handler; },
    classList: {
      toggle(name, on) { if (on) classes.add(name); else classes.delete(name); },
      add(...names) { names.forEach(name => classes.add(name)); },
      remove(...names) { names.forEach(name => classes.delete(name)); },
      contains: name => classes.has(name),
    },
  };
}
const buttons = [button('ledger-view-design', 5, true), button('ledger-view-finalized', 185, false)];
const tabs = {
  clientLeft: 1, clientTop: 1,
  dataset: {},
  querySelector: selector => selector === '.pfh-ui-indicator' ? indicator : buttons.find(item => item.classList.contains('is-active')),
  querySelectorAll: () => buttons,
  setAttribute() {},
};
const detail = { querySelector: () => tabs };
let latestObserver;
const context = {
  AbortController,
  state: {},
  ResizeObserver: class {
    constructor(callback) { this.callback = callback; this.observed = []; latestObserver = this; }
    observe(node) { this.observed.push(node); }
    disconnect() { this.disconnected = true; }
  },
};
vm.createContext(context);
vm.runInContext(code, context);
context.setupLedgerTabFusion(detail);
assert.equal(style.get('left'), '4px', 'indicator shares button origin inside the tabs border');
assert.equal(style.has('top'), false);
assert.equal(style.has('height'), false);
assert.equal(style.get('width'), '180px');
assert.equal(style.has('bottom'), false);
assert.match(style.get('transition'), /^left .*cubic-bezier\(.25,1.2,.35,1\),width /);
const observer = latestObserver;
assert.equal(observer.observed.length, 3);
buttons[1].handlers.click();
assert.equal(style.get('left'), '184px');
assert.equal(buttons[1].classList.contains('is-active'), true);
buttons[1].offsetLeft = 235; buttons[1].offsetWidth = 230;
buttons[1].offsetHeight = 42; buttons[1].offsetTop = 7;
observer.callback();
assert.equal(style.get('left'), '234px');
assert.equal(style.get('width'), '230px');
assert.equal(style.has('top'), false);
assert.equal(style.has('height'), false);
const layout = fs.readFileSync(path.join(__dirname, '../cloudflare/plm-cloud-backup/ui-src/modules/ui-components.css'), 'utf8');
assert.match(layout, /\.pfh-ui-segments \.pfh-ui-indicator\s*\{[^}]*inset-block: var\(--pfh-segment-inset\)/);
context.setupLedgerTabFusion(detail);
assert.equal(observer.disconnected, true, 'old sizing observer is released');
const currentObserver = latestObserver;
context.setupLedgerTabFusion(null);
assert.equal(currentObserver.disconnected, true);
assert.equal(context.state.ledgerTabResizeObserver, null);
console.log('Ledger tab border alignment, switching, resizing, animation, and observer cleanup passed');
