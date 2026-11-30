const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require(process.env.PLM_DOM_MODULE || '../tmp/sku-render-check/node_modules/linkedom');
const source = fs.readFileSync(path.join(__dirname, '../src/core-ledger-detail.module.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../cloudflare/plm-cloud-backup/ui-src/modules/sku-detail-layout.css'), 'utf8');
assert.match(css, /\.pfh-sku-ticket\s*\{[^}]*aspect-ratio:\s*3\s*\/\s*4/);
assert.match(css, /\.pfh-sku-ticket-art img\s*\{[^}]*object-fit:\s*cover/);
assert.match(css, /\.pfh-sku-ticket-identity\s*\{[^}]*inset:\s*auto 0 0/);
assert.match(css, /@media \(prefers-reduced-motion: no-preference\)\s*\{[^}]*animation:\s*pfhSkuTicketRock/);
assert.match(css, /\.pfh-sku-ticket-face\s*\{[^}]*transform-style:\s*preserve-3d/);
const { document, Event } = parseHTML('<html><body><main></main></body></html>');
const frames = [];
const motion = { matches: true, addEventListener(_, fn) { this.change = fn; } };
const ctx = vm.createContext({
  window: { matchMedia: () => motion, requestAnimationFrame: fn => frames.push(fn) },
  L: { noDrawer: '暂无产品信息', copyHint: '点击复制' },
  state: {}, resolveProductDevelopmentSkuIdentity: data => data,
  escapeHtml: value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
  iconHtml: () => '', formatSkuDetailPriority: value => value, extractDeveloperName: value => value,
  formatSkuDetailLinkLabel: url => url, getSkuListImageUrl: data => data.image, getLedgerThumbnailUrl: url => url + '?thumb',
});
vm.runInContext(source.slice(source.indexOf('  function productHeroSectionHtml('), source.indexOf('  function copywritingHeroSectionHtml(')), ctx);
const panel = document.querySelector('main');
const product = { sku: 'SKU00066837', brand: 'AMZ', name: '紧致肌肤滚珠精油', image: 'https://example.test/a.jpg',
  artPriority: 'P0-当天出', developerName: '陈杜昊', referenceUrl: 'https://example.test/ref' };
panel.innerHTML = ctx.productHeroSectionHtml(product, false);
const ticket = panel.querySelector('.pfh-sku-ticket');
for (const value of [product.brand, product.name, product.sku]) assert(ticket.textContent.includes(value));
assert.equal(ticket.querySelector('[data-action="copy-sku"]').textContent, product.sku);
assert.equal(ticket.querySelector('[data-action="sku-ticket-image-open"]').getAttribute('data-image-url'), product.image);
assert.equal(ticket.querySelector('img').getAttribute('data-local-image'), product.image);
assert.equal(ticket.querySelector('img').getAttribute('data-local-image-fallback'), product.image + '?thumb');
assert(ticket.querySelector('.pfh-sku-ticket-rock > .pfh-sku-ticket-face > .pfh-sku-ticket-identity'));
const rail = panel.querySelector('.pfh-sku-hero-rail');
assert(rail.textContent.includes(product.artPriority) && rail.textContent.includes(product.developerName));
assert.equal(rail.querySelector('a').getAttribute('href'), product.referenceUrl);
for (const action of ['open-detail', 'sku-edit-open', 'sku-detail-more']) assert(rail.querySelector('[data-action="' + action + '"]'));

ticket.getBoundingClientRect = () => ({ left: 10, top: 10, width: 100, height: 100 });
ctx.installSkuProductTicketMotion(panel);
function pointer(type, properties) {
  ticket.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), properties));
}
pointer('pointermove', { clientX: 90, clientY: 80, pointerType: 'mouse' });
pointer('pointermove', { clientX: 110, clientY: 10, pointerType: 'mouse' });
assert.equal(frames.length, 1);
frames.shift()();
assert.equal(ticket.style.getPropertyValue('--pfh-ticket-x'), '1.000');
assert.equal(ticket.style.getPropertyValue('--pfh-ticket-y'), '-1.000');
pointer('pointerout', { relatedTarget: ticket.querySelector('img') });
assert(ticket.hasAttribute('style'));
pointer('pointerout', { relatedTarget: rail });
assert(!ticket.hasAttribute('style'));
pointer('pointermove', { pointerType: 'touch' });
motion.matches = false;
motion.change();
pointer('pointermove', { pointerType: 'mouse' });
assert.equal(frames.length, 0);

ctx.state.skuEditMode = true;
panel.innerHTML = ctx.productHeroSectionHtml({ sku: 'OLD', name: '<旧款>' }, false);
assert(panel.querySelector('.pfh-sku-ticket').textContent.includes('<旧款>'));
assert(!panel.querySelector('[data-sku-ticket-motion], .pfh-sku-ticket-brand, .pfh-ticket-link-value'));
assert(panel.querySelector('[data-action="sku-edit-save"]') && panel.querySelector('[data-action="sku-edit-cancel"]'));
console.log('SKU ticket identity, actions, image fallback, pointer reset, touch and reduced motion passed.');
