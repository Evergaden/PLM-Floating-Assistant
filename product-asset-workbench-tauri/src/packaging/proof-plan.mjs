const MAIN = ['productName', 'functionsHeading', 'functions', 'activeIngredients', 'inactiveIngredients', 'ingredients', 'warning'];
const DIRECTIONS = ['directions', 'origin', 'shelfLife', 'netContent'];
const REPRESENTATIVES = ['distributedBy', 'address', 'email', 'euRep', 'ukRep', 'usRep'];
const MULTILINGUAL_FUNCTIONS = ['functionsHeading', 'functions'];

const sameSize = (a, b) => a?.length === b?.length && a.every((value, index) => Math.abs(value - b[index]) <= 0.03);
const basename = value => value.split(/[\\/]/).at(-1);
const TITLES = {
  productName: 'PRODUCT NAME', ingredients: 'INGREDIENTS', activeIngredients: 'ACTIVE INGREDIENTS',
  inactiveIngredients: 'INACTIVE INGREDIENTS', directions: 'DIRECTIONS OF SAFE USE', warning: 'WARNING',
  email: 'E-MAIL', distributedBy: 'DISTRIBUTED BY', shelfLife: 'SHELF LIFE', address: 'ADDRESS',
};

function sectionRuns(key, value, arrangement, inlineSpace) {
  if (!value) return [];
  if (key === 'netContent') return [{ text: value, bold: true }];
  if (key === 'functionsHeading') {
    const divider = value.indexOf('|');
    return divider < 0 ? [{ text: value.toUpperCase(), bold: true }]
      : [{ text: value.slice(0, divider).toUpperCase(), bold: true }, { text: value.slice(divider) }];
  }
  if (key === 'origin' || key.endsWith('Rep')) {
    const index = value.indexOf('\n');
    if (key.endsWith('Rep') && index >= 0) return [{ text: value.slice(0, index).toUpperCase(), bold: true }, { text: value.slice(index) }];
    return [{ text: value, bold: true }];
  }
  const title = TITLES[key];
  if (!title) return [{ text: value }];
  const match = value.match(/^([^\n:：]{1,45})\s*[:：]\s*/u);
  const content = match ? value.slice(match[0].length) : value;
  const heading = match ? match[1].trim().toUpperCase() : title;
  const separator = (arrangement ?? (match?.[0].includes('\n') ? 'above' : 'inline')) === 'above' ? '\n' : inlineSpace === false ? '' : ' ';
  return [{ text: `${heading}:`, bold: true }, { text: separator + content, bold: key === 'shelfLife' }];
}

function assembleRuns(fields, sections, defaultGap) {
  const runs = [];
  for (const field of fields) {
    const section = sectionRuns(field.key, sections.get(field.key), field.arrangement, field.inlineSpace);
    if (!section.length) continue;
    if (runs.length) runs.push({ text: field.sameLine ? '  ' : (field.gap ?? defaultGap) ? '\n\n' : '\n' });
    runs.push(...section);
  }
  return runs;
}

function intersects(a, b) {
  return a && b && a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
}

export function requiresMultilingualCarton(product) {
  return product.copywriting?.sections.some(section =>
    MULTILINGUAL_FUNCTIONS.includes(section.key) && Boolean(section.text?.trim()) && /24\s*国/u.test(section.label || '')
  ) ?? false;
}

function hasMultilingualFunctions(template) {
  return MULTILINGUAL_FUNCTIONS.every(key => template.copySlots?.some(slot =>
    slot.fields.some(field => field.key === key)
  ));
}

export function selectPackagingTemplates(catalog, product, kind) {
  const carton = kind === 'carton';
  const size = product.packageNums;
  if (carton && (size?.length !== 3 || !size.every(value => Number.isFinite(value) && value > 0))) return [];
  const multilingual = carton && requiresMultilingualCarton(product);
  const onlyUsable = catalog.templates.filter(template => template.kind === kind &&
    (!multilingual || hasMultilingualFunctions(template)) &&
    (carton ? sameSize(template.sizeCm, size) : product.printCode ? template.materials.includes(product.printCode) : template.sku === product.sku));
  const sameSku = onlyUsable.filter(template => template.sku === product.sku);
  const relevant = sameSku.length ? sameSku : onlyUsable;
  const sameMaterial = relevant.filter(template => template.materials.includes(carton ? product.packageCode : product.printCode));
  const results = (sameMaterial.length ? sameMaterial : relevant).slice().sort((a, b) => b.dpi - a.dpi || a.reference.localeCompare(b.reference));
  const signatures = new Map();
  for (const row of results) {
    const signature = JSON.stringify([row.kind, row.canvasCm, row.front, row.side, row.back, row.copySide, row.labelCopy, row.labelFields, row.labelRepresentatives, row.copySlots]);
    if (!signatures.has(signature)) signatures.set(signature, row);
  }
  return [...signatures.values()];
}

export function packagingProofJob(template, product, front, side) {
  if (!front) throw new Error('请提供正面设计图。');
  if (side && !template.side) throw new Error('当前模板没有独立侧面。');
  if (template.kind === 'carton' && requiresMultilingualCarton(product) && !hasMultilingualFunctions(template)) {
    throw new Error('此 SKU 使用 24 国文案，请选择含多语言功效标题和正文位置的纸盒旧稿。');
  }
  const entries = product.copywriting?.sections;
  if (!entries?.some(section => section.text?.trim())) throw new Error('该 SKU 还没有可用的 PLM 定稿文案。');
  const sections = new Map(entries.map(section => [section.key, section.text?.trim()]));
  const toPixels = cm => cm.map(value => Math.round(value * template.dpi / 2.54));
  const referenceSlots = template.copySlots?.filter(slot => slot.fields.some(field => sections.get(field.key))) || [];
  const reservedFields = [...new Set(template.copySlots?.flatMap(slot => slot.fields.map(field => field.key)).filter(key => !sections.get(key)))];
  const usedFields = new Set();
  function block(name, keys, frame, style) {
    const runs = assembleRuns(keys.map(key => ({ key })), sections, style === 'carton');
    if (!runs.length) return null;
    const [left, top, right, bottom] = frame;
    const inset = style === 'carton' ? Math.min(0.25, 0.08 * (right - left)) : 0;
    return {
      name, runs, text: runs.map(run => run.text).join(''), boundsPx: toPixels([left + inset, top + inset, right - inset, bottom - inset]),
      startPt: style === 'carton' ? Math.min(6, Math.max(3.7, 4.5 + 0.3 * (right - left - 4))) : style === 'representative' ? 3.7 : 4.2,
      minimumPt: style === 'carton' ? 3.5 : style === 'representative' ? 2.9 : 3.1,
    };
  }
  const legacyBlocks = () => template.kind === 'carton' ? [
    block('品名、多语言、成分和警示', MAIN, template.back, 'carton'),
    block('用法、产地和规格', side ? [...DIRECTIONS, ...REPRESENTATIVES] : DIRECTIONS, template.copySide, 'carton'),
    side ? null : block('经销商和各地区代表', REPRESENTATIVES, template.side, 'carton'),
  ] : [
    block('标签定稿文案', template.labelFields || [], template.labelCopy, 'label'),
    ...(template.labelRepresentatives || []).map(slot => block(slot.key.toUpperCase() + ' · 代表信息', [slot.key], slot.boundsCm, 'representative')),
  ];
  const blocks = referenceSlots.length ? referenceSlots.map(slot => {
    if (side && intersects(slot.boundsCm, template.side)) throw new Error('旧稿在选定侧面有文案区。请清除侧面图片，保留这些文案的位置。');
    const fields = slot.fields.flatMap(field => field.key === 'ingredients' && !sections.get('ingredients')
      ? [field, ...['activeIngredients', 'inactiveIngredients'].filter(key => !referenceSlots.some(slot => slot.fields.some(item => item.key === key))).map(key => ({ ...field, key }))]
      : [field]);
    const key = fields[0].key;
    const value = sections.get(key);
    const runs = slot.part === 'title' ? [{ text: value.split('\n')[0].toUpperCase(), bold: true }]
      : slot.part === 'body' ? [{ text: value.split('\n').slice(1).join('\n') }]
        : assembleRuns(fields, sections, false);
    if (!runs.some(run => run.text)) return null;
    fields.filter(field => sections.get(field.key)).forEach(field => usedFields.add(field.key));
    const pointSize = slot.type.pointSize;
    return {
      name: slot.part ? `${key.toUpperCase()} ${slot.part === 'title' ? '标题' : '正文'}` : key === 'functions' ? '标签正文' : '原稿文案 · ' + key,
      text: runs.map(run => run.text).join(''), runs, boundsPx: toPixels(slot.boundsCm),
      alignment: slot.type.alignment, lineRatio: slot.type.lineRatio,
      startPt: pointSize, minimumPt: Math.min(pointSize, Math.max(pointSize * 0.93, 2.8)),
    };
  }) : legacyBlocks();
  if (!blocks.some(Boolean)) throw new Error('定稿文案没有与此模板对应的字段。');
  return {
    kind: template.kind, front, side,
    name: `${product.sku}-${template.kind}-proof`,
    sourceReference: template.reference,
    referenceName: basename(template.reference),
    canvasPx: template.canvasPx,
    dpi: template.dpi, guides: template.guides,
    physicalSizeCm: template.kind === 'carton' ? template.sizeCm : template.canvasCm,
    labelShape: template.labelShape ?? (template.kind === 'label' && /圆弧/.test(template.reference) ? 'curved' : null),
    frontBoundsPx: toPixels(template.front),
    sideBoundsPx: template.side ? toPixels(template.side) : null,
    bodyBoundsPx: template.kind === 'carton' ? toPixels([
      Math.min(template.front[0], template.side[0], template.back[0], template.copySide[0]),
      template.front[1],
      Math.max(template.front[2], template.side[2], template.back[2], template.copySide[2]),
      template.front[3],
    ]) : [0, 0, ...template.canvasPx],
    blocks: blocks.filter(Boolean),
    layoutSource: referenceSlots.length ? 'archived' : 'generic',
    reservedFields: reservedFields.includes('directionsMultilingual') ? ['旧稿的多语言用法未出现在当前定稿，原位置已留空'] : [],
    omittedFields: referenceSlots.length && template.kind === 'carton'
      ? [...MAIN, ...DIRECTIONS, ...REPRESENTATIVES].filter(key => sections.get(key) && !usedFields.has(key))
      : [],
  };
}
