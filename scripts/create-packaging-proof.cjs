const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { templateStructure } = require('./packaging/packaging-layout.cjs');

function sectionText(product, keys) {
  const sections = new Map(product.copywriting?.sections?.map(section => [section.key, section.text.trim()]));
  return keys.map(key => sections.get(key)).filter(Boolean).join('\n\n');
}

function chooseCarton(rows, product) {
  const dimensions = product.packageNums;
  if (dimensions?.length !== 3 || !dimensions.every(value => Number.isFinite(value) && value > 0)) {
    throw new Error('The finalized SKU needs an unambiguous three-dimensional carton size');
  }
  const candidates = rows.filter(row => row.kind === 'carton' && row.isArchived && templateStructure(row) === 'four-panel-guides'
    && row.geometry.carton.formulaRotation === 0
    && row.dpi?.[0] === row.dpi?.[1] && row.dpi?.[0] > 0 && row.colorMode === 4 && !row.embeddedIccVersion
    && row.geometry.bodyPanels.filter(panel => panel.namedFaces.includes('front')).length === 1
    && row.geometry.carton.sizeCm.every((value, index) => Math.abs(value - dimensions[index]) <= 0.03));
  const thisSku = candidates.filter(row => row.sku === product.sku);
  const matchingMaterial = (thisSku.length ? thisSku : candidates).filter(row => row.materials.includes(product.packageCode));
  const matches = matchingMaterial.length ? matchingMaterial : thisSku.length ? thisSku : candidates;
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    const signature = row => JSON.stringify([
      row.canvasCm,
      row.geometry.bodyPanels.map(panel => [panel.boundsCm, panel.namedFaces.includes('front')]),
    ]);
    const distinctLayouts = new Set(matches.map(signature));
    if (distinctLayouts.size === 1) return matches.slice().sort((a, b) => b.dpi[0] - a.dpi[0] || a.path.localeCompare(b.path))[0];
  }
  throw new Error('The carton size has no single verified archived layout for automatic proof generation');
}

function buildCartonJob(row, product, front, side, folder) {
  const panels = row.geometry.bodyPanels;
  const knownFront = panels.filter(panel => panel.namedFaces.includes('front'));
  if (knownFront.length !== 1) throw new Error('The archived layout lacks a unique artwork layer that identifies the front panel');
  const frontPanel = knownFront[0];
  const backPanel = panels[(frontPanel.number + 1) % panels.length];
  const editableSides = panels.filter(panel => panel !== frontPanel && panel !== backPanel);
  const sideArtwork = editableSides.find(panel => !panel.fields.includes('directions')) || editableSides[0];
  const sideCopy = editableSides.find(panel => panel !== sideArtwork);
  const toPixels = cm => cm.map((value, index) => Math.round(value * row.dpi[index % 2] / 2.54));
  const block = (name, keys, panel) => {
    const text = sectionText(product, keys);
    if (!text) return null;
    const [left, top, right, bottom] = panel.boundsCm;
    const inset = Math.min(0.25, 0.08 * (right - left));
    return {
      name, text, boundsPx: toPixels([left + inset, top + inset, right - inset, bottom - inset]),
      startPt: Math.min(6, Math.max(3.7, 4.5 + 0.3 * (right - left - 4))),
      minimumPt: 3.5,
    };
  };
  const mobileCopy = ['directions', 'origin', 'shelfLife', 'netContent'];
  const representativeCopy = ['distributedBy', 'address', 'email', 'euRep', 'ukRep', 'usRep'];
  const mainCopy = ['productName', 'functionsHeading', 'functions', 'activeIngredients', 'inactiveIngredients', 'ingredients', 'warning'];
  const copyBlocks = [
    block('Product name, translations, ingredients and warnings', mainCopy, backPanel),
    block('Directions and origin', side ? [...mobileCopy, ...representativeCopy] : mobileCopy, sideCopy),
    side ? null : block('Distributor and representatives', representativeCopy, sideArtwork),
  ].filter(Boolean);
  const name = `${product.sku}-carton-proof`;
  return {
    name,
    front, side,
    sourceReference: row.path,
    canvasPx: row.canvasPx,
    dpi: row.dpi[0],
    guides: row.guides,
    embedIccProfile: Boolean(row.embeddedIccVersion),
    frontBoundsPx: toPixels(frontPanel.boundsCm),
    sideBoundsPx: toPixels(sideArtwork.boundsCm),
    blocks: copyBlocks,
    destination: path.join(folder, `${name}.psd`),
    report: path.join(folder, 'proof-report.json'),
  };
}

function requireFile(input, message) {
  if (!input) throw new Error(message);
  return fs.realpathSync(input);
}

async function main() {
  const started = performance.now();
  const [corpusFile, snapshotFile, sku, frontFile, outputParent, sideFile] = process.argv.slice(2);
  const front = requireFile(frontFile, 'A front design image is required');
  const side = sideFile ? requireFile(sideFile, 'The supplied side design image is missing') : null;
  const source = path.join(path.dirname(corpusFile), 'summary.json');
  const corpus = JSON.parse(fs.readFileSync(source, 'utf8')).source;
  const parent = fs.realpathSync(outputParent);
  const relative = path.relative(corpus, parent);
  if (!path.isAbsolute(relative) && !/^\.\.(?:[\\/]|$)/.test(relative)) throw new Error('Use a proof output folder outside the reference corpus');
  const products = JSON.parse(fs.readFileSync(snapshotFile, 'utf8'));
  const product = products.find(item => item.sku === sku);
  if (!product?.copywriting?.sections?.length) throw new Error('The SKU needs a finalized PLM copywriting snapshot');
  const rows = fs.readFileSync(corpusFile, 'utf8').trim().split(/\r?\n/).map(JSON.parse);
  const carton = chooseCarton(rows, product);
  const load = process.env.PLM_PACKAGING_DEPS ? createRequire(path.join(fs.realpathSync(process.env.PLM_PACKAGING_DEPS), 'package.json')) : require;
  const canvas = load('@napi-rs/canvas');
  const psd = load('ag-psd');
  const { renderProof } = await import('./packaging/render-carton-proof.mjs');
  const job = buildCartonJob(carton, product, front, side, parent);
  const proof = await renderProof(job, canvas, psd);
  const folder = fs.mkdtempSync(path.join(parent, `${sku}-`));
  const destination = path.join(folder, path.basename(job.destination));
  const preview = path.join(folder, 'carton-proof.png');
  const report = path.join(folder, path.basename(job.report));
  fs.writeFileSync(destination, Buffer.from(proof.buffer), { flag: 'wx' });
  fs.writeFileSync(preview, proof.preview.toBuffer('image/png'), { flag: 'wx' });
  const metadata = {
    status: 'proof',
    sourceReference: job.sourceReference,
    canvasPx: job.canvasPx,
    dpi: job.dpi,
    blocks: proof.blocks,
    durationMs: Math.round(performance.now() - started),
    checksPending: ['printed color', 'dieline paths', 'approved icons and barcode', 'full production copy', 'Photoshop editing and print review'],
  };
  fs.writeFileSync(report, JSON.stringify(metadata, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ proof: destination, preview, report, durationMs: metadata.durationMs }));
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    console.error('Usage: node scripts/create-packaging-proof.cjs <artwork-layouts.jsonl> <PLM snapshot.json> <SKU> <front image> <proof directory> [side image]');
    process.exitCode = 1;
  });
}

module.exports = { chooseCarton, buildCartonJob };
