const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../src/core-tools-size-image.module.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../cloudflare/plm-cloud-backup/ui-src/modules/batch-excel-layout.css'), 'utf8');
const start = source.indexOf('  function batchExcelViewHtml(');
const end = source.indexOf('\n  function getExcelBatchQueueStats(', start);
assert(start >= 0 && end > start);
const state = { batchExcelMode: 'merge', batchExcelStatus: '', batchExcelInput: '' };
const context = vm.createContext({ state, loadExcelBatchQueue: () => [],
  getExcelBatchQueueStats: () => ({ total: 0, ready: 0, partial: 0, generatable: 0, downloaded: 0 }),
  getExcelBatchQueueRowsHtml: () => '', iconHtml: () => '', escapeHtml: String,
});
vm.runInContext(source.slice(start, end), context);
let html = context.batchExcelViewHtml();
assert(!html.includes('BATCH EXCEL') && !html.includes('分别下载方便逐个发送') && !html.includes('数据不完整也可生成'));
assert.match(html, /data-mode="merge"[^>]*aria-pressed="true"/);
assert.match(html, /data-mode="separate"[^>]*aria-pressed="false"/);
assert.match(css, /\.pfh-batch-excel-mode\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
assert.match(css, /--pfh-font-weight-heading:\s*400/);
state.batchExcelStatus = '正在补全 SKU1';
html = context.batchExcelViewHtml();
assert(html.includes('正在补全 SKU1'), 'real progress and error messages remain visible');
console.log('PASS: batch Excel page removes redundant copy, stacks modes and preserves live status');
