const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { gzipSync } = require('node:zlib');

const root = path.resolve(__dirname, '..');
const sourcePath = path.join(root, 'outputs', 'plm-material-summary.user.js');
const preview = process.argv.includes('--preview');
const workspacePreview = process.argv.includes('--workspace-preview');
if (preview && workspacePreview) throw new Error('Choose --preview or --workspace-preview');
const fullOutputPath = path.join(root, 'outputs', 'plm-material-summary.workspace-preview.user.js');
const outputPath = path.join(root, 'outputs', workspacePreview
  ? 'plm-material-summary.workspace-preview.min.user.js' : preview
  ? 'plm-material-summary.min.preview.user.js'
  : 'plm-material-summary.min.user.js');
let source = fs.readFileSync(sourcePath, 'utf8');
const localImageModule = fs.readFileSync(path.join(root, 'src', 'local-image-cache.module.js'), 'utf8').trimEnd();
const localImagePattern = /  \/\/ <local-image-cache-module>[\s\S]*?  \/\/ <\/local-image-cache-module>/;
if (!localImagePattern.test(source)) throw new Error('Local image cache module marker is missing');
source = source.replace(localImagePattern, () => '  // <local-image-cache-module>\n' + localImageModule + '\n  // </local-image-cache-module>');
const lucianModule = fs.readFileSync(path.join(root, 'src', 'lucian-preview.module.js'), 'utf8').trimEnd();
const lucianModulePattern = /  \/\/ <lucian-preview-module>[\s\S]*?  \/\/ <\/lucian-preview-module>/;
if (!lucianModulePattern.test(source)) throw new Error('Lucian module build marker is missing');
source = source.replace(lucianModulePattern, () => '  // <lucian-preview-module>\n' + lucianModule + '\n  // </lucian-preview-module>');
// The cloud stylesheet is authoritative. Keep a compressed snapshot for offline
// starts and for older cached stylesheets that do not contain these modules.
const migratedModules = ['workspace-preview.css', 'lucian-preview.css', 'header-search.css', 'sku-search-filters.css',
  'ledger-workspace.css', 'data-log-trigger.css', 'home-collection.css', 'detail-view-tabs.css', 'privacy-consent.css',
  'sku-detail-layout.css', 'material-cards.css', 'parameter-focus.css', 'development-detail-jump.css',
  'typography.css', 'shared-typography.css', 'my-profile.css', 'pro-preview.css', 'parameter-image-layout.css',
  'night-theme.css', 'home-task-counts.css', 'ui-components.css'];
const modulesDirectory = path.join(root, 'cloudflare', 'plm-cloud-backup', 'ui-src', 'modules');
const privacyConsentCss = fs.readFileSync(path.join(modulesDirectory, 'privacy-consent.css'), 'utf8')
  .replace(/\r\n/g, '\n').trimEnd();
const fallbackCss = migratedModules.map((name) => '/* source: modules/' + name + ' (module) */\n' +
  fs.readFileSync(path.join(modulesDirectory, name), 'utf8').replace(/\r\n/g, '\n').trimEnd()).join('\n\n');
const fallbackGzip = gzipSync(Buffer.from(fallbackCss), { level: 9 }).toString('base64');
if (!/^  const MIGRATED_UI_MODULES_GZIP = .*;$/m.test(source)) throw new Error('Migrated UI fallback marker is missing');
let syncedSource = source.replace(/^  const MIGRATED_UI_MODULES_GZIP = .*;$/m, () => '  const MIGRATED_UI_MODULES_GZIP = ' + JSON.stringify(fallbackGzip) + ';');
if (!/^  const PRIVACY_GATE_FALLBACK_CSS = .*;$/m.test(syncedSource)) throw new Error('Privacy gate fallback CSS build marker is missing');
syncedSource = syncedSource.replace(/^  const PRIVACY_GATE_FALLBACK_CSS = .*;$/m, () => '  const PRIVACY_GATE_FALLBACK_CSS = ' + JSON.stringify(privacyConsentCss) + ';');
const copywritingCss = ['product-development-copywriting.css', 'bom-material-form.css', 'product-development-file-review.css']
  .map((name) => fs.readFileSync(path.join(root, 'cloudflare', 'plm-cloud-backup', 'ui-src', 'modules', name), 'utf8')).join('\n');
const copywritingCssGzip = gzipSync(Buffer.from(copywritingCss), { level: 9 }).toString('base64');
const copywritingCssMarker = /^  const PRODUCT_DEVELOPMENT_COPYWRITING_CSS(?:_GZIP)? = .*;$/m;
if (!copywritingCssMarker.test(syncedSource)) throw new Error('Copywriting CSS build marker is missing');
syncedSource = syncedSource.replace(copywritingCssMarker, () => '  const PRODUCT_DEVELOPMENT_COPYWRITING_CSS_GZIP = ' + JSON.stringify(copywritingCssGzip) + ';');
if (syncedSource !== fs.readFileSync(sourcePath, 'utf8')) fs.writeFileSync(sourcePath, syncedSource, 'utf8');
source = syncedSource;
if (workspacePreview) {
  const workerDir = path.join(root, 'cloudflare', 'plm-cloud-backup');
  const { outputDirectory, version } = JSON.parse(fs.readFileSync(path.join(workerDir, 'ui-src', 'release.json'), 'utf8'));
  const hostedCss = fs.readFileSync(path.join(workerDir, outputDirectory, 'ui-' + version + '.css'));
  const bundledUiCss = gzipSync(hostedCss, { level: 9 }).toString('base64');
  source = source
    .replace("const WORKSPACE_PREVIEW = false;", 'const WORKSPACE_PREVIEW = true;')
    .replace("const BUNDLED_UI_CSS_GZIP = '';", 'const BUNDLED_UI_CSS_GZIP = ' + JSON.stringify(bundledUiCss) + ';')
    // The full stylesheet already contains the module fallbacks used by the normal build.
    .replace(/^  const MIGRATED_UI_MODULES_GZIP = .*;$/m, "  const MIGRATED_UI_MODULES_GZIP = '';")
    // Preserve @name/@namespace so updating retains the manager's GM cache.
    .replace('// @description  ', '// @description  [布局验证版] ');
  if (!source.includes('const WORKSPACE_PREVIEW = true;') || !source.includes("const MIGRATED_UI_MODULES_GZIP = '';") || !source.includes(bundledUiCss)) {
    throw new Error('Workspace preview build markers are missing');
  }
  fs.writeFileSync(fullOutputPath, source, 'utf8');
  console.log(`Wrote ${path.relative(root, fullOutputPath)}`);
}
const metadataEndMarker = '// ==/UserScript==';
const metadataEnd = source.indexOf(metadataEndMarker);

if (metadataEnd < 0) throw new Error('userscript metadata marker is missing');

const metadata = source.slice(0, metadataEnd + metadataEndMarker.length).trimEnd();
const licenses = (source.match(/\/\* @license[\s\S]*?\*\//g) || []).join('\n\n');
// These modules serialize functions into Worker source strings. Their names
// and references must survive mangling; ordinary application functions need not.
const workerFunctionNames = new Set(['clamp', 'trimNumber', 'formatSizeImageNumber', 'drawImageTraceWatermark', 'number']);
for (const file of ['parameter-image.module.js', 'core-tools-size-image.module.js']) {
  const workerModule = fs.readFileSync(path.join(root, 'src', file), 'utf8');
  for (const match of workerModule.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)) workerFunctionNames.add(match[1]);
}
const workerFunctionNameTrie = { terminal: false, children: new Map() };
workerFunctionNames.forEach((name) => {
  let node = workerFunctionNameTrie;
  for (const character of name) {
    if (!node.children.has(character)) node.children.set(character, { terminal: false, children: new Map() });
    node = node.children.get(character);
  }
  node.terminal = true;
});
const serializeWorkerFunctionNameTrie = (node) => {
  const alternatives = node.terminal ? [''] : [];
  const leafCharacters = [];
  Array.from(node.children.entries()).sort(([a], [b]) => a.localeCompare(b)).forEach(([character, child]) => {
    if (child.terminal && child.children.size === 0) leafCharacters.push(character);
    else alternatives.push((character === '$' ? '\\$' : character) + serializeWorkerFunctionNameTrie(child));
  });
  if (leafCharacters.length === 1) alternatives.push(leafCharacters[0] === '$' ? '\\$' : leafCharacters[0]);
  else if (leafCharacters.length > 1) alternatives.push('[' + leafCharacters.join('') + ']');
  if (alternatives.length === 1) return alternatives[0];
  return '(?:' + alternatives.join('|') + ')';
};
const keepWorkerFunctionNames = '/^(?:' + serializeWorkerFunctionNameTrie(workerFunctionNameTrie) + ')$/';
const npxCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npx-cli.js');
const npx = process.platform === 'win32' && fs.existsSync(npxCli) ? process.execPath : 'npx';
const sourceArgument = path.relative(root, workspacePreview ? fullOutputPath : sourcePath);
const npxArgs = [
  '--yes',
  'terser@5.44.0',
  sourceArgument,
  '--compress',
  'keep_fnames=true',
  '--mangle',
  'keep_fnames=' + keepWorkerFunctionNames,
  '--comments',
  'false',
  ...(preview ? ['--format', 'beautify=true,semicolons=false,max_line_len=2000'] : []),
];
const viaNpxCli = process.platform === 'win32' && fs.existsSync(npxCli);
let command = npx;
let commandArgs = viaNpxCli ? [npxCli, ...npxArgs] : npxArgs;
if (process.platform === 'win32') {
  // npx starts the package command through cmd.exe, which limits a command line to 8191
  // characters; the keep_fnames pattern alone is some 6000 once cmd.exe escapes it. Ask npx
  // where it put the pinned release and run Terser's entry script with node instead.
  const located = spawnSync(command, [...(viaNpxCli ? [npxCli] : []), '--yes', '--package', npxArgs[1], '--call', 'where terser'], {
    encoding: 'utf8',
    cwd: root,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const shim = String(located.stdout || '').split(/\r?\n/).map((line) => line.trim()).find((line) => /[\\/]_npx[\\/]/.test(line));
  if (shim) {
    command = process.execPath;
    commandArgs = [path.join(path.dirname(shim), '..', 'terser', 'bin', 'terser'), ...npxArgs.slice(2)];
  }
}
const result = spawnSync(command, commandArgs, {
  encoding: 'utf8',
  cwd: root,
  maxBuffer: 16 * 1024 * 1024,
  stdio: ['ignore', 'pipe', 'inherit'],
});

if (result.error) throw result.error;
if (result.status !== 0) throw new Error(`Terser failed with exit code ${result.status}`);

const minified = String(result.stdout || '')
  .trim()
  .split(/\r?\n/)
  .map((line) => line.trimEnd())
  .join('\n');
if (!minified) throw new Error('Terser returned an empty output');

const installableSource = `${metadata}\n\n${licenses ? `${licenses}\n\n` : ''}${minified}\n`;
const maxInstallableBytes = 2097152;
const installableBytes = Buffer.byteLength(installableSource, 'utf8');
if (!preview && installableBytes > maxInstallableBytes) {
  throw new Error(`Installable userscript exceeds ${maxInstallableBytes} UTF-8 bytes: ${installableBytes}`);
}
fs.writeFileSync(outputPath, installableSource, 'utf8');
console.log(`Wrote ${path.relative(root, outputPath)} (${installableSource.length} characters, ${installableBytes} UTF-8 bytes)`);
