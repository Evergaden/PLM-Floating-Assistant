const fs = require('node:fs');
const path = require('node:path');
const { FileReader, parsePsd, readTySh } = require('./psd-layout-reader.cjs');

const artifactKinds = [
  ['carton', /纸盒|彩盒|外盒/],
  ['label', /标签|盖标|底标|前标|后标|背标|贴标/],
  ['printing', /印刷|丝印|移印|烫印/],
  ['insert', /内卡|说明书|插卡/],
];

function identifyArtwork(relativePath) {
  const name = path.basename(relativePath);
  const designKind = artifactKinds.find(([, pattern]) => pattern.test(name))?.[0];
  const isReference = /效果图|尺寸图|参数图|渲染图|竞品|侵权|主图/.test(name);
  const isArchived = /(?:^|\/)03\s*纸盒标签(?:\/|$)/.test(relativePath);
  if (isReference) return { kind: 'reference', isArchived };
  return { kind: designKind || (isArchived ? 'unclassified-packaging' : 'other'), isArchived };
}

function extractDimensions(name) {
  const dimensions = [];
  const pattern = /\d+(?:\.\d+)?(?:\s*[xX×＊*]\s*\d+(?:\.\d+)?){1,5}\s*(cm|mm|厘米|毫米)/giu;
  for (const match of name.matchAll(pattern)) {
    const mm = /^(mm|毫米)$/i.test(match[1]);
    dimensions.push(match[0].slice(0, -match[1].length).trim().split(/\s*[xX×＊*]\s*/).map(value => Number(value) / (mm ? 10 : 1)));
  }
  return dimensions;
}

const fieldPatterns = [
  ['productName', /\bPRODUCT\s*NAME\b|品名/i],
  ['functions', /\bFUNCTIONS?\b|\bCLAIMS?\b|功效/i],
  ['ingredients', /\b(?:ACTIVE\s+|INACTIVE\s+)?INGREDIENTS?\b|成分/i],
  ['directions', /\bDIRECTIONS?\b|\bSAFE\s*USE\b|\bHOW\s+TO\s+USE\b|使用方法/i],
  ['warnings', /\bWARNINGS?\b|\bCAUTION\b|警示/i],
  ['distributor', /\bDISTRIBUT(?:ED|OR)\b|经销商/i],
  ['representative', /\b(?:EU|UK|US)[\s|:-]*REP\b|欧代|英代|美代/i],
  ['origin', /\bMADE\s+IN\b|\bCOUNTRY\s+OF\s+ORIGIN\b|产地/i],
  ['shelfLife', /\bSHELF\s+LIFE\b|保质期/i],
  ['lotAndDate', /\b(?:MFG|MFD|EXP|BATCH|LOT)\b|批号|生产日期/i],
  ['netContent', /\bNET\b[^\n]{0,8}\b(?:WT|VOL|CONTENT)\b|\d\s*(?:ml|fl\.?\s*oz)\b|净含量/i],
  ['barcode', /条码|BARCODE/i],
];

function copyFields(text) {
  return fieldPatterns.filter(([, pattern]) => pattern.test(text)).map(([key]) => key);
}

function namedFace(text) {
  text = text.replace(/[_-]+/g, ' ');
  const matches = [
    ['front', /正面|前标|\bfront\b|\bidentity\b/i],
    ['back', /背面|后标|背标|\bback\b|\brear\b/i],
    ['side', /侧面|左侧|右侧|\bside\b|\bleft panel\b|\bright panel\b/i],
    ['top', /顶部|顶面|盖标|\btop panel\b/i],
    ['bottom', /底部|底面|底标|\bbottom panel\b/i],
    ['wrap', /环绕|\bwrap\b/i],
  ].filter(([, pattern]) => pattern.test(text));
  return matches.length === 1 ? matches[0][0] : null;
}

function panelGeometry(kind, dimensions, cm, guides) {
  const guideAxes = {
    x: [...new Set(guides.filter(guide => guide.axis === 'x').map(guide => guide.px))].sort((a, b) => a - b),
    y: [...new Set(guides.filter(guide => guide.axis === 'y').map(guide => guide.px))].sort((a, b) => a - b),
  };
  if (kind !== 'carton' || dimensions.length !== 1 || dimensions[0].length !== 3 || !cm) {
    return { guideAxes, carton: null };
  }
  const [length, width, height] = dimensions[0];
  const formula = [2 * (length + width) + 1, height + 2 * width + 4];
  const offsets = [cm, cm.slice().reverse()].map(sides => sides.map((value, axis) => rounded(value - formula[axis])));
  const rotation = offsets[0].map(Math.abs).reduce((a, b) => a + b) <= offsets[1].map(Math.abs).reduce((a, b) => a + b) ? 0 : 90;
  const deviationCm = offsets[rotation === 0 ? 0 : 1];
  return {
    guideAxes,
    carton: {
      sizeCm: [length, width, height],
      shape: Math.abs(length - width) <= 0.03 ? 'square-cross-section' : Math.max(length, width) > 3 * Math.min(length, width) ? 'slim-cross-section' : 'rectangular-cross-section',
      formulaCanvasCm: formula.map(rounded),
      formulaCanvasFits: deviationCm.every(value => Math.abs(value) <= 0.3),
      formulaRotation: rotation,
      deviationCm,
    },
  };
}

const rounded = value => Math.round(value * 1000) / 1000;

function guidePanels(document) {
  const carton = document.geometry?.carton;
  if (!carton?.formulaCanvasFits || !document.canvasCm || !document.dpi?.every(Boolean)) return null;
  const rotated = carton.formulaRotation === 90;
  const [length, width, height] = carton.sizeCm;
  const toCm = (px, axis) => px / document.dpi[axis] * 2.54;
  const across = document.geometry.guideAxes[rotated ? 'y' : 'x'].map(px => toCm(px, rotated ? 1 : 0));
  const down = document.geometry.guideAxes[rotated ? 'x' : 'y'].map(px => toCm(px, rotated ? 0 : 1));
  const matchGuide = (axis, position) => axis.reduce((best, value) => {
    return Math.abs(position - value) < Math.abs(position - best) ? value : best;
  }, Infinity);
  const expectedFolds = [0.5, 0.5 + width, 0.5 + width + length, 0.5 + 2 * width + length, 0.5 + 2 * (width + length)];
  const folds = expectedFolds.map(position => matchGuide(across, position));
  const expectedBody = [2 + width, 2 + width + height];
  const body = expectedBody.map(position => matchGuide(down, position));
  const matches = (actual, expected) => actual.every((value, index) => Math.abs(value - expected[index]) <= 0.08);
  if (!matches(folds, expectedFolds) || !matches(body, expectedBody)) return null;
  const panels = folds.slice(0, -1).map((left, index) => {
    const right = folds[index + 1];
    const [top, bottom] = body;
    const bounds = rotated ? [top, left, bottom, right] : [left, top, right, bottom];
    return { number: index + 1, boundsCm: bounds.map(rounded), fields: new Set(), namedFaces: new Set(), panelArtwork: [] };
  });
  for (const layer of document.layers.filter(layer => layer.visible && layer.boundsCm && !['group', 'artboard'].includes(layer.kind))) {
    const [x1, y1, x2, y2] = layer.boundsCm;
    const area = (x2 - x1) * (y2 - y1);
    if (area <= 0) continue;
    for (const panel of panels) {
      const [left, top, right, bottom] = panel.boundsCm;
      const intersection = Math.max(0, Math.min(x2, right) - Math.max(x1, left)) * Math.max(0, Math.min(y2, bottom) - Math.max(y1, top));
      if (intersection / area < 0.8) continue;
      layer.panel = panel.number;
      for (const field of layer.fields || []) panel.fields.add(field);
      if (layer.faceName) panel.namedFaces.add(layer.faceName);
      if (['pixel', 'smart-object'].includes(layer.kind) && intersection / ((right - left) * (bottom - top)) >= 0.9) {
        panel.panelArtwork.push({ sourceLayerIndex: layer.index, kind: layer.kind, faceName: layer.faceName });
      }
      break;
    }
  }
  return panels.map(panel => ({ ...panel, fields: [...panel.fields].sort(), namedFaces: [...panel.namedFaces].sort() }));
}

function labelLayout(document) {
  if (document.kind !== 'label' || !document.canvasCm || !document.dpi?.every(Boolean)) return null;
  const [width, height] = document.canvasCm;
  const candidates = document.layers.filter(layer => {
    const bounds = layer.boundsCm;
    return layer.visible && bounds && layer.kind === 'smart-object' && /(?:^|[_ -])(?:label|front)(?:[_ -]|$)|正面|标签/.test(layer.name.toLowerCase())
      && bounds[0] >= -0.05 && bounds[1] >= -0.05 && bounds[2] <= width + 0.05 && bounds[3] <= height + 0.05
      && bounds[2] - bounds[0] >= width * 0.22 && bounds[3] - bounds[1] >= height * 0.8;
  });
  if (candidates.length !== 1) return null;
  const artwork = candidates[0];
  const [left, top, right, bottom] = artwork.boundsCm;
  const usable = document.layers.filter(layer => layer.visible && layer.text && layer.boundsCm && layer.fields?.length);
  const otherSide = right <= width * 0.68 && left <= width * 0.15
    ? usable.filter(layer => layer.boundsCm[0] >= right)
    : left >= width * 0.32 && right >= width * 0.85
      ? usable.filter(layer => layer.boundsCm[2] <= left)
      : [];
  if (!otherSide.length) return null;
  const copyBounds = (right <= otherSide[0].boundsCm[0])
    ? [right + Math.min(0.22, width * 0.035), 0.16, width - 0.16, height - 0.16]
    : [0.16, 0.16, left - 0.16, height - 0.16];
  const clusterIndices = new Set(document.splitCopyCandidates.flatMap(cluster => cluster.sourceLayerIndices));
  const mainLayers = otherSide.filter(layer => !clusterIndices.has(layer.index));
  const fields = new Set(mainLayers.flatMap(layer => layer.fields));
  const text = mainLayers.map(layer => layer.text).join('\n');
  const labels = [
    ['productName', fields.has('productName')],
    ['functions', fields.has('functions') || (text.match(/;/g)?.length ?? 0) >= 8],
    ['activeIngredients', /\bACTIVE\s+INGREDIENTS?\b/i.test(text)],
    ['inactiveIngredients', /\bINACTIVE\s+INGREDIENTS?\b/i.test(text)],
    ['ingredients', fields.has('ingredients')],
    ['directions', fields.has('directions')],
    ['warning', fields.has('warnings')],
    ['netContent', fields.has('netContent')],
    ['origin', fields.has('origin')],
    ['shelfLife', fields.has('shelfLife')],
    ['distributedBy', fields.has('distributor')],
    ['address', /\bADDRESS\b/i.test(text)],
    ['email', /\be[- ]?mail\b/i.test(text)],
  ];
  const copyFields = labels.filter(([, applies]) => applies).map(([key]) => key);
  if (!copyFields.length) return null;
  const separateReps = document.splitCopyCandidates.map(cluster => {
    const source = document.layers.filter(layer => cluster.sourceLayerIndices.includes(layer.index));
    const bounds = source.map(layer => layer.boundsCm);
    return { key: cluster.region.toLowerCase() + 'Rep', left: Math.min(...bounds.map(box => box[0])), top: Math.min(...bounds.map(box => box[1])) };
  }).filter(slot => slot.left >= copyBounds[0] - 0.02 && slot.left < copyBounds[2] && slot.top >= copyBounds[1] + 0.5 && slot.top < copyBounds[3])
    .sort((a, b) => a.left - b.left);
  let representativeSlots = [];
  if (separateReps.length >= 2 && separateReps.at(-1).left - separateReps[0].left > 0.75) {
    // A horizontal row of REP boxes, detected from separate country, REP and address frames.
    const rowTop = Math.min(...separateReps.map(slot => slot.top));
    if (separateReps.every(slot => slot.top - rowTop <= 0.15)) {
      copyBounds[3] = rowTop - 0.06;
      representativeSlots = separateReps.map((slot, index) => ({
        key: slot.key,
        boundsCm: [slot.left, rowTop, (separateReps[index + 1]?.left ?? copyBounds[2]) - 0.08, height - 0.16].map(rounded),
      }));
    }
  }
  if (!representativeSlots.length && (fields.has('representative') || separateReps.length)) copyFields.push('euRep', 'ukRep', 'usRep');
  return {
    frontBoundsCm: [left, top, right, bottom].map(rounded),
    copyBoundsCm: copyBounds.map(rounded),
    sourceLayerIndex: artwork.index,
    copyLayerIndices: otherSide.map(layer => layer.index),
    copyFields,
    representativeSlots,
  };
}

function templateStructure(row) {
  const name = path.basename(row.path);
  if (row.kind === 'carton') {
    if (/开窗/.test(name)) return 'windowed';
    if (/飞机盒/.test(name)) return 'mailer';
    if (/抽屉/.test(name)) return 'drawer';
    return row.geometry?.bodyPanels ? 'four-panel-guides' : 'carton-review';
  }
  if (row.kind === 'label') {
    if (/异形/.test(name)) return 'custom-contour';
    if (/圆弧/.test(name)) return 'curved';
    if (/圆形/.test(name)) return 'round';
    if (/盖标|顶标/.test(name)) return 'lid';
    if (/底标/.test(name)) return 'bottom';
    if (/前标|背标|后标|双标/.test(name)) return 'split-label';
    return 'unverified-outline';
  }
  if (row.kind === 'printing') {
    if (/软管|牙膏/.test(name)) return 'tube-print';
    if (/瓶/.test(name)) return 'bottle-print';
    if (/棒|笔/.test(name)) return 'small-print';
    return 'printing-review';
  }
  return null;
}

function documentDpi(value) {
  return Number.isFinite(value) && value > 1 && value < 10000 ? rounded(value) : null;
}

function splitRepresentativeClusters(layers) {
  const byGroup = new Map();
  for (const layer of layers) {
    if (layer.kind !== 'text' || !layer.visible || !layer.boundsCm || !layer.text) continue;
    const key = JSON.stringify(layer.groupPath);
    if (!byGroup.has(key)) byGroup.set(key, []);
    byGroup.get(key).push(layer);
  }
  const clusters = [];
  for (const group of byGroup.values()) {
    const markers = group.filter(layer => /^REP$/i.test(layer.text.trim()));
    const countries = group.filter(layer => /^(EU|UK|US)$/i.test(layer.text.trim()));
    for (const country of countries) {
      const [left, top, right, bottom] = country.boundsCm;
      const possibleMarkers = markers.filter(marker => {
        const [markerLeft, markerTop] = marker.boundsCm;
        return Math.abs(markerTop - top) <= 0.08 && markerLeft >= right - 0.02 && markerLeft <= right + 0.35;
      });
      if (possibleMarkers.length !== 1) continue;
      const content = group.filter(layer => {
        if (!/\S+[\s\S]*\n\S/.test(layer.text) || layer.text.length < 25) return false;
        const [contentLeft, contentTop] = layer.boundsCm;
        return Math.abs(contentLeft - left) <= 0.2 && contentTop >= bottom - 0.02 && contentTop <= bottom + 0.35;
      });
      if (content.length !== 1) continue;
      clusters.push({
        field: 'representative',
        region: country.text.trim().toUpperCase(),
        sourceLayerIndices: [country.index, possibleMarkers[0].index, content[0].index],
      });
    }
  }
  return clusters;
}

function readPhotoshop(file) {
  const reader = new FileReader(file);
  try {
    const parsed = parsePsd(reader);
    const dpi = [documentDpi(parsed.resolution?.h), documentDpi(parsed.resolution?.v)];
    const canvasPx = [parsed.width, parsed.height];
    const canvasCm = dpi.every(Boolean) ? canvasPx.map((pixels, axis) => rounded(pixels / dpi[axis] * 2.54)) : null;
    const layers = [];
    const ancestry = [];
    const issues = [];
    // Photoshop stores records from bottom to top. Walk from the top for group ancestry.
    for (let index = parsed.records.length - 1; index >= 0; index--) {
      const record = parsed.records[index];
      if (record.blockError) issues.push({ index, issue: record.blockError });
      if (record.divider === 3) {
        ancestry.pop();
        continue;
      }
      const group = record.divider === 1 || record.divider === 2;
      const parent = ancestry.at(-1);
      const visible = !(record.flags & 2) && (parent?.visible ?? true);
      const boundsPx = [record.left, record.top, record.right, record.bottom];
      const boundsCm = canvasCm ? boundsPx.map((px, index) => rounded(px / dpi[index % 2] * 2.54)) : null;
      const layer = {
        index,
        id: record.id ?? null,
        name: record.name,
        groupPath: ancestry.map(item => item.name),
        faceName: namedFace([...ancestry.map(item => item.name), record.name].join(' ')),
        kind: record.artboard ? 'artboard' : group ? 'group' : record.text ? 'text' : record.smart ? 'smart-object' : record.shape ? 'vector' : 'pixel',
        visible,
        boundsPx,
        boundsCm,
        relativeBounds: boundsPx.map((px, index) => rounded(px / canvasPx[index % 2])),
      };
      if (group) ancestry.push({ name: record.name, visible });
      if (record.text && record.textStart != null) {
        const info = readTySh(reader, record.textStart, record.textEnd);
        if (info.error) issues.push({ index, issue: info.error.split(' << ')[0] });
        const vertical = /Vrtc/.test(info.orient || '');
        const transform = info.transform;
        const tangent = vertical ? transform?.slice(0, 2) : transform?.slice(2, 4);
        const effectiveScale = tangent ? Math.hypot(...tangent) : null;
        const dpiAxis = dpi[vertical ? 0 : 1];
        layer.text = info.text ?? null;
        layer.fields = copyFields(info.text || '');
        layer.orientation = vertical ? 'vertical' : 'horizontal';
        layer.transform = transform ?? null;
        layer.paragraphBox = info.box ?? null;
        layer.alignment = info.align || null;
        layer.styles = info.styles.map(style => ({
          ...style,
          effectiveSizePt: dpiAxis && effectiveScale && style.px > 0 ? rounded(style.px * effectiveScale * 72 / dpiAxis) : null,
        }));
      } else if (record.text) {
        issues.push({ index, issue: 'Unsupported legacy text layer' });
      }
      layers.push(layer);
    }
    const pages = layers.filter(layer => layer.kind === 'artboard').map(layer => ({ name: layer.name, boundsPx: layer.boundsPx }));
    return {
      status: layers.length ? issues.length ? 'partial-layer-read' : 'layered' : 'no-layer-records',
      version: parsed.version,
      depth: parsed.depth,
      colorMode: parsed.colorMode,
      embeddedIccVersion: parsed.embeddedIccVersion,
      dpi,
      canvasPx,
      canvasCm,
      guides: parsed.guides,
      pages: pages.length ? pages : [{ name: null, boundsPx: [0, 0, ...canvasPx] }],
      layers,
      splitCopyCandidates: splitRepresentativeClusters(layers),
      issues,
    };
  } finally {
    reader.close();
  }
}

module.exports = { identifyArtwork, extractDimensions, copyFields, readPhotoshop, panelGeometry, guidePanels, labelLayout, templateStructure, rounded };
