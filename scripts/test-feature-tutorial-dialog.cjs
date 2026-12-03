const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require(process.env.PLM_DOM_MODULE || '../tmp/sku-render-check/node_modules/linkedom');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const { document, window } = parseHTML('<html><body><div id="plm-floating-helper"></div></body></html>');
const panel = document.getElementById('plm-floating-helper');
const state = { expanded: true };
const names = ['size-image', 'parameter-image', 'batch-excel', 'single-excel'];
const context = vm.createContext({
  document, state, PANEL_ID: panel.id,
  CLOUD_BACKUP_API_BASE: 'https://velvet.qzz.io', escapeHtml: String,
});
const nativeCreateElement = document.createElement.bind(document);
let played = 0;
let paused = 0;
let released = 0;
document.createElement = (tag) => {
  const node = nativeCreateElement(tag);
  if (tag !== 'dialog') return node;
  node.showModal = () => {
    node.open = true;
    node.setAttribute('open', '');
    const video = node.querySelector('video');
    video.play = () => {
      played++;
      video.dispatchEvent(new window.Event('playing'));
      return Promise.resolve();
    };
    video.pause = () => { paused++; };
    video.load = () => { released++; };
  };
  node.close = () => {
    node.open = false;
    node.removeAttribute('open');
    node.dispatchEvent(new window.Event('close'));
  };
  return node;
};

vm.runInContext(read('src/icon-assets.module.js'), context);
const app = read('src/core-panel-views.module.js');
vm.runInContext(app.slice(app.indexOf('  function openFeatureTutorial('), app.indexOf('  function renderFirstRunTutorialModal(')), context);

for (const [index, name] of names.entries()) {
  panel.innerHTML = context.featureTutorialButtonHtml(name);
  const trigger = panel.querySelector('button');
  let focused = false;
  trigger.focus = () => { focused = true; };
  assert(!trigger.classList.contains('pfh-icon'));
  assert.equal(trigger.getAttribute('aria-haspopup'), 'dialog');
  context.openFeatureTutorial(trigger);
  context.openFeatureTutorial(trigger);
  assert.equal(panel.querySelectorAll('dialog[open]').length, 1);
  const dialog = panel.querySelector('dialog');
  const video = dialog.querySelector('video');
  const play = dialog.querySelector('.pfh-feature-tutorial-play');
  assert.equal(video.src, 'https://velvet.qzz.io/tutorials/v1/' + name + '.mp4');
  assert.equal(video.getAttribute('preload'), 'none');
  assert(!video.hasAttribute('autoplay'));
  assert.equal(played, index);
  play.click();
  assert.equal(played, index + 1);
  assert.equal(play.hidden, true);
  dialog.querySelector('.pfh-modal-close').click();
  assert.equal(panel.querySelector('dialog'), null);
  assert(!video.hasAttribute('src'));
  assert.equal(paused, index + 1);
  assert.equal(released, index + 1);
  assert(focused);
}

console.log('All four tutorials open one dialog, play on click and release video and focus on close.');
