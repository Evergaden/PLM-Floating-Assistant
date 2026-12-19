const fs = require('node:fs');
const path = require('node:path');
const { identifyArtwork, extractDimensions, readPhotoshop, panelGeometry, guidePanels, labelLayout, templateStructure, copyFields, rounded } = require('./packaging/packaging-layout.cjs');
const { readRaster } = require('./packaging/raster-layout-reader.cjs');
const { archivedCopySlots } = require('./packaging/copy-style.cjs');

function* walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) yield* walk(file);
    if (entry.isFile()) yield file;
  }
}

function increment(values, key) {
  values[key] = (values[key] || 0) + 1;
}

function quantiles(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const at = fraction => sorted[Math.round((sorted.length - 1) * fraction)];
  return { count: sorted.length, p05: at(0.05), median: at(0.5), p95: at(0.95) };
}

function groupedSummary() {
  return {
    paths: 0, extensions: {}, statuses: {}, namedDimensions: 0,
    withGuideLines: 0, withMultiplePages: 0, withNoVisibleText: 0,
    withUnknownPhysicalSize: 0, visibleText: 0, hiddenText: 0, visibleSmartObjects: 0, visiblePdfTextLines: 0,
    splitCopyCandidates: 0,
    cartonCanvas: { matches: 0, exceptions: 0, supportedByPanelGuides: 0 },
    fonts: {}, resolutions: {}, fields: {}, bodySizes: [],
  };
}

function summarize(row, summary) {
  summary.paths++;
  increment(summary.extensions, row.extension);
  increment(summary.statuses, row.status);
  if (row.dimensionsCm.length) summary.namedDimensions++;
  if (row.geometry?.carton) summary.cartonCanvas[row.geometry.carton.formulaCanvasFits ? 'matches' : 'exceptions']++;
  if (row.geometry?.bodyPanels) summary.cartonCanvas.supportedByPanelGuides++;
  if (row.guides?.length) summary.withGuideLines++;
  if (row.pages?.length > 1) summary.withMultiplePages++;
  if (row.dpi?.every(Boolean)) increment(summary.resolutions, row.dpi.join('×'));
  if (row.canvasPx && !row.canvasCm) summary.withUnknownPhysicalSize++;
  if (row.layers) {
    summary.splitCopyCandidates += row.splitCopyCandidates?.length || 0;
    const text = row.layers.filter(layer => layer.kind === 'text');
    summary.visibleText += text.filter(layer => layer.visible).length;
    summary.hiddenText += text.filter(layer => !layer.visible).length;
    summary.visibleSmartObjects += row.layers.filter(layer => layer.visible && layer.kind === 'smart-object').length;
    if (!text.some(layer => layer.visible && layer.text)) summary.withNoVisibleText++;
    for (const layer of text.filter(layer => layer.visible)) {
      const sizes = layer.styles?.filter(style => style.effectiveSizePt > 0) || [];
      for (const font of new Set(sizes.map(style => style.font).filter(Boolean))) increment(summary.fonts, font);
      if (sizes.length && layer.fields.length) summary.bodySizes.push(Math.min(...sizes.map(style => style.effectiveSizePt)));
      for (const field of layer.fields || []) {
        const bucket = summary.fields[field] ||= { sizes: [], widths: [], heights: [], faceNames: {} };
        if (sizes.length) bucket.sizes.push(Math.min(...sizes.map(style => style.effectiveSizePt)));
        if (layer.boundsCm) {
          bucket.widths.push(rounded(layer.boundsCm[2] - layer.boundsCm[0]));
          bucket.heights.push(rounded(layer.boundsCm[3] - layer.boundsCm[1]));
        }
        increment(bucket.faceNames, layer.faceName || 'unnamed');
      }
    }
  }
  if (row.extension === 'ai' && row.pages?.length) {
    if (!row.pages.some(page => page.lines.length)) summary.withNoVisibleText++;
    summary.visiblePdfTextLines += row.pages.reduce((count, page) => count + page.lines.length, 0);
    for (const page of row.pages) {
      for (const line of page.lines) {
        for (const font of new Set(line.spans.map(span => span.font).filter(Boolean))) increment(summary.fonts, font);
      }
    }
  }
}

function compact(summary) {
  return {
    ...summary,
    bodySizes: quantiles(summary.bodySizes),
    fields: Object.fromEntries(Object.entries(summary.fields).map(([field, item]) => [
      field, { fontPt: quantiles(item.sizes), widthCm: quantiles(item.widths), heightCm: quantiles(item.heights), faceNames: item.faceNames },
    ])),
  };
}

function proofTemplate(row) {
  if (!row.isArchived || row.colorMode !== 4 || row.embeddedIccVersion || !row.canvasCm ||
      row.dpi?.[0] !== row.dpi?.[1] || !row.dpi?.[0]) return null;
  const common = {
    kind: row.kind, sku: row.sku, materials: row.materials, reference: row.path,
    canvasCm: row.canvasCm, canvasPx: row.canvasPx, dpi: row.dpi[0], guides: row.guides,
  };
  if (row.kind === 'label' && row.geometry.labelLayout) {
    return {
      ...common,
      sizeCm: row.dimensionsCm[0] ?? null,
      labelShape: templateStructure(row),
      front: row.geometry.labelLayout.frontBoundsCm,
      labelCopy: row.geometry.labelLayout.copyBoundsCm,
      labelFields: row.geometry.labelLayout.copyFields,
      labelRepresentatives: row.geometry.labelLayout.representativeSlots,
      copySlots: archivedCopySlots(row, [[0, 0, ...row.canvasCm]]),
    };
  }
  if (templateStructure(row) !== 'four-panel-guides' || row.geometry.carton.formulaRotation !== 0) return null;
  const panels = row.geometry.bodyPanels;
  const fronts = panels.filter(panel => panel.namedFaces.includes('front'));
  if (fronts.length !== 1) return null;
  const front = fronts[0];
  const back = panels[(front.number + 1) % panels.length];
  const sides = panels.filter(panel => panel !== front && panel !== back);
  const side = sides.find(panel => !panel.fields.includes('directions')) || sides[0];
  const copySide = sides.find(panel => panel !== side);
  return {
    ...common, sizeCm: row.geometry.carton.sizeCm,
    front: front.boundsCm, back: back.boundsCm, side: side.boundsCm, copySide: copySide.boundsCm,
    copySlots: archivedCopySlots(row, panels.filter(panel => panel !== front).map(panel => panel.boundsCm)),
  };
}

function analyze(root, output, illustratorFile) {
  const relativeOutput = path.relative(root, output);
  if (!path.isAbsolute(relativeOutput) && !/^\.\.(?:[\\/]|$)/.test(relativeOutput)) {
    throw new Error('Choose an analysis output folder outside the source artwork.');
  }
  const illustrator = new Map(illustratorFile ? fs.readFileSync(illustratorFile, 'utf8').trim().split(/\r?\n/).filter(Boolean).map(line => {
    const data = JSON.parse(line);
    return [data.path, data];
  }) : []);
  fs.mkdirSync(output, { recursive: true });
  const corpus = fs.openSync(path.join(output, 'artwork-layouts.jsonl'), 'w');
  const groups = new Map();
  const templateCandidates = [];
  const proofTemplates = [];
  const rasterDeliverables = [];
  const skuPackages = new Map();
  const inventory = {};
  const issues = [];
  let inspected = 0;
  try {
    for (const file of walk(root)) {
      const extension = path.extname(file).toLowerCase().slice(1);
      increment(inventory, extension || '(none)');
      const relative = path.relative(root, file).split(path.sep).join('/');
      const artwork = identifyArtwork(relative);
      const raster = ['png', 'jpg', 'jpeg'].includes(extension);
      if (!['psd', 'psb', 'ai'].includes(extension) && !(raster && artwork.isArchived)) continue;
      const row = {
        path: relative, extension, ...artwork,
        dimensionsCm: extractDimensions(path.basename(file)),
        sku: relative.match(/\bSKU\d{6,}\b/i)?.[0].toUpperCase() ?? null,
        materials: [...new Set(path.basename(file).match(/MTL\d{6,}/gi) || [])],
        bytes: fs.statSync(file).size,
      };
      try {
        if (raster) {
          Object.assign(row, readRaster(file, extension));
        } else if (extension === 'ai') {
          const layout = illustrator.get(relative);
          row.status = layout?.status || 'illustrator-not-inspected';
          row.pages = layout?.pages || [];
          if (layout?.error) row.error = layout.error;
          for (const page of row.pages) {
            page.namedFields = copyFields(page.lines.map(line => line.spans.map(span => span.text).join('')).join('\n'));
          }
        } else {
          Object.assign(row, readPhotoshop(file));
          row.geometry = panelGeometry(row.kind, row.dimensionsCm, row.canvasCm, row.guides);
          row.geometry.bodyPanels = guidePanels(row);
          row.geometry.labelLayout = labelLayout(row);
        }
      } catch (error) {
        row.status = 'read-error';
        row.error = error.message;
      }
      if (row.error || row.issues?.length) {
        issues.push({ path: relative, status: row.status, error: row.error, affectedLayers: row.issues?.length });
      }
      const summary = groups.get(row.kind) || groupedSummary();
      groups.set(row.kind, summary);
      summarize(row, summary);
      const structure = raster ? null : templateStructure(row);
      if (raster) rasterDeliverables.push(row);
      if (row.sku && ['carton', 'label', 'printing', 'insert', 'unclassified-packaging'].includes(row.kind)) {
        if (!skuPackages.has(row.sku)) skuPackages.set(row.sku, []);
        skuPackages.get(row.sku).push({
          path: row.path, kind: row.kind, status: row.status, materials: row.materials, archived: row.isArchived,
          dimensionsCm: row.dimensionsCm, canvasPx: row.canvasPx, canvasCm: row.canvasCm, dpi: row.dpi,
          documentPageCount: row.pages?.length ?? null, panelCount: row.geometry?.bodyPanels?.length ?? null,
        });
      }
      if (structure) {
        templateCandidates.push({
          path: row.path, kind: row.kind, structure, archived: row.isArchived,
          sku: row.sku, materials: row.materials, dimensionsCm: row.dimensionsCm,
          canvasCm: row.canvasCm ?? row.pages?.[0]?.trimBoxPt?.slice(2).map((edge, axis) => rounded((edge - row.pages[0].trimBoxPt[axis]) * 2.54 / 72)) ?? null,
          resolution: row.dpi ?? null, canvasPx: row.canvasPx ?? null, guides: row.guides ?? [],
          colorMode: row.colorMode ?? null, embeddedIccVersion: row.embeddedIccVersion ?? null,
          bodyPanels: row.geometry?.bodyPanels || null,
          copyFields: [...new Set(row.layers?.filter(layer => layer.visible).flatMap(layer => layer.fields || []) || row.pages?.flatMap(page => page.namedFields || []) || [])].sort(),
          inspection: row.status,
        });
      }
      if (!raster) {
        const template = proofTemplate(row);
        if (template) proofTemplates.push(template);
      }
      fs.writeSync(corpus, JSON.stringify(row) + '\n');
      inspected++;
      if (inspected % 100 === 0) console.error(`Inspected ${inspected} source artwork files`);
    }
  } finally {
    fs.closeSync(corpus);
  }
  const summary = {
    source: root, inspected, inventory,
    byKind: Object.fromEntries([...groups].map(([kind, totals]) => [kind, compact(totals)])),
    issues,
  };
  const outputByDirectory = new Map();
  for (const item of rasterDeliverables) {
    const key = path.posix.dirname(item.path);
    if (!outputByDirectory.has(key)) outputByDirectory.set(key, []);
    outputByDirectory.get(key).push(item);
  }
  for (const template of templateCandidates.filter(item => item.archived)) {
    template.rasterCompanions = (outputByDirectory.get(path.posix.dirname(template.path)) || [])
      .filter(item => item.kind === template.kind && item.materials.some(code => template.materials.includes(code)))
      .map(item => ({ path: item.path, canvasPx: item.canvasPx, dpi: item.dpi, channels: item.channels }));
  }
  fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  fs.writeFileSync(path.join(output, 'template-candidates.json'), JSON.stringify(templateCandidates, null, 2) + '\n');
  fs.writeFileSync(path.join(output, 'sku-packages.json'), JSON.stringify(Object.fromEntries(skuPackages), null, 2) + '\n');
  fs.writeFileSync(path.join(output, 'packaging-template-catalog.json'), JSON.stringify({ schemaVersion: 1, templates: proofTemplates }, null, 2) + '\n');
  console.log(`Inspected ${inspected - rasterDeliverables.length} PSD, PSB and AI files and ${rasterDeliverables.length} archived raster outputs. Results: ${output}`);
}

const [input, output, illustrator] = process.argv.slice(2);
if (!input || !output) {
  console.error('Usage: node scripts/analyze-packaging-corpus.cjs <source-folder> <output-folder> [illustrator-layouts.jsonl]');
  process.exitCode = 1;
} else {
  analyze(fs.realpathSync(input), path.resolve(output), illustrator);
}
