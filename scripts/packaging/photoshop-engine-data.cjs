// Decode the PostScript-like EngineData used by Photoshop text layers.
// Values: dictionaries become objects, arrays and {procedures} become arrays, /Names become "/Name".
function parseEngine(src) {
  let p = 0;
  const n = src.length;
  const ws = () => { while (p < n && /\s/.test(src[p])) p++; };
  const delimiter = /[\s<>[\]{}()\/]/;
  function readString() {
    p++;
    let depth = 1;
    let out = '';
    while (p < n) {
      const c = src[p++];
      if (c === '\\') {
        const e = src[p++];
        if (e === 'n') out += '\n';
        else if (e === 'r') out += '\r';
        else if (e === 't') out += '\t';
        else if (e === 'b') out += '\b';
        else if (e === 'f') out += '\f';
        else if (/[0-7]/.test(e)) {
          let oct = e;
          while (oct.length < 3 && /[0-7]/.test(src[p] || '')) oct += src[p++];
          out += String.fromCharCode(parseInt(oct, 8));
        } else out += e;
        continue;
      }
      if (c === '(') { depth++; out += c; continue; }
      if (c === ')') { depth--; if (!depth) break; out += c; continue; }
      out += c;
    }
    // Strings with a byte-order mark (FE FF) are UTF-16BE.
    if (out.length > 2 && out.charCodeAt(0) === 0xFE && out.charCodeAt(1) === 0xFF) {
      let text = '';
      for (let i = 2; i + 1 < out.length; i += 2) text += String.fromCharCode(out.charCodeAt(i) << 8 | out.charCodeAt(i + 1));
      return text;
    }
    return out;
  }
  function dict() {
    p += 2;
    const out = Object.create(null);
    for (;;) {
      ws();
      if (src[p] === '>' && src[p + 1] === '>') { p += 2; return out; }
      if (p >= n) throw new Error('unterminated dictionary');
      const key = value();
      if (typeof key !== 'string' || !key.startsWith('/')) throw new Error('invalid dictionary key');
      out[String(key).slice(1)] = value();
    }
  }
  function list(close) {
    p++;
    const out = [];
    for (;;) {
      ws();
      if (p >= n) throw new Error('unterminated list');
      const done = close === ']' ? src[p] === ']' : src[p] === '}';
      if (done) { p++; return out; }
      const before = p;
      out.push(value());
      if (p === before) throw new Error('stuck in list at ' + p + ' ' + JSON.stringify(src.slice(p, p + 20)));
    }
  }
  function value() {
    ws();
    const c = src[p];
    if (c === '<' && src[p + 1] === '<') return dict();
    if (c === '[') return list(']');
    if (c === '{') return list('}');
    if (c === '(') return readString();
    if (c === '/') {
      p++;
      let name = '';
      while (p < n && !delimiter.test(src[p])) name += src[p++];
      return '/' + name;
    }
    if (c === '<') {
      const end = src.indexOf('>', p);
      if (end < 0) throw new Error('unterminated hex string');
      const hex = src.slice(p + 1, end);
      p = end + 1;
      return { hex };
    }
    let word = '';
    while (p < n && !delimiter.test(src[p])) word += src[p++];
    if (!word) throw new Error('invalid EngineData value');
    if (word === 'true') return true;
    if (word === 'false') return false;
    if (/^-?\d+(?:\.\d+)?$/.test(word)) return Number(word);
    return word;
  }
  return value();
}

// Pull the layout facts of one text layer out of the parsed engine data.
function engineStyles(tree) {
  const out = { sizes: [], fontSet: [], align: '', paragraph: null };
  const resource = tree.ResourceDict || {};
  out.fontSet = (resource.FontSet || []).map((font) => (font && font.Name) || '');
  const engineDict = tree.EngineDict || {};
  const run = engineDict.StyleRun || {};
  const lengths = Array.isArray(run.RunLengthArray) ? run.RunLengthArray : [];
  out.sizes = (Array.isArray(run.RunArray) ? run.RunArray : []).map((entry, i) => {
    const data = (entry && entry.StyleSheet && entry.StyleSheet.StyleSheetData) || {};
    let color = null;
    if (Array.isArray(data.Color)) {
      const channels = data.Color.find((item) => Array.isArray(item) && item.includes('/Red'));
      if (channels) color = ['/Red', '/Green', '/Blue'].map((name) => channels[channels.indexOf(name) + 1]);
    }
    return {
      px: Number(data.FontSize),
      font: out.fontSet[data.Font] || '',
      length: lengths[i] == null ? 1 : lengths[i],
      color,
      fauxBold: Boolean(data.FauxBold),
      fauxItalic: Boolean(data.FauxItalic),
      tracking: Number(data.Tracking) || 0,
      leading: data.AutoLeading ? 'auto' : Number(data.Leading),
      horizontalScale: Number(data.HorizontalScale) || 100,
      verticalScale: Number(data.VerticalScale) || 100,
      underline: Boolean(data.Underline),
    };
  });
  const paragraphRun = engineDict.ParagraphRun || {};
  const first = Array.isArray(paragraphRun.RunArray) ? paragraphRun.RunArray[0] : null;
  const properties = first && first.ParagraphSheet && first.ParagraphSheet.Properties;
  out.paragraph = properties || null;
  out.align = properties && Number.isFinite(Number(properties.Justification)) ? ['L', 'R', 'C'][Number(properties.Justification)] : '';
  return out;
}

module.exports = { parseEngine, engineStyles };
