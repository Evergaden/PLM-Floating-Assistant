const fs = require('fs');

const utf16 = new TextDecoder('utf-16be');
const macName = new TextDecoder('macintosh');
const PSB_PAD = new Set(['LMsk', 'Lr16', 'Lr32', 'Layr', 'Mt16', 'Mt32', 'Mtrn', 'Alph', 'FMsk', 'lnk2', 'FEid', 'FXid', 'PxSD']);

class FileReader {
  constructor(file) {
    this.size = fs.statSync(file).size;
    this.fd = fs.openSync(file, 'r');
    this.page = Buffer.alloc(0);
    this.offset = 0;
  }

  bytes(offset, length) {
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) ||
        offset < 0 || length < 0 || offset + length > this.size) {
      throw new RangeError('Read outside the Photoshop document');
    }
    if (offset >= this.offset && offset + length <= this.offset + this.page.length) {
      return this.page.subarray(offset - this.offset, offset - this.offset + length);
    }
    // Read the requested part of the file without allocating skipped image channels.
    const size = Math.min(this.size - offset, Math.max(length, 64 * 1024));
    const page = Buffer.allocUnsafe(size);
    let read = 0;
    while (read < size) {
      const count = fs.readSync(this.fd, page, read, size - read, offset + read);
      if (!count) throw new Error('Unexpected end of the Photoshop document');
      read += count;
    }
    this.offset = offset;
    this.page = page;
    return page.subarray(0, length);
  }

  need(end) { if (end > this.size) throw new RangeError('Read outside the Photoshop document'); }
  u8(offset) { return this.bytes(offset, 1)[0]; }
  u16(offset) { return this.bytes(offset, 2).readUInt16BE(); }
  i16(offset) { return this.bytes(offset, 2).readInt16BE(); }
  u32(offset) { return this.bytes(offset, 4).readUInt32BE(); }
  i32(offset) { return this.bytes(offset, 4).readInt32BE(); }
  o64(offset) { return this.bytes(offset, 8).readBigUInt64BE(); }
  f64(offset) { return this.bytes(offset, 8).readDoubleBE(); }
  str(offset, length) { return this.bytes(offset, length).toString('latin1'); }
  utf16(offset, length) { return utf16.decode(this.bytes(offset, length)).replace(/\0+$/, ''); }
  close() { fs.closeSync(this.fd); }
}

function readKey(r, o) {
  const n = r.u32(o);
  if (!n) return r.str(o + 4, 4);
  return r.u8(o + 4) === 0 ? r.utf16(o + 4, n * 2) : r.str(o + 4, n);
}
function afterKey(r, o) {
  const n = r.u32(o);
  return n && r.u8(o + 4) === 0 ? o + 4 + n * 2 : o + 4 + (n || 4);
}
function afterId(r, o) { return o + 4 + (r.u32(o) || 4); }

function readValue(r, o, depth) {
  if (depth > 60) throw new Error('descriptor nesting too deep');
  const type = r.str(o, 4);
  let p = o + 4;
  switch (type) {
    case 'TEXT': return [p + 4 + r.u32(p) * 2, r.utf16(p + 4, r.u32(p) * 2)];
    case 'enum': { const id = readKey(r, p); p = afterKey(r, p); const value = readKey(r, p); return [afterKey(r, p), { enum: id, value }]; }
    case 'long': return [p + 4, r.i32(p)];
    case 'doub': return [p + 8, r.f64(p)];
    case 'comp': return [p + 8, Number(r.o64(p))];
    case 'UntF': return [p + 12, { unit: r.str(p, 4), value: r.f64(p + 4) }];
    case 'UnFl': return [p + 12, { value: r.f64(p), unit: r.str(p + 8, 4) }];
    case 'bool': return [p + 1, Boolean(r.u8(p))];
    case 'alis': case 'tdta': case 'Pth ': { const n = r.u32(p); return [p + 4 + n, { raw: type, offset: p + 4, length: n }]; }
    case 'Objc': case 'GlbO': { const [end, d] = readDescriptor(r, p, depth + 1); return [end, { descriptor: d }]; }
    case 'VlLs': {
      const count = r.u32(p);
      const list = [];
      p += 4;
      for (let i = 0; i < count; i++) { const [end, value] = readValue(r, p, depth + 1); list.push(value); p = end; }
      return [p, list];
    }
    // A type reference may be followed by its value: a long index or a TEXT name.
    case 'type': {
      const n = r.u32(p);
      const name = r.utf16(p + 4, n * 2);
      p += 4 + n * 2;
      p = afterId(r, p);
      const out = { typeName: name };
      if (r.str(p, 4) === 'long') { out.index = r.i32(p + 4); p += 8; }
      return [p, out];
    }
    default: throw new Error('unknown descriptor type ' + JSON.stringify(type));
  }
}

function readDescriptor(r, o, depth) {
  const n = r.u32(o);
  const name = r.utf16(o + 4, n * 2);
  let p = o + 4 + n * 2;
  const classId = readKey(r, p);
  p = afterId(r, p);
  const count = r.u32(p);
  p += 4;
  const items = [];
  for (let i = 0; i < count; i++) {
    const key = readKey(r, p);
    p = afterKey(r, p);
    const [end, value] = readValue(r, p, depth + 1);
    items.push([key, value]);
    p = end;
  }
  return [p, { name, classId, items }];
}

const unwrap = (value) => (value && value.descriptor ? value.descriptor : value);
const val = (desc, key) => {
  const hit = desc && Array.isArray(desc.items) ? desc.items.find(([name]) => name === key) : null;
  return hit ? hit[1] : undefined;
};

const { parseEngine, engineStyles } = require('./photoshop-engine-data.cjs');

function readTySh(r, start, end) {
  const info = { error: null, styles: [] };
  try {
    if (end - start < 56) throw new Error('Truncated text-layer header');
    if (r.u16(start) !== 1 || r.u16(start + 50) !== 50 || r.u32(start + 52) !== 16) info.header = [r.u16(start), r.u16(start + 50), r.u32(start + 52)];
    // The transform matrix scales the stored font size: six doubles (xx, xy, yx, yy, tx, ty) after the version.
    info.transform = [0, 1, 2, 3, 4, 5].map((i) => r.f64(start + 2 + i * 8));
    const [descriptorEnd, desc] = readDescriptor(r, start + 56, 0);
    if (descriptorEnd > end) throw new Error('Text descriptor extends beyond its layer block');
    info.keys = desc.items.map(([key]) => key);
    info.text = String(val(desc, 'Txt ') || '').replace(/\r\n?|\u0003/g, '\n').trim();
    const shape = unwrap(val(desc, 'TextShape'));
    const orientation = (shape && val(shape, 'Ornt')) || val(desc, 'Ornt');
    info.orient = orientation && orientation.value ? orientation.value : '';
    const box = shape && val(shape, 'BoxBounds');
    info.box = Array.isArray(box) && box.length === 4 ? [box[2] - box[0], box[3] - box[1]] : null;
    const engine = val(desc, 'EngineData');
    const source = engine && engine.raw === 'tdta' ? r.str(engine.offset, engine.length) : '';
    info.engineLength = source.length;
    if (source) {
      const parsed = engineStyles(parseEngine(source));
      info.align = parsed.align;
      info.styles = parsed.sizes;
      info.fontSet = parsed.fontSet;
      info.paragraph = parsed.paragraph;
    }
  } catch (error) {
    info.error = error.message + ' << ' + String(error.stack).split(/\r?\n/).slice(1, 4).join(' | ');
  }
  return info;
}

function readImageResources(r, start, end) {
  let resolution = null;
  let embeddedIccVersion = null;
  const guides = [];
  let o = start;
  while (o + 12 <= end) {
    if (r.str(o, 4) !== '8BIM') break;
    const id = r.u16(o + 4);
    const nameLength = r.u8(o + 6);
    let p = o + 7 + nameLength;
    if ((nameLength + 1) % 2) p++;
    const size = r.u32(p);
    p += 4;
    if (p + size > end) break;
    if (id === 1005 && size >= 16) {
      resolution = { h: r.u32(p) / 65536, v: r.u32(p + 8) / 65536 };
    }
    if (id === 1039 && size >= 128 && r.str(p + 36, 4) === 'acsp') {
      embeddedIccVersion = [r.u8(p + 8), r.u8(p + 9) >> 4];
    }
    if (id === 1032 && size >= 16 && r.u32(p) === 1) {
      const count = Math.min(r.u32(p + 12), Math.floor((size - 16) / 5));
      for (let index = 0; index < count; index++) {
        const entry = p + 16 + 5 * index;
        const axis = r.u8(entry + 4);
        if (axis === 0 || axis === 1) guides.push({ axis: axis === 0 ? 'x' : 'y', px: r.i32(entry) / 32 });
      }
    }
    o = p + size + (size % 2);
  }
  return { resolution, guides, embeddedIccVersion };
}

function readLayerRecords(r, start, end, psb) {
  const count = Math.abs(r.i16(start));
  let o = start + 2;
  const records = [];
  for (let i = 0; i < count && o < end; i++) {
    const rec = { top: r.i32(o), left: r.i32(o + 4), bottom: r.i32(o + 8), right: r.i32(o + 12) };
    o += 16;
    const channels = r.u16(o);
    o += 2 + channels * (psb ? 10 : 6);
    rec.blend = r.str(o + 4, 4);
    rec.opacity = r.u8(o + 8);
    rec.flags = r.u8(o + 10);
    o += 12;
    const extraEnd = o + 4 + r.u32(o);
    o += 4;
    o += 4 + r.u32(o);
    o += 4 + r.u32(o);
    const nameLength = r.u8(o);
    rec.pascal = macName.decode(r.bytes(o + 1, nameLength));
    o += Math.ceil((nameLength + 1) / 4) * 4;
    rec.name = rec.pascal;
    rec.divider = 0;
    rec.keys = [];
    while (o + 12 <= extraEnd) {
      const signature = r.str(o, 4);
      if (signature !== '8BIM' && signature !== '8B64') {
        if (r.u8(o) === 0) { o++; continue; }
        rec.blockError = 'bad block signature ' + JSON.stringify(signature);
        break;
      }
      const key = r.str(o + 4, 4);
      const large = signature === '8B64' || PSB_PAD.has(key);
      const length = large ? Number(r.o64(o + 8)) : r.u32(o + 8);
      const dataStart = o + (large ? 16 : 12);
      const dataEnd = dataStart + length;
      rec.keys.push(key);
      if (key === 'luni' && length >= 4) rec.name = r.utf16(dataStart + 4, Math.min(r.u32(dataStart) * 2, 65536));
      else if (key === 'lsct') rec.divider = r.u32(dataStart);
      else if (key === 'lyid' && length >= 4) rec.id = r.u32(dataStart);
      else if (key === 'artb' || key === 'artd' || key === 'abdd') rec.artboard = true;
      else if (key === 'lsdk') rec.hiddenDivider = true;
      else if (key === 'TySh' || key === 'tySh') rec.text = true;
      else if (key === 'SoLd' || key === 'SoSE' || key === 'SoLE' || key === 'PlLd' || key === 'plLd') rec.smart = true;
      else if (key === 'vscg' || key === 'vogk' || key === 'vmsk') rec.shape = true;
      else if (key === 'lfx2') rec.effects = true;
      if (dataEnd > extraEnd) {
        rec.blockError = 'Layer block extends beyond its record';
        break;
      }
      if (key === 'TySh') { rec.textStart = dataStart; rec.textEnd = dataEnd; }
      // Layer blocks are padded to an even byte count; Photoshop writes multiples of four, other writers may not.
      o = dataEnd;
      if (!(psb && large && !PSB_PAD.has(key))) while (o + 12 <= extraEnd && r.u8(o) === 0) o++;
    }
    records.push(rec);
    o = extraEnd;
  }
  return records;
}

function parsePsd(r) {
  r.need(26);
  if (r.str(0, 4) !== '8BPS') throw new Error('not a PSD signature');
  const version = r.u16(4);
  if (version !== 1 && version !== 2) throw new Error('unsupported PSD version ' + version);
  const psb = version === 2;
  const height = r.u32(14);
  const width = r.u32(18);
  const depth = r.u16(22);
  let o = 26;
  o += 4 + r.u32(o);
  const resourceStart = o + 4;
  const resourceLength = r.u32(o);
  o = resourceStart + resourceLength;
  const resources = readImageResources(r, resourceStart, o);
  const layerMaskLength = psb ? Number(r.o64(o)) : r.u32(o);
  o += psb ? 8 : 4;
  const layerInfoLength = psb ? Number(r.o64(o)) : r.u32(o);
  let recordStart = o + (psb ? 8 : 4);
  let recordEnd = recordStart + layerInfoLength;
  const layerMaskEnd = o + layerMaskLength;
  if (depth === 16 || depth === 32) {
    let p = recordEnd;
    const found = [];
    while (p + 12 <= layerMaskEnd) {
      const signature = r.str(p, 4);
      if (signature !== '8BIM' && signature !== '8B64') { if (r.u8(p) === 0) { p++; continue; } break; }
      const large = signature === '8B64';
      const key = r.str(p + 4, 4);
      const length = large ? Number(r.o64(p + 8)) : r.u32(p + 8);
      const dataStart = p + (large ? 16 : 12);
      if (key === (depth === 16 ? 'Lr16' : 'Lr32')) { found.push(dataStart, dataStart + length); break; }
      p = dataStart + length;
    }
    if (found.length) [recordStart, recordEnd] = found;
    else [recordStart, recordEnd] = [0, 0];
  }
  const records = recordEnd > recordStart ? readLayerRecords(r, recordStart, recordEnd, psb) : [];
  return { version, psb, width, height, depth, colorMode: r.u16(24), records, ...resources };
}


module.exports = { FileReader, parsePsd, readTySh, readDescriptor, val, unwrap };
