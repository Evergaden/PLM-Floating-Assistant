const { FileReader } = require('./psd-layout-reader.cjs');

function readJpeg(reader) {
  if (reader.u16(0) !== 0xffd8) throw new Error('Invalid JPEG header');
  let offset = 2;
  let size = null;
  let resolution = null;
  let hasIcc = false;
  let components = null;
  while (offset + 4 <= reader.size && reader.u8(offset) === 0xff) {
    while (reader.u8(offset + 1) === 0xff) offset++;
    const marker = reader.u8(offset + 1);
    if (marker === 0xda || marker === 0xd9) break;
    const length = reader.u16(offset + 2);
    if (length < 2 || offset + 2 + length > reader.size) throw new Error('Malformed JPEG segment');
    const payload = offset + 4;
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame && length >= 8) {
      size = [reader.u16(payload + 3), reader.u16(payload + 1)];
      components = reader.u8(payload + 5);
    }
    if (marker === 0xe0 && length >= 14 && reader.str(payload, 5) === 'JFIF\0') {
      const unit = reader.u8(payload + 7);
      const factor = unit === 1 ? 1 : unit === 2 ? 2.54 : null;
      if (factor) resolution = [reader.u16(payload + 8) * factor, reader.u16(payload + 10) * factor];
    }
    if (marker === 0xe2 && length >= 14 && reader.str(payload, 12) === 'ICC_PROFILE\0') hasIcc = true;
    offset += 2 + length;
  }
  if (!size?.every(Boolean)) throw new Error('No JPEG frame dimensions found');
  return { size, resolution, hasIcc, components };
}

function readPng(reader) {
  if (reader.str(0, 8) !== '\x89PNG\r\n\x1a\n' || reader.str(12, 4) !== 'IHDR') {
    throw new Error('Invalid PNG header');
  }
  const size = [reader.u32(16), reader.u32(20)];
  let resolution = null;
  let hasIcc = false;
  let offset = 8;
  while (offset + 12 <= reader.size) {
    const length = reader.u32(offset);
    const name = reader.str(offset + 4, 4);
    const next = offset + 12 + length;
    if (next > reader.size) throw new Error('Malformed PNG chunk');
    if (name === 'IDAT' || name === 'IEND') break;
    if (name === 'pHYs' && length === 9 && reader.u8(offset + 16) === 1) {
      resolution = [reader.u32(offset + 8) * 0.0254, reader.u32(offset + 12) * 0.0254];
    }
    if (name === 'iCCP') hasIcc = true;
    offset = next;
  }
  return { size, resolution, hasIcc, components: null };
}

function readRaster(file, extension) {
  const reader = new FileReader(file);
  try {
    const result = extension === 'png' ? readPng(reader) : readJpeg(reader);
    const dpi = result.resolution?.map(value => Math.round(value * 1000) / 1000) ?? null;
    return {
      status: 'flattened-deliverable',
      canvasPx: result.size,
      canvasCm: dpi?.every(Boolean) ? result.size.map((value, index) => Math.round(value * 2540 / dpi[index]) / 1000) : null,
      dpi,
      hasIcc: result.hasIcc,
      channels: result.components,
    };
  } finally {
    reader.close();
  }
}

module.exports = { readRaster };
