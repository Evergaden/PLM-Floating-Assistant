import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import worker from '../src/index.js';

const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../migrations/2026-12-03-backup-r2-pilot.sql', import.meta.url), 'utf8');
const liveMigration = readFileSync(new URL('../migrations/2026-12-03-backup-r2-live.sql', import.meta.url), 'utf8');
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
    body: body === undefined ? undefined : JSON.stringify(body),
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

function chunkBody(chunkIndex, data = parts[chunkIndex], mirrorToR2 = true) {
  return { backupKey, snapshotId, chunkIndex, chunkCount: parts.length, data, mirrorToR2 };
}

test('a new client copies ciphertext to Standard R2 while legacy clients still read and write the same chunk protocol', async () => {
  const { db, request, legacyChunk, calls, drain } = setup();
  db.exec('UPDATE backup_r2_live_state SET enabled = 1');
  assert.equal((await request('/backup/chunk', chunkBody(0))).status, 200);
  assert.equal((await request('/backup/chunk', chunkBody(1))).status, 200);
  assert.equal((await request('/backup/chunk', chunkBody(2, parts[2], false))).status, 200);
  await drain();
  assert.deepEqual(calls, { writes: 2, reads: 0 });
  assert.equal(db.prepare('SELECT writes FROM backup_r2_live_daily_usage').get().writes, 2);
  assert.equal(db.prepare('SELECT stored_bytes FROM backup_r2_live_state').get().stored_bytes, parts[0].length + parts[1].length);
  for (const [index, data] of parts.entries()) assert.equal((await (await legacyChunk(index)).json()).data, data);
  assert.deepEqual(calls, { writes: 2, reads: 2 });

  assert.equal((await request('/backup/chunk', chunkBody(0, 'bmV3', false))).status, 200);
  assert.equal((await (await legacyChunk(0)).json()).data, 'bmV3');
  assert.deepEqual(calls, { writes: 2, reads: 2 });

  // A later opt-in can reclaim the stale copy and admit a replacement.
  await request('/backup/chunk', chunkBody(0, 'bmV3'));
  await drain();
  assert.equal((await (await legacyChunk(0)).json()).data, 'bmV3');
  assert.deepEqual(calls, { writes: 3, reads: 3 });
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM backup_r2_live_chunks').get().count, 2);
  assert.equal(db.prepare('SELECT stored_bytes FROM backup_r2_live_state').get().stored_bytes, 'bmV3'.length + parts[1].length);
});

test('live storage and daily request caps and R2 failures fall back to D1', async () => {
  const { db, bucket, request, legacyChunk, calls, drain } = setup();
  db.exec('UPDATE backup_r2_live_state SET enabled = 1, stored_bytes = 1000000000');
  await request('/backup/chunk', chunkBody(0));
  await drain();
  assert.deepEqual(calls, { writes: 0, reads: 0 });
  db.exec("UPDATE backup_r2_live_state SET stored_bytes = 0; INSERT INTO backup_r2_live_daily_usage VALUES (date('now'), 1000, 0)");
  await request('/backup/chunk', chunkBody(0));
  await drain();
  assert.deepEqual(calls, { writes: 0, reads: 0 });
  db.exec("UPDATE backup_r2_live_daily_usage SET writes = 999 WHERE day = date('now')");
  await request('/backup/chunk', chunkBody(0));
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
