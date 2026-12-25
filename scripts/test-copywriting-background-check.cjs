const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../src/core-detail-copywriting.module.js'), 'utf8');
const code = source.slice(source.indexOf('  function copywritingVisibleSignature('), source.indexOf('  function switchDetailViewTab('));
const record = { fileName: 'copy.docx', parserVersion: '1', fullText: 'Original', sections: [{ key: 'name', label: 'Name', text: 'Original' }], missingSections: [], changedSectionKeys: [], removedSections: [] };
async function runScenario({ fresh = false, result, error = null, initialRecord = record, entering = false, force = false, refreshVersion = '1' }) {
  const state = { selectedSku: 'SKU1', view: 'detail', copywritingMode: !entering, copywritingModeSku: entering ? '' : 'SKU1',
    copywritingRequestId: 0, copywritingCheckingSku: '', copywritingError: '', data: { sku: 'SKU1', copywriting: initialRecord } };
  let renders = 0;
  let version = '1';
  let reads = 0;
  const ctx = vm.createContext({ state, getCopywritingParserVersion: () => version, ensureCopywritingParserRules: async () => { version = refreshVersion; }, COPYWRITING_CACHE_DEBOUNCE_MS: 0,
    normalizeData: (value) => value, normalizeCopywritingRecord: (value) => value || null,
    getCopywritingDisplayRecord: (data) => data && data.copywriting || null,
    loadData: () => state.data, isCopywritingCheckFresh: () => fresh,
    chooseCopywritingLoadingMessage: () => ({ title: 'Loading' }),
    chooseCopywritingNotFoundMessage: () => 'Not found',
    stopScan() {}, stopMaterialWatch() {}, cancelDrawerTabFlow() {}, addLog() {}, showToast() {},
    expandPanel: (options) => { if (options.render) renders++; }, renderShell: () => { renders++; },
    wait: async () => {}, formatErrorMessage: (value) => String(value.message || value),
    tryHydrateCopywritingFromApi: async (_sku, opts) => { reads += 1; opts.onStatus('Checking'); if (error) throw error; return result; },
  });
  vm.runInContext(code, ctx);
  await ctx.openCopywritingFromCurrent(force);
  assert.equal(state.copywritingChecking, false);
  assert.equal(state.copywritingQuietCheck, false);
  return { renders, state, reads };
}
(async () => {
  let outcome = await runScenario({ fresh: true });
  assert.equal(outcome.renders, 0, 'Fresh cached copy does not rerender');
  assert.equal(outcome.reads, 0, 'Fresh cached copy skips the Word read');
  const refreshedRecord = { ...record, parserVersion: '2' };
  outcome = await runScenario({ fresh: true, refreshVersion: '2', result: { handled: true, data: { sku: 'SKU1', copywriting: refreshedRecord } } });
  assert.equal(outcome.reads, 1, 'A newly published parser version rereads even fresh cached copy');
  assert.equal(outcome.state.data.copywriting.parserVersion, '2');
  assert.equal(outcome.renders, 0, 'Identical content does not rerender after reparsing');
  outcome = await runScenario({ result: { handled: true, skipped: true, data: { sku: 'SKU1', copywriting: { ...record, lastCheckedAtMs: 10 } } } });
  assert.equal(outcome.renders, 0, 'An unchanged background check updates metadata without rerendering');
  outcome = await runScenario({ force: true, result: { handled: true, data: { sku: 'SKU1', copywriting: { ...record, fetchedAt: 'later' } } } });
  assert.equal(outcome.renders, 0, 'A manual reread with identical displayed copy does not rerender');
  const changed = { ...record, fullText: 'Updated', sections: [{ key: 'name', label: 'Name', text: 'Updated' }] };
  outcome = await runScenario({ result: { handled: true, updated: true, data: { sku: 'SKU1', copywriting: changed } } });
  assert.equal(outcome.renders, 1, 'Changed copy renders once');
  outcome = await runScenario({ result: { noFile: true } });
  assert.equal(outcome.renders, 1, 'Missing source produces an error indication');
  outcome = await runScenario({ error: new Error('offline') });
  assert.equal(outcome.renders, 1, 'Read errors remain visible');
  outcome = await runScenario({ entering: true, fresh: true });
  assert.equal(outcome.renders, 1, 'Entering the copywriting tab renders the cached content once');
  outcome = await runScenario({ initialRecord: null, result: { handled: true, data: { sku: 'SKU1', copywriting: record } } });
  assert(outcome.renders >= 2, 'An initial load renders progress and the new content');

  const pending = new Map();
  const cache = { SKU1: { sku: 'SKU1' }, SKU2: { sku: 'SKU2', copywriting: { ...record, fullText: 'SKU2 cached copy' } } };
  const state = { selectedSku: 'SKU1', view: 'detail', copywritingMode: true, copywritingModeSku: 'SKU1',
    copywritingError: '', copywritingStatus: '', copywritingRequestId: 0, copywritingCheckingSku: '', data: cache.SKU1 };
  let renders = 0;
  const switching = vm.createContext({ state, getCopywritingParserVersion: () => '1', ensureCopywritingParserRules: async () => {}, COPYWRITING_CACHE_DEBOUNCE_MS: 0,
    normalizeData: (value) => value, normalizeCopywritingRecord: (value) => value || null,
    getCopywritingDisplayRecord: (data) => data && data.copywriting || null,
    loadData: (sku) => cache[sku] || null, isCopywritingCheckFresh: () => false,
    chooseCopywritingLoadingMessage: () => ({ title: 'Loading' }),
    chooseCopywritingNotFoundMessage: () => 'Not found',
    stopScan() {}, stopMaterialWatch() {}, cancelDrawerTabFlow() {}, addLog() {}, showToast() {},
    expandPanel: (options) => { if (options.render) renders++; }, renderShell: () => { renders++; },
    wait: async () => {}, formatErrorMessage: (value) => String(value.message || value),
    tryHydrateCopywritingFromApi: (sku, opts) => {
      opts.onStatus('Reading ' + sku);
      return new Promise((resolve) => pending.set(sku, resolve));
    },
  });
  vm.runInContext(code, switching);
  const firstRead = switching.openCopywritingFromCurrent(false);
  await new Promise((resolve) => setImmediate(resolve));
  assert(pending.has('SKU1'), 'First SKU begins loading');
  const firstRenderCount = renders;
  state.selectedSku = 'SKU2';
  state.data = cache.SKU2;
  const secondRead = switching.openCopywritingFromCurrent(false);
  await new Promise((resolve) => setImmediate(resolve));
  assert(pending.has('SKU2'), 'A different SKU can start before the previous copywriting read finishes');
  assert(renders > firstRenderCount, 'Switching products immediately renders the newly selected copywriting view');
  assert.equal(state.copywritingCheckingSku, 'SKU2');
  assert.equal(state.data.copywriting.fullText, 'SKU2 cached copy', 'The selected product copy displays while its background check continues');
  pending.get('SKU1')({ handled: true, data: { sku: 'SKU1', copywriting: { ...record, fullText: 'SKU1 copy' } } });
  await firstRead;
  assert.equal(state.data.sku, 'SKU2', 'A stale result cannot replace the selected SKU data');
  assert.equal(state.copywritingChecking, true, 'A stale completion cannot clear the newer read state');
  assert.equal(state.copywritingCheckingSku, 'SKU2');
  pending.get('SKU2')({ handled: true, data: { sku: 'SKU2', copywriting: { ...record, fullText: 'SKU2 copy' } } });
  await secondRead;
  assert.equal(state.data.sku, 'SKU2');
  assert.equal(state.data.copywriting.fullText, 'SKU2 copy');
  assert.equal(state.copywritingChecking, false);
  assert.equal(state.copywritingCheckingSku, '');
  console.log('PASS: copywriting checks avoid redundant renders; SKU switches render immediately and ignore stale completions');
})().catch((error) => { console.error(error); process.exitCode = 1; });
