const MAIN = ['productName', 'functionsHeading', 'functions', 'activeIngredients', 'inactiveIngredients', 'ingredients', 'warning'];
const DIRECTIONS = ['directions', 'origin', 'shelfLife', 'netContent'];
const REPRESENTATIVES = ['distributedBy', 'address', 'email', 'euRep', 'ukRep', 'usRep'];

const sameSize = (a, b) => a?.length === b?.length && a.every((value, index) => Math.abs(value - b[index]) <= 0.03);
const basename = value => value.split(/[\\/]/).at(-1);

export function selectPackagingTemplates(catalog, product, kind) {
  const carton = kind === 'carton';
  const size = product.packageNums;
  if (carton && (size?.length !== 3 || !size.every(value => Number.isFinite(value) && value > 0))) return [];
  const onlyUsable = catalog.templates.filter(template => template.kind === kind &&
    (carton ? sameSize(template.sizeCm, size) : product.printCode ? template.materials.includes(product.printCode) : template.sku === product.sku));
  const sameSku = onlyUsable.filter(template => template.sku === product.sku);
  const relevant = sameSku.length ? sameSku : onlyUsable;
  const sameMaterial = relevant.filter(template => template.materials.includes(carton ? product.packageCode : product.printCode));
  const results = (sameMaterial.length ? sameMaterial : relevant).slice().sort((a, b) => b.dpi - a.dpi || a.reference.localeCompare(b.reference));
  const signatures = new Map();
  for (const row of results) {
    const signature = JSON.stringify([row.kind, row.canvasCm, row.front, row.side, row.back, row.copySide, row.labelCopy, row.labelFields, row.labelRepresentatives]);
    if (!signatures.has(signature)) signatures.set(signature, row);
  }
  return [...signatures.values()];
}

export function packagingProofJob(template, product, front, side) {
  if (!front) throw new Error('请提供正面设计图。');
  if (side && !template.side) throw new Error('当前模板没有独立侧面。');
  const entries = product.copywriting?.sections;
  if (!entries?.some(section => section.text?.trim())) throw new Error('该 SKU 还没有可用的 PLM 定稿文案。');
  const sections = new Map(entries.map(section => [section.key, section.text?.trim()]));
  const toPixels = cm => cm.map(value => Math.round(value * template.dpi / 2.54));
  function block(name, keys, frame, style) {
    const text = keys.map(key => sections.get(key)).filter(Boolean).join('\n\n');
    if (!text) return null;
    const [left, top, right, bottom] = frame;
    const inset = style === 'carton' ? Math.min(0.25, 0.08 * (right - left)) : 0;
    return {
      name, text, boundsPx: toPixels([left + inset, top + inset, right - inset, bottom - inset]),
      startPt: style === 'carton' ? Math.min(6, Math.max(3.7, 4.5 + 0.3 * (right - left - 4))) : style === 'representative' ? 3.7 : 4.2,
      minimumPt: style === 'carton' ? 3.5 : style === 'representative' ? 2.9 : 3.1,
    };
  }
  const blocks = template.kind === 'carton' ? [
    block('品名、多语言、成分和警示', MAIN, template.back, 'carton'),
    block('用法、产地和规格', side ? [...DIRECTIONS, ...REPRESENTATIVES] : DIRECTIONS, template.copySide, 'carton'),
    side ? null : block('经销商和各地区代表', REPRESENTATIVES, template.side, 'carton'),
  ] : [
    block('标签定稿文案', template.labelFields || [], template.labelCopy, 'label'),
    ...(template.labelRepresentatives || []).map(slot => block(slot.key.toUpperCase() + ' · 代表信息', [slot.key], slot.boundsCm, 'representative')),
  ];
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
  };
}
