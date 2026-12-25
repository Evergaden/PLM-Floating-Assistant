const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const postcss = require('../cloudflare/plm-cloud-backup/node_modules/postcss');
const domModule = require.resolve(process.env.PLM_DOM_MODULE || '../tmp/sku-render-check/node_modules/linkedom');
const { parseHTML } = require(domModule);
const { parse: parseSelector } = createRequire(domModule)('css-what');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const worker = 'cloudflare/plm-cloud-backup/';
const release = JSON.parse(read(worker + 'ui-src/release.json'));
const stylesheet = postcss.parse(read(worker + release.outputDirectory + '/ui-' + release.version + '.css'));
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

function specificity(tokens) {
  const weight = [0, 0, 0];
  for (const token of tokens) {
    if (token.type === 'tag') weight[2]++;
    if (token.type === 'attribute') weight[token.name === 'id' ? 0 : 1]++;
    if (token.type !== 'pseudo' || token.name === 'where') continue;
    if (Array.isArray(token.data)) {
      const strongest = token.data.map(specificity).sort(compare).at(-1);
      strongest.forEach((part, index) => { weight[index] += part; });
    } else weight[1]++;
  }
  return weight;
}

const colorRules = [];
stylesheet.walkRules((rule) => {
  if (rule.parent.type !== 'root') return;
  const declarations = rule.nodes.filter((node) => node.type === 'decl' &&
    (/^--pfh-/.test(node.prop) || ['background', 'background-color', 'color'].includes(node.prop)));
  if (!declarations.length) return;
  for (const selector of rule.selectors) {
    if (selector.includes('::')) continue;
    colorRules.push({ selector, weight: specificity(parseSelector(selector)[0]), declarations });
  }
});

const cache = new WeakMap();
function declarationsFor(element) {
  if (cache.has(element)) return cache.get(element);
  const result = new Map();
  function consider(d, weight) {
    const property = d.prop === 'background-color' ? 'background' : d.prop;
    const old = result.get(property);
    const priority = Number(Boolean(d.important));
    if (!old || priority > old.priority || (priority === old.priority && compare(weight, old.weight) >= 0)) {
      result.set(property, { value: d.value, weight, priority });
    }
  }
  for (const rule of colorRules) {
    let matches = false;
    try { matches = element.matches(rule.selector); } catch { /* Interactive pseudo-classes are inactive. */ }
    if (matches) rule.declarations.forEach((d) => consider(d, rule.weight));
  }
  postcss.parse('x{' + (element.getAttribute('style') || '') + '}').walkDecls((d) => consider(d, [100, 0, 0]));
  cache.set(element, result);
  return result;
}

function resolved(element, property) {
  const value = declarationsFor(element).get(property)?.value;
  if (!value) return element.parentElement && (property === 'color' || property.startsWith('--'))
    ? resolved(element.parentElement, property) : '';
  return replaceVariables(element, value);
}

function replaceVariables(element, value) {
  const start = value.indexOf('var(');
  if (start < 0) return value;
  let end = start + 4;
  let depth = 1;
  for (; depth; end++) {
    assert(end < value.length, 'unterminated CSS variable');
    if (value[end] === '(') depth++;
    if (value[end] === ')') depth--;
  }
  const variable = value.slice(start + 4, end - 1);
  const name = variable.split(',', 1)[0].trim();
  const fallback = variable.slice(name.length).replace(/^\s*,\s*/, '');
  const replacement = resolved(element, name) || fallback;
  return replaceVariables(element, value.slice(0, start) + replacement + value.slice(end));
}

const config = read('src/core-config.module.js');
function palette(id) {
  const line = config.split('\n').find((row) => row.includes('id: ' + id + ','));
  return Object.fromEntries(line.matchAll(/(\w+): '(#[\da-f]+)'/g)
    .map((match) => ['--pfh-theme-' + match[1].replace(/[A-Z]/g, (ch) => '-' + ch.toLowerCase()), match[2]]));
}
const state = { sizeImageFreeMode: false };
const carton = { length: 2, width: 3, height: 4 };
let data;
let spec;
let session;
const context = vm.createContext({
  state, getActiveSizeImageData: () => data, getSizeImageSpec: () => spec, getLabelSizeImageSpecs: () => [],
  ensureSizeImageSession: () => session, migrateLegacySizeImageResult() {}, hasTransparentSizeImageLabel: () => false,
  getFrontBackSizeImageSpecs: (specs) => specs,
  sizeImageControlsToggleIconHtml: () => '<svg></svg>',
  isNonChemicalCompositionProduct: () => false,
  formatSizeImageNumber: String, supportsFrontBackLabelLayout: () => false, escapeHtml: String,
  getSizeImageRemarks: () => ({ carton: '' }), syncSizeImageCartonRemark() {}, sizeImagePendingMatchHtml: () => '',
  getSizeImageSpecError: () => '未找到可用尺寸', sizeImageCustomModalHtml: () => '', sizeImageSettingsModalHtml: () => '',
  CLOUD_BACKUP_API_BASE: 'https://velvet.qzz.io', detailViewTabsHtml: () => '',
  productThumbHtml: () => '<img src="product.png" alt="商品图">',
});
vm.runInContext(read('src/icon-assets.module.js'), context);
const source = read('src/core-tools-size-image.module.js');
vm.runInContext(source.slice(source.indexOf('  function sizeImageViewHtml('), source.indexOf('  function syncSizeImageCartonRemark(')), context);

const shell = read('src/core-panel-views.module.js').match(/panel\.innerHTML = '(<div class="pfh-full">[^']+)'/)[1];
function render(theme = 'night') {
  const colors = palette(theme === 'night' ? 'NIGHT_THEME_ID' : "'default'");
  const html = '<div id="plm-floating-helper" data-view="sizeImage" data-pfh-theme="' + theme +
    '" style="' + Object.entries(colors).map(([name, value]) => name + ':' + value).join(';') + '">' + shell + '</div>';
  const { document } = parseHTML('<html><body>' + html + '</body></html>');
  document.querySelector('.pfh-heading strong').textContent = '浮绒';
  document.querySelector('.pfh-search').insertAdjacentHTML('afterend', '<button class="pfh-plan-badge">Free</button>');
  document.querySelector('.pfh-detail').innerHTML = context.sizeImageViewHtml();
  return (selector, property) => {
    const element = document.querySelector(selector);
    assert(element, 'rendered size workspace is missing ' + selector);
    return resolved(element, property);
  };
}

let paint = render();
assert.equal(paint('.pfh-heading strong', 'color'), '#eeedf7');
assert.equal(paint('.pfh-size-image-empty', 'background'), '#1c1d29');
data = { sku: 'SKU00067107', brand: 'AMZ' };
session = { flatResults: {}, labelRemarkTexts: {} };
paint = render();
for (const [selector, property, color] of [
  ['.pfh-size-image-hero', 'background', '#1c1d29'],
  ['.pfh-size-image-hero h3', 'color', '#eeedf7'],
  ['.pfh-size-image-status.is-error', 'background', '#3e2836'],
  ['.pfh-size-image-status.is-error', 'color', '#ffb4bb'],
  ['.pfh-size-image-controls', 'background', '#1c1d29'],
  ['.pfh-size-image-spec', 'background', '#232535'],
  ['.pfh-size-image-spec b', 'color', '#eeedf7'],
  ['.pfh-size-image-remark-editor', 'background', '#232535'],
  ['.pfh-size-image-options span', 'color', '#eeedf7'],
  ['.pfh-size-image-drop:disabled', 'background', '#232535'],
  ['.pfh-size-image-drop:disabled span:not(.pfh-icon)', 'color', '#acaec5'],
]) assert.equal(paint(selector, property), color, selector + ' ' + property);

spec = carton;
paint = render();
assert.equal(paint('.pfh-size-image-drop', 'background'), '#232535');
state.sizeImageBusySku = data.sku;
paint = render();
assert.equal(paint('.pfh-size-image-drop.is-processing', 'background'), '#302747');
assert.equal(paint('.pfh-size-image-status.is-processing span', 'color'), '#bdaaff');
state.sizeImageBusySku = '';
session.cartonResultDataUrl = 'data:image/png;base64,AA==';
paint = render();
assert.equal(paint('.pfh-size-image-status.is-ready', 'color'), '#8bdbaf');
assert.match(paint('.pfh-size-image-canvas-save', 'background'), /#6848bf/);
paint = render('default');
assert.equal(paint('.pfh-heading strong', 'color'), '#16163a');
assert.equal(paint('.pfh-size-image-hero h3', 'color'), '#21194f');
assert.match(paint('.pfh-size-image-hero', 'background'), /rgba\(255,255,255,\.82\)/);
console.log('Rendered heading and size workspace theme colors passed in light and night modes.');
