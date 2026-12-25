const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../outputs/plm-material-summary.user.js'), 'utf8');
const extract = (first, next) => source.slice(source.indexOf('  function ' + first), source.indexOf('  ' + next, source.indexOf('  function ' + first)));
const metadataCode = extract('abbreviateExcelTraceName(', 'function buildExcelTraceWatermark(');
const pinyinStart = source.indexOf('  // <trace-name-pinyin-module>');
const pinyinCode = source.slice(pinyinStart, source.indexOf('  // </trace-name-pinyin-module>', pinyinStart));
const exportCode = extract('exportSizeImageCanvas(', "let sizeImageWorkerSource = '';");
const version = source.match(/const SCRIPT_VERSION = '([^']+)'/)[1];
const storage = new Map();
const context = {
  Date, TextEncoder, TextDecoder, SCRIPT_VERSION: version, state: {}, findCurrentPlmUserName: () => '张三', crypto: require('node:crypto').webcrypto,
  btoa: (value) => Buffer.from(value, 'binary').toString('base64'),
  atob: (value) => Buffer.from(value, 'base64').toString('binary'),
  GM_getValue: (key, fallback) => storage.has(key) ? storage.get(key) : fallback,
  GM_setValue: (key, value) => storage.set(key, value),
};
assert(!source.includes('// @require      https://cdn.jsdelivr.net/npm/pinyin-pro'));
assert(!pinyinCode.includes('pinyinLibrary') && pinyinCode.length < 6000, 'The dictionary must stay in the Worker');
vm.createContext(context);
vm.runInContext(pinyinCode + metadataCode + exportCode, context);
assert.equal(context.abbreviateExcelTraceName('张三'), 'U', 'Uncached Chinese names use the privacy-safe fallback until initials are cached');
context.saveTraceNameInitials('张三', 'ZS');
const trace = context.buildImageTraceWatermark(new Date(2026, 9, 5, 18, 12, 34));
assert.match(trace, /^PFH·[A-Za-z0-9_-]+$/);
assert.doesNotMatch(trace, /20261005|PFH · ZS/);
assert.equal(context.decodeImageTraceWatermark(trace), 'PFH · ZS · 20261005-181234 · v' + version);
assert.equal(context.decodeImageTraceWatermark(trace.replace('PFH·', 'pfh · ')), 'PFH · ZS · 20261005-181234 · v' + version, 'Decoder accepts the code with spaced prefix');
assert.equal(context.decodeImageTraceWatermark('PFH·AAAAAAAAAAAA'), '', 'Unknown codes do not reveal a record');
assert.equal(storage.has('plm-floating-helper:image-trace-lookup:v1'), false, 'Image trace codes do not create per-image local records');
for (const [name, initials] of [
  ['张小明', 'ZXM'], ['张小红', 'ZXH'], ['曾小贤', 'ZXX'], ['单田芳', 'STF'],
  ['仇英', 'QY'], ['区伟', 'OW'], ['欧阳娜娜', 'OYNN'], ['长孙无忌', 'ZSWJ'],
  ['Jane Doe', 'JD'], ['Élodie Dubois', 'ED'], ['John 张三', 'JZS'],
  ['', 'U'],
]) {
  if (/\p{Script=Han}/u.test(name)) context.saveTraceNameInitials(name, initials);
  assert.equal(context.abbreviateExcelTraceName(name), initials, name);
}
vm.runInContext(extract('buildExcelTraceWatermark(', 'function applyExcelTraceWatermark('), context);
assert.match(context.buildExcelTraceWatermark(new Date(2026, 9, 5, 18, 12, 34)), /PFH·ZS·/);
context.findCurrentPlmUserName = () => 'Jane Doe';
const janeCode = context.buildImageTraceWatermark();
assert.match(janeCode, /^PFH·[A-Za-z0-9_-]+$/);
assert.match(context.decodeImageTraceWatermark(janeCode), / · JD · /);
context.findCurrentPlmUserName = () => '';
const unknownCode = context.buildImageTraceWatermark();
assert.match(context.decodeImageTraceWatermark(unknownCode), / · U · /);

for (const size of [1600, 3000]) {
  let stamped = false, encoded = false, snapshot;
  const ctx = {
    globalAlpha: 0.8,
    save() { snapshot = this.globalAlpha; },
    restore() { this.globalAlpha = snapshot; },
    setTransform() {},
    fillText(text, x, y, maxWidth) {
      stamped = true;
      assert.equal(text, trace);
      assert.equal(x, size / 2);
      assert.ok(y < size && y > size * 0.98);
      assert.ok(maxWidth < size);
      assert.equal(this.globalAlpha, 0.2);
      assert.equal(this.fillStyle, '#c8c8c8');
    },
  };
  const canvas = { width: size, height: size, getContext: () => ctx, toDataURL() { assert.equal(stamped, true); encoded = true; return 'jpeg'; } };
  assert.equal(context.exportSizeImageCanvas(canvas, { traceWatermark: trace }), 'jpeg');
  assert.equal(ctx.globalAlpha, 0.8, 'canvas drawing state restored');
  assert.equal(encoded, true);
  encoded = false;
  assert.equal(context.exportSizeImageCanvas(canvas, { traceWatermark: trace, returnCanvas: true }), canvas);
  assert.equal(encoded, false, 'worker receives already watermarked canvas');
}
// Carton, single-label, and paired front/back label output paths use the same watermark export.
assert.equal((source.match(/return exportSizeImageCanvas\(canvas, renderOptions\);/g) || []).length, 3);
const moduleSource = fs.readFileSync(path.join(__dirname, '../src/parameter-image.module.js'), 'utf8');
assert.equal((moduleSource.match(/context.applyTraceWatermark\(canvas\)/g) || []).length, 1);
assert.ok(source.includes('renderOptions.traceWatermark = payload.traceWatermark;'));
console.log('Image trace metadata, faint drawing, canvas state, and main-thread/worker export checks passed');
