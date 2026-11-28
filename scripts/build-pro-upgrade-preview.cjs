const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src/developer-pro-preview.module.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/developer-pro-preview.css'), 'utf8');
const version = /const SCRIPT_VERSION = '(\d+\.\d+\.\d+)'/.exec(source)?.[1];
const cssMarker = '__DEVELOPER_PRO_PREVIEW_CSS__';
if (!version || source.split(cssMarker).length !== 2) {
  throw new Error('Pro preview version or CSS marker is missing.');
}

const metadata = [
  '// ==UserScript==',
  '// @name         浮绒 · Pro 页面预览',
  '// @namespace    https://plm.westmonth.com/local-preview',
  '// @version      ' + version,
  '// @description  点击浮绒页头徽章，预览 Free 与 Pro 的功能对比。',
  '// @match        https://plm.westmonth.com/*',
  '// @grant        none',
  '// @run-at       document-idle',
  '// @noframes',
  '// ==/UserScript==',
].join('\n');

const outputPath = path.join(root, 'tmp', 'plm-pro-upgrade-preview.user.js');
const script = source.replace(cssMarker, () => JSON.stringify(css));
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, metadata + '\n\n' + script, 'utf8');
console.log('Wrote ' + path.relative(root, outputPath));
