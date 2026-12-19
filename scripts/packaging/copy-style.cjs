const rules = [
  ['productName', /^PRODUCT\s+NAME\s*[:：]?/i],
  ['functionsHeading', /^FUNCTIONS?\|/i],
  ['activeIngredients', /^ACTIVE\s+INGREDIENTS?\s*[:：]?/i],
  ['inactiveIngredients', /^INACTIVE\s+INGREDIENTS?\s*[:：]?/i],
  ['ingredients', /^INGREDIENTS?\s*[:：]?/i],
  ['directionsMultilingual', /^(?:SAFE USE|DIRECTIONS|HOW TO USE)\|/i],
  ['directions', /^(?:DIRECTIONS(?: OF SAFE USE)?|HOW TO USE|SAFE USE)\s*[:：]/i],
  ['warning', /^(?:WARNINGS?|CAUTION)\s*[:：]/i],
  ['email', /^E\s*-?\s*MAIL\s*[:：]/i],
  ['netContent', /^(?:NET(?:\s+(?:WT|VOL|CONTENT))?\s*[:：]|\d+(?:\.\d+)?\s*(?:ML|G)\s*\/)/i],
  ['origin', /^(?:MADE\s+IN\b|COUNTRY\s+OF\s+ORIGIN\s*[:：])/i],
  ['shelfLife', /^SHELF\s+LIFE\s*[:：]/i],
  ['distributedBy', /^DISTRIBUTED\s+BY\s*[:：]/i],
  ['address', /^ADDRESS\s*[:：]/i],
];

function fieldsFromLayer(text) {
  const fields = [];
  let gap = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) { gap = true; continue; }
    const pair = rules.find(([, pattern]) => pattern.test(line));
    if (pair) {
      const [key, pattern] = pair;
      const heading = line.match(pattern)[0];
      const titleOnly = /[:：]$/.test(heading.trim()) && !line.slice(heading.length).trim();
      if (!fields.some(field => field.key === key)) fields.push({
        key, arrangement: titleOnly ? 'above' : 'inline', gap,
        ...(heading.endsWith(':') || heading.endsWith('：') ? { inlineSpace: /^\s/.test(line.slice(heading.length)) } : {}),
      });
      if (key === 'netContent' && /\bMADE\s+IN\b/i.test(line) && !fields.some(field => field.key === 'origin')) {
        fields.push({ key: 'origin', arrangement: 'inline', sameLine: true });
      }
    } else if ((line.match(/;/g)?.length || 0) >= 8 && !fields.some(field => field.key === 'functions')) {
      fields.push({ key: 'functions', gap });
    }
    gap = false;
  }
  return fields;
}

function typography(layer) {
  const styles = layer.styles?.filter(style => style.effectiveSizePt > 0);
  if (!styles?.length) return null;
  const base = styles.reduce((a, b) => a.length >= b.length ? a : b);
  if (!/Arial/.test(base.font)) return null;
  return {
    fontFamily: 'Arial',
    pointSize: Math.round(base.effectiveSizePt * 100) / 100,
    lineRatio: typeof base.leading === 'number' && base.leading > 0 ? Math.max(1, Math.min(1.5, base.leading / base.px)) : 1.18,
    alignment: layer.alignment === 'C' ? 'center' : layer.alignment === 'R' ? 'right' : 'left',
  };
}

function archivedCopySlots(row, frames) {
  const slots = [];
  const clusters = row.splitCopyCandidates || [];
  const representativeLayers = new Set(clusters.flatMap(item => item.sourceLayerIndices));
  const usable = row.layers.filter(layer => layer.visible && layer.text && layer.boundsCm &&
    layer.orientation === 'horizontal' && !representativeLayers.has(layer.index));
  for (const layer of usable) {
    const fields = fieldsFromLayer(layer.text);
    const type = typography(layer);
    if (!fields.length || !type) continue;
    const [left, top, right, bottom] = layer.boundsCm;
    const frame = frames.find(([x1, y1, x2, y2]) => left >= x1 - 0.05 && top >= y1 - 0.05 && right <= x2 + 0.05 && bottom <= y2 + 0.05);
    if (!frame || right - left < 0.5 || bottom - top < 0.05) continue;
    const bottomBound = clusters.reduce((next, item) => {
      const headline = row.layers.find(other => other.index === item.sourceLayerIndices[0]);
      const b = headline?.boundsCm;
      return b && b[0] < right && b[1] >= bottom && b[1] <= frame[3] ? Math.min(next, b[1] - 0.035) : next;
    }, Math.min(bottom + 0.16, frame[3] - 0.045));
    slots.push({
      fields,
      boundsCm: [left, top, Math.min(right + 0.055, frame[2] - 0.045), Math.max(bottom, bottomBound)],
      type,
    });
  }
  for (const cluster of clusters) {
    const [country, marker, body] = cluster.sourceLayerIndices.map(index => row.layers.find(layer => layer.index === index));
    const type = typography(body);
    const headingType = typography(country);
    if (!type || !headingType) continue;
    const frame = frames.find(([x1, y1, x2, y2]) => body.boundsCm[0] >= x1 - 0.04 && country.boundsCm[1] >= y1 && body.boundsCm[2] <= x2 + 0.04 && body.boundsCm[3] <= y2 + 0.04);
    if (!frame) continue;
    const [left, top, right, bottom] = body.boundsCm;
    const key = cluster.region.toLowerCase() + 'Rep';
    const adjacent = clusters.map(item => row.layers.find(layer => layer.index === item.sourceLayerIndices[2])).filter(other => other && other.boundsCm[1] < bottom + 0.05 && other.boundsCm[3] > top - 0.05);
    const rightLimit = adjacent.reduce((limit, other) => other.boundsCm[0] >= right - 0.02 ? Math.min(limit, other.boundsCm[0] - 0.03) : limit, frame[2] - 0.06);
    const bottomLimit = clusters.reduce((limit, item) => {
      const b = row.layers.find(layer => layer.index === item.sourceLayerIndices[0])?.boundsCm;
      return b && b[0] >= left - 0.05 && b[0] < right && b[1] >= bottom - 0.02 ? Math.min(limit, b[1] - 0.035) : limit;
    }, frame[3] - 0.05);
    slots.push({
      fields: [{ key }], part: 'title', type: headingType,
      boundsCm: [country.boundsCm[0], country.boundsCm[1], Math.min(marker.boundsCm[2] + 0.12, frame[2]), top - 0.025],
    }, {
      fields: [{ key }], part: 'body', type,
      boundsCm: [left, top, Math.min(right + 0.26, rightLimit), Math.min(bottom + 0.16, bottomLimit)],
    });
  }
  return slots.filter(slot => slot.boundsCm[2] > slot.boundsCm[0] && slot.boundsCm[3] > slot.boundsCm[1]);
}

module.exports = { archivedCopySlots, fieldsFromLayer };
