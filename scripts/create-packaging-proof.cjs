const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
function requireFile(input, message) {
  if (!input) throw new Error(message);
  return fs.realpathSync(input);
}

async function main() {
  const started = performance.now();
  const [catalogFile, snapshotFile, sku, frontFile, outputParent, sideFile, kind = 'carton'] = process.argv.slice(2);
  const front = requireFile(frontFile, 'A front design image is required');
  const side = sideFile ? requireFile(sideFile, 'The supplied side design image is missing') : null;
  const source = path.join(path.dirname(catalogFile), 'summary.json');
  const corpus = JSON.parse(fs.readFileSync(source, 'utf8')).source;
  const parent = fs.realpathSync(outputParent);
  const relative = path.relative(corpus, parent);
  if (!path.isAbsolute(relative) && !/^\.\.(?:[\\/]|$)/.test(relative)) throw new Error('Use a proof output folder outside the reference corpus');
  const products = JSON.parse(fs.readFileSync(snapshotFile, 'utf8'));
  const product = products.find(item => item.sku === sku);
  if (!product) throw new Error('The SKU is missing from the finalized PLM snapshot');
  const catalog = JSON.parse(fs.readFileSync(catalogFile, 'utf8'));
  const planning = await import('../product-asset-workbench-tauri/src/packaging/proof-plan.mjs');
  const templates = planning.selectPackagingTemplates(catalog, product, kind);
  const template = kind === 'carton' ? planning.buildCartonLayout(product)
    : kind === 'label' && planning.isPodLabel(product) ? planning.buildPodLabel(product)
      : templates.length === 1 ? templates[0] : null;
  if (!template) throw new Error(`Missing dimensions or a verified ${kind} layout`);
  const load = process.env.PLM_PACKAGING_DEPS ? createRequire(path.join(fs.realpathSync(process.env.PLM_PACKAGING_DEPS), 'package.json')) : require;
  const canvas = load('@napi-rs/canvas');
  const psd = load('ag-psd');
  const { renderProof } = await import('../product-asset-workbench-tauri/src/packaging/render-proof.mjs');
  const job = planning.packagingProofJob(template, product, front, side);
  const proof = await renderProof(job, canvas, psd);
  const folder = fs.mkdtempSync(path.join(parent, `${sku}-`));
  const destination = path.join(folder, `${job.name}.psd`);
  const preview = path.join(folder, `${kind}-proof.png`);
  const report = path.join(folder, 'proof-report.json');
  const dimensions = path.join(folder, `${kind}-dimensions.jpg`);
  fs.writeFileSync(destination, Buffer.from(proof.buffer), { flag: 'wx' });
  fs.writeFileSync(preview, proof.preview.toBuffer('image/png'), { flag: 'wx' });
  fs.writeFileSync(dimensions, proof.dimensions.toBuffer('image/jpeg', 0.95), { flag: 'wx' });
  const metadata = {
    status: 'proof',
    sourceReference: job.sourceReference,
    canvasPx: job.canvasPx, physicalSizeCm: job.physicalSizeCm,
    dpi: job.dpi,
    blocks: proof.blocks,
    layoutSource: job.layoutSource, omittedFields: job.omittedFields, reservedFields: job.reservedFields,
    ...(job.podMarks && { barcode: { format: 'Code 128-B', value: job.podMarks.sku }, batchFrame: 'empty' }),
    durationMs: Math.round(performance.now() - started),
    checksPending: ['printed color', 'dieline paths', job.podMarks ? 'printed barcode and batch box' : 'approved icons and barcode',
      'full production copy', 'Photoshop editing and print review'],
  };
  fs.writeFileSync(report, JSON.stringify(metadata, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ proof: destination, preview, dimensions, report, durationMs: metadata.durationMs }));
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    console.error('Usage: node scripts/create-packaging-proof.cjs <packaging-template-catalog.json> <PLM snapshot.json> <SKU> <front image> <proof directory> [side image] [carton|label]');
    process.exitCode = 1;
  });
}
