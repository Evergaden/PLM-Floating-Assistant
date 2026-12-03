import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import worker from '../src/index.js';

const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../migrations/2026-12-03-backup-r2-pilot.sql', import.meta.url), 'utf8');
const liveMigration = readFileSync(new URL('../migrations/2026-12-03-backup-r2-live.sql', import.meta.url), 'utf8');
const wholeMigration = readFileSync(new URL('../migrations/2026-12-03-backup-r2-whole.sql', import.meta.url), 'utf8');
globalThis.FixedLengthStream = class extends TransformStream {
  constructor() { super(); }
};
const backupKey = 'legacy-backup-password';
const backupId = createHash('sha256').update(backupKey).digest('hex');
const snapshotId = 'legacy-snapshot-1';
const owner = 'Test User';
const parts = ['QUJD', 'REVGR0hJ', 'Sg=='];

function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  db.exec(migration);
  db.exec(migration);
  db.exec(liveMigration);
  db.exec(liveMigration);
  db.exec(wholeMigration);
  db.exec(wholeMigration);
  db.exec("UPDATE backup_r2_pilot_budget SET enabled_until = datetime('now', '+7 days')");

  function prepare(sql) {
    const statement = db.prepare(sql);
    return bind();
    function bind(...params) {
      return {
        bind,
        first: async () => statement.get(...params) ?? null,
        all: async () => ({ results: statement.all(...params) }),
        run: async () => statement.run(...params),
      };
    }
  }

  const objects = new Map();
  const calls = { writes: 0, reads: 0 };
  const bucket = {
    async put(key, data, options) {
      calls.writes += 1;
      assert.equal(options.storageClass, 'Standard');
      if (data instanceof ReadableStream) data = await new Response(data).text();
      if (options.sha256) assert.equal(options.sha256, createHash('sha256').update(data).digest('hex'));
      const etag = createHash('md5').update(data).digest('hex');
      objects.set(key, { data, etag });
      return { etag, size: data.length };
    },
    async get(key, options) {
      calls.reads += 1;
      const object = objects.get(key);
      if (!object) return null;
      const { range } = options ?? {};
      return {
        etag: object.etag,
        size: object.data.length,
        body: new Response(object.data).body,
        text: async () => range ? object.data.slice(range.offset, range.offset + range.length) : object.data,
      };
    },
    async delete(keys) {
      for (const key of [keys].flat()) objects.delete(key);
    },
  };
  const dbBinding = { prepare, batch: async (statements) => Promise.all(statements.map((statement) => statement.run())) };
  const env = {
    DB: dbBinding, BACKUP_R2_PILOT: bucket, BACKUP_R2_PILOT_SECRET: 'ops-secret',
    API_KEY: 'legacy-api-key', WORKER_TOKEN_SECRET: 'worker-test-secret',
  };

  const background = [];
  const request = (path, body, headers = { 'x-api-key': env.API_KEY }) => worker.fetch(new Request('https://worker.test' + path, {
    headers: body === undefined ? headers : { 'content-type': 'application/json', ...headers },
    method: body === undefined ? 'GET' : 'POST',
    body: typeof body === 'string' ? body : body === undefined ? undefined : JSON.stringify(body),
  }), env, { waitUntil: (task) => background.push(task) });
  const legacyChunk = (index) => request(`/backup/load-chunk?backupKey=${backupKey}&snapshotId=${snapshotId}&chunkIndex=${index}`);
  const migrate = () => request('/ops/backup-r2-pilot', {}, { authorization: `Bearer ${env.BACKUP_R2_PILOT_SECRET}` });
  const seed = async () => {
    for (const [chunkIndex, data] of parts.entries()) {
      const response = await request('/backup/chunk', { backupKey, snapshotId, chunkIndex, chunkCount: parts.length, data });
      assert.equal(response.status, 200);
    }
    const response = await request('/backup/save', { backupKey, version: 'legacy', payload: {
      backupOwnerName: owner, format: 'plm-backup-v2', encryption: 'aes-256-gcm',
      chunked: true, snapshotId, chunkCount: parts.length, chunkSize: 8,
    } });
    assert.equal(response.status, 200);
  };
  return {
    db, bucket, calls, request, legacyChunk, migrate, seed,
    drain: () => Promise.all(background.splice(0)),
  };
}

test('legacy upload, manifest, chunk restore and mobile restore keep their response contracts', async () => {
  const { db, calls, request, legacyChunk, migrate, seed } = setup();
  await seed();
  const baseline = await (await legacyChunk(1)).json();
  assert.equal(baseline.data, parts[1]);
  const manifestPath = `/backup/load?backupId=${backupId}`;
  const originalManifest = await (await request(manifestPath)).json();
  assert.equal((await request('/ops/backup-r2-pilot', {})).status, 401);
  assert.equal((await migrate()).status, 200);
  assert.deepEqual(calls, { writes: 1, reads: 1 });
  assert.deepEqual(await (await request(manifestPath)).json(), originalManifest);
  assert.deepEqual(await (await legacyChunk(1)).json(), baseline);
  assert.deepEqual(await (await request(`/backup/load-chunk?backupId=${backupId}&snapshotId=${snapshotId}&chunkIndex=1`)).json(), baseline);

  const login = await (await request('/remote-api/login', { backupKey, name: owner }, {})).json();
  assert.ok(login.token);
  const mobile = await (await request('/remote-api/backup', undefined, { authorization: `Bearer ${login.token}` })).json();
  assert.equal(mobile.payload.data, parts.join(''));
  assert.equal('chunked' in mobile.payload, false);
  assert.deepEqual(calls, { writes: 1, reads: 4 });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM user_backup_chunks').get().n, parts.length);

  // A legacy retry can overwrite the same chunk and must invalidate the copy atomically.
  const response = await request('/backup/chunk', { backupKey, snapshotId, chunkIndex: 1, chunkCount: parts.length, data: 'bmV3' });
  assert.equal(response.status, 200);
  assert.equal((await (await legacyChunk(1)).json()).data, 'bmV3');
  assert.deepEqual(calls, { writes: 1, reads: 4 });
});

test('failed R2, exhausted budget and expired window keep old restores available', async () => {
  const { db, bucket, calls, legacyChunk, migrate, seed } = setup();
  await seed();
  assert.equal((await (await migrate()).json()).status, 'migrated');
  bucket.get = async () => { calls.reads += 1; throw new Error('R2 unavailable'); };
  assert.equal((await (await legacyChunk(0)).json()).data, parts[0]);
  db.exec('UPDATE backup_r2_pilot_budget SET class_b = 1024');
  assert.equal((await (await legacyChunk(0)).json()).data, parts[0]);
  db.exec("UPDATE backup_r2_pilot_budget SET class_b = 0, enabled_until = datetime('now', '-1 minute')");
  assert.equal((await (await legacyChunk(0)).json()).data, parts[0]);
  assert.deepEqual(calls, { writes: 1, reads: 2 });
});

test('concurrent migration attempts cannot double-write and changes during upload cannot publish', async () => {
  const { db, bucket, calls, legacyChunk, migrate, seed } = setup();
  await seed();
  const put = bucket.put;
  bucket.put = async (...args) => {
    db.prepare('UPDATE user_backup_chunks SET chunk_data = ? WHERE user_id = ? AND snapshot_id = ? AND chunk_index = 0')
      .run('Q0hBTkdF', backupId, snapshotId);
    return put(...args);
  };
  const results = await Promise.all([migrate(), migrate()]);
  assert.deepEqual((await Promise.all(results.map((response) => response.json()))).map((result) => result.status).sort(), ['busy', 'changed']);
  assert.equal((await (await legacyChunk(0)).json()).data, 'Q0hBTkdF');
  const budget = db.prepare('SELECT stored_bytes, class_a, class_b FROM backup_r2_pilot_budget').get();
  assert.equal(budget.stored_bytes, parts.join('').length);
  assert.deepEqual([budget.class_a, budget.class_b], [1, 1]);
  assert.deepEqual(calls, { writes: 1, reads: 1 });
});

function chunkBody(chunkIndex, data = parts[chunkIndex], resumable = true) {
  return { backupKey, snapshotId, chunkIndex, chunkCount: parts.length, data, resumable };
}

function newSave(baseRevision, id = snapshotId) {
  return { backupId, version: '3.1.93', baseRevision, mirrorToR2: true, payload: {
    backupOwnerName: owner, format: 'plm-backup-v2', encryption: 'aes-256-gcm',
    chunked: true, snapshotId: id, chunkCount: parts.length,
  } };
}

test('resumed uploads skip received slots and repeated commits mirror one whole snapshot to R2', async () => {
  const { db, request, legacyChunk, calls, drain } = setup();
  db.exec('UPDATE backup_r2_live_state SET enabled = 1');
  const progress = `/backup/progress?backupId=${backupId}&snapshotId=${snapshotId}&chunkCount=${parts.length}`;
  assert.equal((await request('/backup/chunk', chunkBody(0))).status, 200);
  assert.equal((await request('/backup/chunk', chunkBody(0, 'bmV3'))).status, 409);
  const state = await (await request(progress)).json();
  assert.deepEqual(state, { revision: 'empty', committed: false, received: [0] });
  for (const index of [1, 2]) assert.equal((await request('/backup/chunk', chunkBody(index))).status, 200);
  assert.deepEqual(calls, { writes: 0, reads: 0 });
  const saves = await Promise.all([request('/backup/save', newSave(state.revision)), request('/backup/save', newSave(state.revision))]);
  assert(saves.every((response) => response.status === 200));
  await drain();
  assert.equal((await request('/backup/save', newSave(state.revision))).status, 200);
  await drain();
  assert.deepEqual(calls, { writes: 1, reads: 0 });
  assert.equal(db.prepare('SELECT writes FROM backup_r2_live_daily_usage').get().writes, 1);
  assert.equal(db.prepare('SELECT stored_bytes FROM backup_r2_live_state').get().stored_bytes, parts.join('').length);
  assert.equal((await (await request(progress)).json()).committed, true);
  for (const [index, data] of parts.entries()) assert.equal((await (await legacyChunk(index)).json()).data, data);
  assert.deepEqual(calls, { writes: 1, reads: 3 });

  assert.equal((await request('/backup/chunk', chunkBody(0, 'bmV3', false))).status, 200);
  assert.equal((await (await legacyChunk(0)).json()).data, 'bmV3');
  assert.deepEqual(calls, { writes: 1, reads: 3 });
});

test('resuming an older upload cannot overwrite a newer legacy commit', async () => {
  const { request, seed } = setup();
  const other = 'later-snapshot-2';
  const path = `/backup/progress?backupId=${backupId}&snapshotId=${other}&chunkCount=${parts.length}`;
  const { revision } = await (await request(path)).json();
  for (const index of [0, 1, 2]) await request('/backup/chunk', { ...chunkBody(index), snapshotId: other });
  await seed();
  assert.equal((await request('/backup/save', newSave(revision, other))).status, 409);
  const state = await (await request(`/backup/load?backupId=${backupId}`)).json();
  assert.equal(state.payload.snapshotId, snapshotId);
});

test('live storage and daily request caps and R2 failures fall back to D1', async () => {
  const { db, bucket, request, legacyChunk, calls, drain, seed } = setup();
  await seed();
  db.exec('UPDATE backup_r2_live_state SET enabled = 1, stored_bytes = 1000000000');
  await request('/backup/save', newSave('empty'));
  await drain();
  assert.deepEqual(calls, { writes: 0, reads: 0 });
  db.exec("UPDATE backup_r2_live_state SET stored_bytes = 0; INSERT INTO backup_r2_live_daily_usage VALUES (date('now'), 1000, 0)");
  await request('/backup/save', newSave('empty'));
  await drain();
  assert.deepEqual(calls, { writes: 0, reads: 0 });
  db.exec("UPDATE backup_r2_live_daily_usage SET writes = 999 WHERE day = date('now')");
  await request('/backup/save', newSave('empty'));
  await drain();
  assert.deepEqual(calls, { writes: 1, reads: 0 });
  db.exec('UPDATE backup_r2_live_daily_usage SET reads = 3000');
  assert.equal((await (await legacyChunk(0)).json()).data, parts[0]);
  assert.deepEqual(calls, { writes: 1, reads: 0 });
  db.exec('UPDATE backup_r2_live_daily_usage SET reads = 0');
  bucket.get = async () => { calls.reads += 1; throw new Error('simulated R2 failure'); };
  assert.equal((await (await legacyChunk(0)).json()).data, parts[0]);
  assert.deepEqual(calls, { writes: 1, reads: 1 });
});

function uploadDirect(request, data, options = {}) {
  const meta = { backupId, snapshotId, version: '3.1.95', bytes: data.length,
    sha256: createHash('sha256').update(data).digest('hex'),
    payload: { backupOwnerName: owner, format: 'plm-backup-v2', encryption: 'aes-256-gcm' }, ...options };
  return request('/backup/save-r2', data, { 'x-api-key': 'legacy-api-key', 'content-type': 'application/octet-stream',
    'x-plm-backup-meta': encodeURIComponent(JSON.stringify(meta)) });
}

test('direct upload stores only metadata in D1 and is compatible with whole, legacy and mobile restores', async () => {
  const { db, calls, request, legacyChunk, drain } = setup();
  db.exec('UPDATE backup_r2_live_state SET enabled = 1');
  const data = 'QUJD'.repeat(125000) + 'REVG';
  const saved = await (await uploadDirect(request, data)).json();
  assert.equal(saved.storage, 'r2');
  assert.equal((await uploadDirect(request, data)).status, 200);
  await drain();
  assert.deepEqual(calls, { writes: 1, reads: 0 });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM user_backup_chunks').get().n, 0);
  const manifest = (await (await request(`/backup/load?backupId=${backupId}`)).json()).payload;
  assert.equal(manifest.storage, 'r2-direct');
  assert.equal(manifest.chunkCount, 2);
  assert.equal(manifest.data, undefined);
  assert.equal((await (await legacyChunk(1)).json()).data, 'REVG');
  assert.equal(await (await request(`/backup/load-r2?backupId=${backupId}&snapshotId=${snapshotId}`)).text(), data);
  const login = await (await request('/remote-api/login', { backupKey, name: owner }, {})).json();
  const mobile = await (await request('/remote-api/backup', undefined, { authorization: `Bearer ${login.token}` })).json();
  assert.equal(mobile.payload.data, data);
  assert.deepEqual(calls, { writes: 1, reads: 3 });
});

test('refused or interrupted direct uploads keep the previous backup and spend only reserved quota', async () => {
  const { db, bucket, calls, request, seed } = setup();
  await seed();
  db.exec('UPDATE backup_r2_live_state SET enabled = 1, stored_bytes = 1000000000');
  const pending = 'direct-new-snapshot';
  assert.equal((await uploadDirect(request, 'QUJD', { snapshotId: pending })).status, 429);
  assert.equal(calls.writes, 0);
  db.exec('UPDATE backup_r2_live_state SET stored_bytes = 0');
  bucket.put = async () => { calls.writes++; throw new Error('interrupted'); };
  assert.equal((await uploadDirect(request, 'QUJD', { snapshotId: pending })).status, 503);
  assert.equal(calls.writes, 1);
  assert.equal(db.prepare('SELECT writes FROM backup_r2_live_daily_usage').get().writes, 1);
  assert.equal((await (await request(`/backup/load?backupId=${backupId}`)).json()).payload.snapshotId, snapshotId);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM user_backup_chunks').get().n, parts.length);
});
