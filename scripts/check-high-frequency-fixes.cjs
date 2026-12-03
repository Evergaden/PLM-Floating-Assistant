const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'outputs/plm-material-summary.user.js'), 'utf8');
function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert(from >= 0 && to > from);
  return source.slice(from, to);
}

async function checkDirectBackup() {
  const data = 'QUJD'.repeat(300000);
  const calls = [];
  const context = vm.createContext({
    Uint8Array, TextEncoder, CLOUD_BACKUP_CHUNK_SIZE: 500000, CLOUD_BACKUP_MAX_CHUNKS: 64,
    createCloudBackupSnapshotId: () => 'snapshot-direct',
    getCloudBackupCryptoApi: () => require('node:crypto').webcrypto,
    createCloudBackupTooLargeError: () => new Error('payload too large'),
    cloudRequest: async (path, options) => {
      calls.push({ path, options });
      return { ok: true, userId: 'id', storage: 'r2' };
    },
  });
  vm.runInContext(section('  async function uploadCloudBackupEnvelope(', '  async function loadCloudBackupRecord('), context);
  assert.equal((await context.uploadCloudBackupEnvelope('id', 'test', { data })).storage, 'r2');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, '/backup/save-r2');
  assert.equal(calls[0].options.rawBody, data);
  const meta = JSON.parse(decodeURIComponent(calls[0].options.headers['x-plm-backup-meta']));
  assert.equal(meta.bytes, data.length);
  assert.equal(meta.payload.data, undefined);
  assert.equal(meta.sha256, require('node:crypto').createHash('sha256').update(data).digest('hex'));
  await assert.rejects(context.uploadCloudBackupEnvelope('id', 'test', { data: '' }), /payload too large/);
  assert.equal(calls.length, 1);
}

async function checkBackupAfterUpgrade() {
  let uploads = 0;
  const settings = { cloudBackupLastUpload: { backupId: 'id', hash: 'hash' } };
  const context = vm.createContext({
    state: { settings, index: [] }, myProfile: {}, L: {}, SCRIPT_VERSION: '3.1.95',
    PRODUCT_DEVELOPMENT_TRANSLATE_BACKUP_DIRTY_KEY: 'dirty',
    getCloudBackupKey: () => 'test-key', isCloudBackupKeyConflict: () => false,
    readProductDevelopmentStorage: () => null, writeProductDevelopmentStorage() {},
    buildCachePayload: () => ({ backupOwnerName: 'test-owner' }), sanitizeInsightsForCloudBackup() {},
    getCloudBackupId: async () => 'id', computeCloudBackupPayloadHash: async () => 'hash',
    encodeCloudBackupPayload: async () => ({}),
    uploadCloudBackupEnvelope: async () => {
      uploads++;
      return { ok: true, userId: 'id', storage: 'r2' };
    },
    saveSettings() {}, setCloudBackupStatus() {}, addLog() {}, refreshCloudBackupKeyGuide() {},
  });
  vm.runInContext(section('  async function saveCloudBackup(', '  function formatCloudBackupSaveError('), context);
  assert.equal(await context.saveCloudBackup({ silent: true }), true);
  assert.equal(settings.cloudBackupLastUpload.storage, 'r2');
  assert.equal(await context.saveCloudBackup({ silent: true }), true);
  assert.equal(uploads, 1, 'the first post-upgrade save migrates identical data; subsequent saves are deduplicated');
}

async function checkBatch(cancellation) {
  const queue = [{ sku: 'SKU1', status: 'pending' }, { sku: 'SKU2', status: 'pending' }];
  let calls = 0;
  const logs = [];
  const context = vm.createContext({
    state: {}, EXCEL_BATCH_PREPARE_RETRIES: 3,
    loadExcelBatchQueue: () => queue,
    updateExcelBatchQueueEntry: (sku, patch) => Object.assign(queue.find((item) => item.sku === sku), patch),
    expandPanel() {}, renderShell() {}, wait: async () => {},
    addLog: (...args) => logs.push(args), formatErrorMessage: (error) => error.message,
    getExcelBatchCacheSnapshot: () => ({ missing: [] }),
    prepareExcelBatchSku: async () => {
      calls++;
      if (cancellation || calls === 1) throw Object.assign(new Error('cancelled or temporary failure'), { name: cancellation ? 'AbortError' : 'Error' });
      return { missing: [], packQty: '10', purchasePrice: '6' };
    },
  });
  vm.runInContext(section('  async function startExcelBatchPreparation(', '  async function prepareExcelBatchSku('), context);
  await context.startExcelBatchPreparation();
  assert.equal(calls, cancellation ? 1 : 3);
  assert.equal(Boolean(context.state.batchExcelWorkerPaused), cancellation);
  assert.equal(context.state.batchExcelWorkerRunning, false);
  assert(queue.every((item) => item.status === (cancellation ? 'pending' : 'ready')));
  if (cancellation) assert(logs.every((item) => item[0] === 'info'));
}

function checkServerCleanup() {
  const worker = fs.readFileSync(path.join(root, 'cloudflare/plm-cloud-backup/src/index.js'), 'utf8');
  const save = worker.slice(worker.indexOf('async function handleBackupSave('), worker.indexOf('async function handleBackupChunkSave('));
  const queries = [...save.matchAll(/(?:`|")(DELETE FROM user_backup_chunks[^`"]*)(?:`|")/g)].map((match) => match[1]);
  assert.equal(queries.length, 1, 'inline cleanup query');
  const chunked = save.match(/`\s*(DELETE FROM user_backup_chunks[\s\S]*?)`/)[1];
  const result = spawnSync('python', ['-c', `
import sqlite3, sys, json
queries=json.loads(sys.argv[1])
for query in queries:
 db=sqlite3.connect(':memory:')
 db.execute('CREATE TABLE user_backup_chunks(user_id TEXT,snapshot_id TEXT,created_at TEXT)')
 for user,snapshot,age in [('u','committed','-2 days'),('u','uploading','-1 hour'),('u','stale','-2 days'),('other','stale','-2 days')]:
  db.execute("INSERT INTO user_backup_chunks VALUES(?,?,datetime('now',?))",(user,snapshot,age))
 db.execute(query,('u','committed') if 'snapshot_id !=' in query else ('u',))
 rows=set(db.execute('SELECT user_id,snapshot_id FROM user_backup_chunks'))
 assert ('u','uploading') in rows
 assert ('other','stale') in rows
 assert ('u','stale') not in rows
 if 'snapshot_id !=' in query: assert ('u','committed') in rows
print('SQLite cleanup checks passed: concurrent upload and committed snapshot retained; stale orphan removed.')
`, JSON.stringify([chunked, queries[0]])], { encoding: 'utf8' });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
  process.stdout.write(result.stdout);
}

(async () => {
  await checkDirectBackup();
  await checkBackupAfterUpgrade();
  await checkBatch(true);
  await checkBatch(false);
  checkServerCleanup();
  console.log('PASS: one direct R2 request, legacy cleanup, and Excel retry.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
