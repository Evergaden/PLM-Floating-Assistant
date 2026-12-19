// Builds small Photoshop documents in memory, in the PSD layout and in the PSB large-document
// layout, and checks that the layer reader returns the visible text with names, group paths
// and counts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'product-development', 'pd-psd-text.module.js'), 'utf8');
const read = vm.runInNewContext(source + '\nproductDevelopmentReadPsdText', { TextDecoder });

const u16 = (value) => { const buffer = Buffer.alloc(2); buffer.writeUInt16BE(value); return buffer; };
const u32 = (value) => { const buffer = Buffer.alloc(4); buffer.writeUInt32BE(value); return buffer; };
const u64 = (value) => Buffer.concat([u32(0), u32(value)]);
const utf16 = (text) => Buffer.concat([u32(text.length), Buffer.from(text, 'utf16le').swap16()]);
const pad = (buffer) => Buffer.concat([buffer, Buffer.alloc((4 - buffer.length % 4) % 4)]);

// A tagged block: "8BIM" carries a 4-byte length, "8B64" an 8-byte one.
const block = (signature, tag, data, wide) => Buffer.concat([Buffer.from(signature), Buffer.from(tag), wide ? u64(data.length) : u32(data.length), data]);
// Engine data of a text layer, reduced to the "Txt " string the reader looks for.
const textData = (text) => Buffer.concat([
  u16(1), Buffer.alloc(48), u16(50), u32(16),
  u32(0), u32(0), Buffer.from('null'), u32(1),
  u32(0), Buffer.from('Txt '), Buffer.from('TEXT'), utf16(text),
]);

function layer(psb, options) {
  const { name = 'Layer', text = '', hidden = false, smart = false, divider = 0, bounds = [0, 0, 20, 80], wide = false, leading = [] } = options || {};
  const tag = (key, data) => block(wide ? '8B64' : '8BIM', key, pad(data), wide);
  const blocks = [];
  if (divider) blocks.push(tag('lsct', u32(divider)));
  blocks.push(...leading, tag('luni', utf16(name)));
  if (text) blocks.push(tag('TySh', text === true ? Buffer.alloc(8) : textData(text)));
  if (smart) blocks.push(tag('SoLd', Buffer.from('soLD')));
  const extra = Buffer.concat([u32(0), u32(0), pad(Buffer.concat([Buffer.from([name.length]), Buffer.from(name, 'latin1')])), ...blocks]);
  return Buffer.concat([
    ...bounds.map((value) => u32(value)), u16(4),
    ...[0, 1, 2, 3].map((id) => Buffer.concat([u16(id), psb ? u64(8) : u32(8)])),
    Buffer.from('8BIM'), Buffer.from('norm'), Buffer.from([255, 0, hidden ? 2 : 0, 0]),
    u32(extra.length), extra,
  ]);
}

// Layer records run from the bottom of the stack upwards.
function document(psb, records, settings) {
  const { version = psb ? 2 : 1 } = settings || {};
  const info = Buffer.concat([u16(records.length), ...records]);
  const mask = Buffer.concat([psb ? u64(info.length) : u32(info.length), info]);
  return Buffer.concat([
    Buffer.from('8BPS'), u16(version), Buffer.alloc(6), u16(4), u32(100), u32(100), u16(8), u16(3),
    u32(0), u32(0), psb ? u64(mask.length) : u32(mask.length), mask,
  ]);
}

function shim(buffer) {
  return {
    size: buffer.length,
    slice: (start, end) => ({
      arrayBuffer: async () => {
        const view = buffer.subarray(start, Math.min(end, buffer.length));
        return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength);
      },
    }),
  };
}

const artwork = (psb, options) => document(psb, [
  layer(psb, { name: '</Layer group>', divider: 3 }),
  layer(psb, { name: 'Draft', text: 'Lorem Ipsum', hidden: true }),
  layer(psb, { name: 'Title', text: 'PRODUCT NAME:\rFirming Roll-On', bounds: [10, 20, 30, 90] }),
  layer(psb, { name: 'Legal', text: 'MADE IN CHINA' }),
  layer(psb, { name: 'Artwork', smart: true }),
  layer(psb, { name: 'Info', divider: 1 }),
], options);

// Results come from another realm, so compare their plain data.
const plain = (value) => JSON.parse(JSON.stringify(value));

(async () => {
  const expected = {
    layers: [
      { name: 'Info / Legal', text: 'MADE IN CHINA', bounds: { top: 0, left: 0, bottom: 20, right: 80 } },
      { name: 'Info / Title', text: 'PRODUCT NAME:\nFirming Roll-On', bounds: { top: 10, left: 20, bottom: 30, right: 90 } },
    ],
    hiddenCount: 1,
    unreadableCount: 0,
    smartCount: 1,
  };
  assert.deepEqual(plain(await read(shim(artwork(false)))), expected, 'PSD');
  assert.deepEqual(plain(await read(shim(artwork(true)))), expected, 'PSB counts channels with 8-byte lengths');

  // PSB tags written as "8B64" with an 8-byte length, and a large tag whose declared length
  // leaves out the padding that follows it.
  const wide = await read(shim(document(true, [
    layer(true, { divider: 3, wide: true, name: '</Layer group>' }),
    layer(true, { name: 'Linked', smart: true, wide: true, leading: [Buffer.concat([block('8BIM', 'lnk2', Buffer.from('12345'), true), Buffer.alloc(3)])] }),
    layer(true, { name: 'Net', text: 'NET WT. 30G / 1.06 OZ', wide: true, bounds: [40, 50, 60, 140] }),
    layer(true, { divider: 1, wide: true, name: 'Panel' }),
  ])));
  assert.deepEqual(plain(wide), {
    layers: [{ name: 'Panel / Net', text: 'NET WT. 30G / 1.06 OZ', bounds: { top: 40, left: 50, bottom: 60, right: 140 } }],
    hiddenCount: 0,
    unreadableCount: 0,
    smartCount: 1,
  });

  const empty = { layers: [], hiddenCount: 0, unreadableCount: 0, smartCount: 0 };
  assert.deepEqual(plain(await read(shim(document(false, [])))), empty, 'a file without layers');
  const counted = plain(await read(shim(document(true, [
    layer(true, { name: 'Flat', text: true }),
    layer(true, { name: 'Hidden note', text: 'DRAFT ONLY', hidden: true }),
  ]))));
  assert.deepEqual(counted, { ...empty, hiddenCount: 1, unreadableCount: 1 }, 'unreadable and hidden text boxes are counted, not returned');

  await assert.rejects(read(shim(document(false, [], { version: 3 }))), /请选择 Photoshop PSD 文件（\.psd\/\.psb）/);
  await assert.rejects(read(shim(Buffer.from('not a Photoshop document, merely text'))), /请选择 Photoshop PSD 文件/);
  const truncated = artwork(true);
  await assert.rejects(read(shim(truncated.subarray(0, truncated.length - 40))), /图层数据不完整/);
  const oversized = artwork(false);
  // The file ends with the name tag of the top divider: 8 bytes of text, then its length.
  oversized.writeUInt32BE(1 << 30, oversized.length - 12);
  await assert.rejects(read(shim(oversized)), /图层数据不完整/);

  console.log('PSD and PSB layer text reading verified');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
