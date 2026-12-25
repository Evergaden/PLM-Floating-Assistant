const fs = require('fs');
const path = require('path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const outputPath = path.join(root, 'outputs', 'plm-material-summary.user.js');
const copywritingLoadingAssetModulePath = path.join(root, 'src', 'copywriting-loading-assets.module.js');
const copywritingLoadingAssets = [
  ['bunny', path.join(root, 'docs', 'previews', 'assets', 'copywriting-bunny-dig-loading.gif'), 'copywriting-bunny-dig-loading-v1.gif'],
  ['cat', path.join(root, 'docs', 'previews', 'assets', 'copywriting-archive-cat-loading.gif'), 'copywriting-archive-cat-loading-v1.gif'],
];
const parameterImageFeatureSource = path.join(root, 'src', 'parameter-image.module.js');
const parameterImageFeatureBytes = fs.readFileSync(parameterImageFeatureSource);
const parameterImageFeatureHash = crypto.createHash('sha256').update(parameterImageFeatureBytes).digest('hex');
const parameterImageFeatureAssetName = 'parameter-image-feature-' + parameterImageFeatureHash.slice(0, 16) + '.js';
const chatFeatureSource = path.join(root, 'src', 'chat-feature.module.js');
const chatFeatureBytes = fs.readFileSync(chatFeatureSource);
const chatFeatureHash = crypto.createHash('sha256').update(chatFeatureBytes).digest('hex');
const chatFeatureAssetName = 'chat-feature-' + chatFeatureHash.slice(0, 16) + '.js';
const productDevelopmentPrefillPricingFiles = [
  path.join(root, 'src', 'product-development', 'pd-prefill.module.js'),
  path.join(root, 'src', 'product-development', 'pd-pricing-drafts.module.js'),
];
const productDevelopmentPrefillPricingExports = [
  'productDevelopmentApplyProductDetailLocalValues',
  'productDevelopmentApplyReworkProductLookup',
  'productDevelopmentAttributeOptions',
  'productDevelopmentCalculateTierPrices',
  'productDevelopmentEnsureMaterialDrafts',
  'productDevelopmentEntryEnglishProductName',
  'productDevelopmentFetchReworkProductData',
  'productDevelopmentIsEntryProductName',
  'productDevelopmentMarkProductDetailDirty',
  'productDevelopmentMaterialBaseName',
  'productDevelopmentMaterialDraftIssues',
  'productDevelopmentMaterialNumberText',
  'productDevelopmentMaterialPackSpec',
  'productDevelopmentNormalizeMaterialDrafts',
  'productDevelopmentNormalizeReworkProductCode',
  'productDevelopmentOrganizationDefaultForDefinition',
  'productDevelopmentOrganizationDefaults',
  'productDevelopmentPage1FieldValue',
  'productDevelopmentPrefillOptions',
  'productDevelopmentPrefillProductFieldValue',
  'productDevelopmentPrefillText',
  'productDevelopmentPricingInputForSku',
  'productDevelopmentPricingPriceText',
  'productDevelopmentProcurementFieldValue',
  'productDevelopmentReadBomRows',
  'productDevelopmentReadonlyDimensionText',
  'productDevelopmentReadonlyValueText',
  'productDevelopmentReadyBomDrafts',
  'productDevelopmentRecalculateMaterialDraft',
  'productDevelopmentReferencePackagingRows',
  'productDevelopmentRefreshDerivedDimensions',
  'productDevelopmentRememberLocalProductField',
  'productDevelopmentRememberLocalProductName',
  'productDevelopmentReworkLookupPaperBoxDimensions',
  'productDevelopmentRoundUnitPrice',
  'productDevelopmentRunProductDetailPlmSave',
  'productDevelopmentSaveBomLocally',
  'productDevelopmentSaveBomToPlm',
  'productDevelopmentSearchSuppliers',
  'productDevelopmentSetMaterialEnabled',
  'productDevelopmentSyncCostTierPrices',
  'productDevelopmentSyncDefaultCostPrice',
  'productDevelopmentSyncMaterialDimensions',
  'productDevelopmentSyncProcurementPrice',
  'productDevelopmentSyncReworkOuterDimensions',
  'saveProductDevelopmentPricingInput',
];
const productDevelopmentPrefillPricingDependencies = [
  'PRODUCT_DEVELOPMENT_BOX_QUANTITY_OPTIONS',
  'PRODUCT_DEVELOPMENT_MATERIAL_DEFAULTS',
  'PRODUCT_DEVELOPMENT_MATERIAL_DRAFT_VERSION',
  'PRODUCT_DEVELOPMENT_ORGANIZATION_DEFAULTS',
  'PRODUCT_DEVELOPMENT_PREFILL_PAGE1_FIELDS',
  'PRODUCT_DEVELOPMENT_PREFILL_PAGE2_FIELDS',
  'PRODUCT_DEVELOPMENT_PREFILL_PROCUREMENT_FIELDS',
  'PRODUCT_DEVELOPMENT_PRICING_DRAFT_KEY',
  'PRODUCT_DEVELOPMENT_REWORK_DEFAULT_PROCUREMENT',
  'calculateLocalPackRecommendation',
  'clearProductDevelopmentReadonlyDetailCacheWriteTimer',
  'document',
  'escapeHtml',
  'fetchPlmApiJson',
  'fetchPlmJson',
  'formatErrorMessage',
  'formatPlmApiMessage',
  'getProductDevelopmentReviewDraft',
  'getProductDevelopmentTaskBySku',
  'getProductDevelopmentTaskMeta',
  'productDevelopmentCleanText',
  'productDevelopmentCloneValue',
  'productDevelopmentHandleChange',
  'productDevelopmentIsSupplement',
  'productDevelopmentNormalizeBrandValue',
  'productDevelopmentNormalizeCategoryPathValue',
  'productDevelopmentProductFieldCollections',
  'productDevelopmentReadonlyAttrValue',
  'productDevelopmentReadonlyAttrs',
  'productDevelopmentReadonlyBomRow',
  'productDevelopmentReadonlyList',
  'productDevelopmentReadonlyPayloadData',
  'productDevelopmentReferenceLabel',
  'productDevelopmentSetProductAttrValue',
  'readProductDevelopmentStorage',
  'renderShell',
  'saveProductDevelopmentReadonlyDetailCache',
  'scheduleProductDevelopmentReadonlyDetailCache',
  'showToast',
  'state',
  'window',
  'writeProductDevelopmentStorage',
];
const productDevelopmentPrefillPricingRawSource = productDevelopmentPrefillPricingFiles
  .map((file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trimEnd())
  .join('\n');
const productDevelopmentPrefillPricingFeatureSource = Buffer.from(
  '(() => {\n' + productDevelopmentPrefillPricingRawSource + '\nreturn Object.freeze({\n'
  + productDevelopmentPrefillPricingExports.map((name) => '  ' + JSON.stringify(name) + ': ' + name + ',').join('\n')
  + '\n});\n})()\n',
  'utf8',
);
const productDevelopmentPrefillPricingFeatureHash = crypto.createHash('sha256').update(productDevelopmentPrefillPricingFeatureSource).digest('hex');
const productDevelopmentPrefillPricingFeatureAssetName = 'product-development-drafts-' + productDevelopmentPrefillPricingFeatureHash.slice(0, 16) + '.js';
const remoteUserScriptAssetDirectory = path.join(root, 'cloudflare', 'plm-cloud-backup', 'static', 'assets', 'remote', 'userscript');
const remoteUserScriptAssets = [
  ...copywritingLoadingAssets.map(([, file, remoteName]) => [file, remoteName]),
  [parameterImageFeatureSource, parameterImageFeatureAssetName],
  [chatFeatureSource, chatFeatureAssetName],
  [path.join(root, 'docs', 'previews', 'assets', 'size-image-artwork-example-v1.webp'), 'size-image-artwork-example-v1.webp'],
  [path.join(root, 'assets', 'permission-paimon.webp'), 'permission-paimon-v1.webp'],
];
const copywritingLoadingAssetModule = [
  '// Generated from docs/previews/assets by scripts/build-userscript.js.',
  'const COPYWRITING_LOADING_ANIMATIONS = Object.freeze({',
  ...copywritingLoadingAssets.map(([name, , remoteName]) =>
    '  ' + name + ': CLOUD_ASSET_FALLBACK_API_BASE + \'/assets/remote/userscript/' + remoteName + '\','),
  '});',
  '',
].join('\n');
fs.mkdirSync(remoteUserScriptAssetDirectory, { recursive: true });
remoteUserScriptAssets.forEach(([source, remoteName]) => {
  if (!fs.existsSync(source)) throw new Error('Missing remote userscript asset source: ' + path.relative(root, source));
  fs.copyFileSync(source, path.join(remoteUserScriptAssetDirectory, remoteName));
});
fs.writeFileSync(path.join(remoteUserScriptAssetDirectory, productDevelopmentPrefillPricingFeatureAssetName), productDevelopmentPrefillPricingFeatureSource);
if (!fs.existsSync(copywritingLoadingAssetModulePath)
  || fs.readFileSync(copywritingLoadingAssetModulePath, 'utf8') !== copywritingLoadingAssetModule) {
  fs.writeFileSync(copywritingLoadingAssetModulePath, copywritingLoadingAssetModule, 'utf8');
}
const modules = [
  { name: 'network-diagnostics', file: path.join(root, 'src', 'network-diagnostics.module.js') },
  {
    name: 'trace-name-pinyin',
    file: path.join(root, 'src', 'trace-name-pinyin.module.js'),
  },
  {
    name: 'core-lazy-externals',
    files: [
      path.join(root, 'src', 'core-lazy-externals.module.js'),
      path.join(root, 'product-asset-workbench-tauri', 'src', 'packaging', 'sku-barcode-svg.mjs'),
    ],
    wrapSource(source) {
      return source.replace(/\nexport \{ buildSkuBarcodeSvg \};$/, '');
    },
    requiredSourceMarkers: ['LAZY_EXTERNAL_SCRIPT_DEFINITIONS', 'ASSIGNED_DESIGN_TASK_ENDPOINT'],
  },
  { name: 'parameter-logo-assets', file: path.join(root, 'src', 'parameter-logo-assets.module.js') },
  {
    name: 'parameter-image',
    file: path.join(root, 'src', 'parameter-image-loader.module.js'),
    wrapSource(source) {
      const assetDescriptor = {
        path: 'remote/userscript/' + parameterImageFeatureAssetName,
        bytes: parameterImageFeatureBytes.length,
        sha256: parameterImageFeatureHash,
      };
      return '  const PARAMETER_IMAGE_FEATURE_ASSET = Object.freeze(' + JSON.stringify(assetDescriptor) + ');\n' + source;
    },
  },
  {
    name: 'core-config',
    file: path.join(root, 'src', 'core-config.module.js'),
    requiredSourceMarkers: ['STORAGE_PREFIX', 'HOME_FEATURE_DEFINITIONS', 'CLOUD_BACKUP_API_BASE'],
  },
  { name: 'cloud-assets', file: path.join(root, 'src', 'cloud-assets.module.js') },
  { name: 'icon-assets', file: path.join(root, 'src', 'icon-assets.module.js') },
  { name: 'notifications', file: path.join(root, 'src', 'notifications.module.js') },
  { name: 'observability', file: path.join(root, 'src', 'observability.module.js') },
  { name: 'desktop-bridge', file: path.join(root, 'src', 'desktop-bridge.module.js') },
  { name: 'ui-loader', file: path.join(root, 'src', 'ui-loader.module.js') },
  { name: 'custom-select', file: path.join(root, 'src', 'custom-select.module.js') },
  {
    name: 'product-development-ingredient-templates',
    file: path.join(root, 'src', 'product-development-ingredient-templates.module.js'),
    requiredSourceMarkers: ['PRODUCT_DEVELOPMENT_INGREDIENT_TEMPLATES'],
  },
  {
    name: 'product-development',
    files: [
      path.join(root, 'src', 'product-development', 'pd-foundation.module.js'),
      path.join(root, 'src', 'product-development', 'pd-permission-art.module.js'),
      path.join(root, 'src', 'product-development', 'pd-access.module.js'),
      path.join(root, 'src', 'product-development', 'pd-task-sync.module.js'),
      path.join(root, 'src', 'product-development', 'pd-prefill-pricing-loader.module.js'),
      path.join(root, 'src', 'product-development', 'pd-dom.module.js'),
      path.join(root, 'src', 'product-development', 'pd-task-views.module.js'),
      path.join(root, 'src', 'product-development', 'pd-review-copywriting.module.js'),
      path.join(root, 'src', 'product-development', 'pd-docx-builders.module.js'),
      path.join(root, 'src', 'product-development', 'pd-copywriting-run.module.js'),
      path.join(root, 'src', 'product-development', 'pd-copywriting-intro.module.js'),
      path.join(root, 'src', 'product-development', 'pd-psd-text.module.js'),
      path.join(root, 'src', 'product-development', 'pd-psd-review-template.module.js'),
      path.join(root, 'src', 'product-development', 'pd-file-review.module.js'),
      path.join(root, 'src', 'product-development', 'pd-one-shot.module.js'),
      path.join(root, 'src', 'product-development', 'pd-batch-runners.module.js'),
      path.join(root, 'src', 'product-development', 'pd-dispatcher.module.js'),
    ],
    wrapSource(source) {
      const descriptor = {
        path: 'remote/userscript/' + productDevelopmentPrefillPricingFeatureAssetName,
        bytes: productDevelopmentPrefillPricingFeatureSource.length,
        sha256: productDevelopmentPrefillPricingFeatureHash,
      };
      const wrappers = productDevelopmentPrefillPricingExports.map((name) =>
        '  function ' + name + '(...args) { return productDevelopmentPrefillPricingModuleCall(' + JSON.stringify(name) + ', args); }').join('\n');
      return '  const PRODUCT_DEVELOPMENT_PREFILL_PRICING_DEPENDENCIES = Object.freeze(' + JSON.stringify(productDevelopmentPrefillPricingDependencies) + ');\n'
        + '  const PRODUCT_DEVELOPMENT_PREFILL_PRICING_ASSET = Object.freeze(' + JSON.stringify(descriptor) + ');\n'
        + source + '\n' + wrappers;
    },
    requiredSourceMarkers: [
      'function setupProductDevelopmentTaskTabs',
      'function productDevelopmentTaskTabsHtml',
      'function renderProductDevelopmentTaskDetail',
      'function loadProductDevelopmentTaskCache',
      'function saveProductDevelopmentTaskCache',
    ],
  },
  { name: 'magic-upload-actions', file: path.join(root, 'src', 'magic-upload-actions.module.js') },
  {
    name: 'copywriting-parser',
    file: path.join(root, 'src', 'copywriting-parser.module.js'),
    wrapSource(source) {
      const rulesDirectory = path.join(root, 'cloudflare/plm-cloud-backup/static/assets/v1/copywriting-parser-rules');
      const rulesFiles = fs.readdirSync(rulesDirectory)
        .filter((name) => /^[1-9]\d*\.json$/.test(name))
        .sort((left, right) => Number.parseInt(left, 10) - Number.parseInt(right, 10));
      const latestRulesFile = rulesFiles[rulesFiles.length - 1];
      if (!latestRulesFile) throw new Error('No versioned copywriting parser rules found');
      const fallback = JSON.parse(fs.readFileSync(path.join(rulesDirectory, latestRulesFile), 'utf8'));
      return `  const BUILTIN_COPYWRITING_PARSER_RULES = ${JSON.stringify(fallback)};\n${source}`;
    },
    requiredSourceMarkers: ['function parseCopywritingDocxRows', 'function buildMainstreamCopywriting'],
  },
  {
    name: 'core-app-main',
    files: [
      path.join(root, 'src', 'core-app-bootstrap.module.js'),
      path.join(root, 'src', 'core-privacy.module.js'),
      path.join(root, 'src', 'core-drawer-scan.module.js'),
      path.join(root, 'src', 'core-plm-sku-read.module.js'),
      path.join(root, 'src', 'core-plm-api.module.js'),
      path.join(root, 'src', 'core-sku-dimension-backfill.module.js'),
      path.join(root, 'src', 'core-material-parse.module.js'),
      path.join(root, 'src', 'core-size-image-artwork-example.module.js'),
      path.join(root, 'src', 'ui-components.module.js'),
      path.join(root, 'src', 'core-pro-preview.module.js'),
      path.join(root, 'src', 'core-panel-views.module.js'),
      path.join(root, 'src', 'core-magic-upload.module.js'),
      path.join(root, 'src', 'core-ledger-detail.module.js'),
      path.join(root, 'src', 'core-tools-size-image.module.js'),
      path.join(root, 'src', 'core-ledger-workbench.module.js'),
      path.join(root, 'src', 'copywriting-loading-assets.module.js'),
      path.join(root, 'src', 'core-detail-copywriting.module.js'),
    ],
    requiredSourceMarkers: ['const state = {', 'function renderShell', 'function renderLedger'],
  },
  {
    name: 'core-app-runtime',
    files: [
      path.join(root, 'src', 'core-events.module.js'),
      path.join(root, 'src', 'core-upload-automation.module.js'),
      path.join(root, 'src', 'core-project-nav.module.js'),
      path.join(root, 'src', 'core-excel-export.module.js'),
      path.join(root, 'src', 'core-download-utils.module.js'),
      path.join(root, 'src', 'core-manual-sku.module.js'),
      path.join(root, 'src', 'core-insights-export.module.js'),
      path.join(root, 'src', 'core-ledger-data.module.js'),
      path.join(root, 'src', 'core-ledger-ai.module.js'),
      path.join(root, 'src', 'core-cloud-backup.module.js'),
      path.join(root, 'src', 'core-cloud-client.module.js'),
      path.join(root, 'src', 'core-chat.module.js'),
      path.join(root, 'src', 'core-insights-support.module.js'),
      path.join(root, 'src', 'core-storage.module.js'),
      path.join(root, 'src', 'core-layout-utils.module.js'),
    ],
    wrapSource(source) {
      const descriptor = {
        path: 'remote/userscript/' + chatFeatureAssetName,
        bytes: chatFeatureBytes.length,
        sha256: chatFeatureHash,
      };
      return '  const CHAT_FEATURE_ASSET = Object.freeze(' + JSON.stringify(descriptor) + ');\n' + source;
    },
    requiredSourceMarkers: ['function handlePanelClick', 'function trimNumber', 'CHAT_FEATURE_ASSET'],
  },
];

function resolveModuleSource(module) {
  // A module may be a single `file` or an ordered `files` array; parts are
  // concatenated in order inside one marker region.
  const files = module.files || [module.file];
  // Normalize CRLF to LF so the artifact stays deterministic regardless of
  // which editor or checkout wrote the module files (core.autocrlf is on).
  const parts = files
    .map((file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trimEnd())
    .filter((part) => part.length > 0);
  const rawSource = parts.join('\n');
  const source = module.wrapSource ? module.wrapSource(rawSource) : rawSource;
  if (Array.isArray(module.requiredSourceMarkers)) {
    const missing = module.requiredSourceMarkers.filter((marker) => !source.includes(marker));
    if (missing.length) {
      throw new Error(`${module.name} source contract failed; missing: ${missing.join(', ')}`);
    }
  }
  return source;
}

// Replaces each selected module's marker region in the userscript source and
// returns the new full source. Pure: does not touch the filesystem.
function injectModules(output, selectedModules) {
  let result = output;
  for (const module of selectedModules) {
    const start = `  // <${module.name}-module>`;
    const end = `  // </${module.name}-module>`;
    const source = resolveModuleSource(module);
    const startIndex = result.indexOf(start);
    const endIndex = result.lastIndexOf(end);
    if (startIndex < 0 || endIndex < startIndex) throw new Error(`${module.name} module markers are missing`);
    result = result.slice(0, startIndex) + `${start}\n${source}\n${end}` + result.slice(endIndex + end.length);
  }
  return result;
}

function verifyOutputContract(output) {
  const requiredBootstrapMarkers = [
    'function productDevelopmentObjectCategoryHints',
  ];
  const missingBootstrapMarkers = requiredBootstrapMarkers.filter((marker) => !output.includes(marker));
  if (missingBootstrapMarkers.length) {
    throw new Error(`userscript bootstrap contract failed; missing: ${missingBootstrapMarkers.join(', ')}`);
  }

  const startupIndex = output.lastIndexOf('\n  startUserscript();');
  if (startupIndex < 0) throw new Error('userscript startup marker is missing');
  for (const name of ['cloud-assets', 'icon-assets', 'notifications', 'desktop-bridge', 'ui-loader', 'copywriting-parser', 'core-app-main']) {
    const moduleIndex = output.indexOf(`  // <${name}-module>`);
    if (moduleIndex < 0 || moduleIndex > startupIndex) {
      throw new Error(`${name} module must be initialized before userscript startup`);
    }
  }
  const eyeDataIndex = output.indexOf('const LAUNCHER_EYE_EXPRESSION_V =');
  if (eyeDataIndex < 0 || startupIndex < eyeDataIndex) throw new Error('Launcher eye data must initialize before userscript startup');
}

function main() {
  const requestedModules = new Set(process.argv.slice(2));
  const selectedModules = requestedModules.size
    ? modules.filter((module) => requestedModules.has(module.name))
    : modules;
  const output = fs.readFileSync(outputPath, 'utf8');
  const built = injectModules(output, selectedModules);
  verifyOutputContract(built);
  fs.writeFileSync(outputPath, built, 'utf8');
  const describeFiles = (module) => (module.files || [module.file]).map((file) => path.relative(root, file)).join(' + ');
  console.log(`Injected ${selectedModules.map(describeFiles).join(', ')} into ${path.relative(root, outputPath)}`);
}

if (require.main === module) {
  main();
}

module.exports = { modules, outputPath, injectModules, resolveModuleSource, verifyOutputContract };
