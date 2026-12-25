// Shared with the SKU SVG downloaded from PLM.
function escapeBarcodeText(value) {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

const CODE128_PATTERNS = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
function encodeSkuCode128B(value) {
  const text = String(value || '').trim();
  if (!text) throw new Error('SKU 不能为空');
  if (!/^[\x20-\x7e]+$/.test(text)) throw new Error('SKU 含有 Code 128 不支持的字符');
  const values = [104];
  let checksum = 104;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index) - 32;
    values.push(code);
    checksum += code * (index + 1);
  }
  values.push(checksum % 103);
  return { value: text, pattern: values.map((code) => CODE128_PATTERNS[code]).concat(CODE128_PATTERNS[106]).join('') };
}

function buildSkuBarcodeSvg(value, viewport) {
  const encoded = encodeSkuCode128B(value);
  const width = viewport?.width ?? '198.463pt';
  const height = viewport?.height ?? '60.4398pt';
  const format = (number) => Number(number.toFixed(4));
  const moduleWidth = 1.13;
  const barReduction = 0.13;
  const barStartX = 11.268;
  const barY = 9.8218;
  const barHeight = 36.01;
  let moduleOffset = 0;
  let isBar = true;
  const bars = [];
  for (const token of encoded.pattern) {
    const modules = Number(token);
    if (isBar) {
      bars.push('<rect x="' + format(barStartX + moduleOffset * moduleWidth) + '" y="' + barY + '" width="' + format(modules * moduleWidth - barReduction) + '" height="' + barHeight + '"></rect>');
    }
    moduleOffset += modules;
    isBar = !isBar;
  }
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 198.463 60.4398">' +
    '<rect width="198.463" height="60.4398" fill="#fff"></rect>' +
    '<rect x="11.203" y="9.8218" width="176.28" height="45.01" fill="#fff"></rect>' +
    '<g fill="#000">' + bars.join('') + '</g>' +
    '<rect x="77.343" y="46.8318" width="44" height="8" fill="#fff"></rect>' +
    '<text x="77.3433" y="54.0306" fill="#000" font-family="SimSun, Songti SC, serif" font-size="8pt" font-weight="400" textLength="44" lengthAdjust="spacingAndGlyphs">' + escapeBarcodeText(encoded.value) + '</text>' +
    '</svg>';
}

export { buildSkuBarcodeSvg };
