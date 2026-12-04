import { withBackupR2ReadTimeout } from './backup-r2-pilot.js';

const MAX_STORED_BYTES = 1_000_000_000;
// Even a billing period touching 32 UTC days stays well below the free limits.
const MAX_DAILY_WRITES = 1000;
const MAX_DAILY_READS = 3000;
const CHUNKS_PER_READ = 8;

export async function readBackupR2LiveChunk(env, userId, snapshotId, chunkIndex) {
  if (!env.BACKUP_R2_PILOT) return null;
  return withBackupR2ReadTimeout(async () => {
    const copy = await env.DB.prepare(`WITH candidates AS (
      SELECT object_key, etag, bytes, parts_json, NULL AS chunk_count, 0 AS priority FROM backup_r2_live_snapshots
        WHERE user_id = ? AND snapshot_id = ? AND invalidated = 0 AND etag <> ''
      UNION ALL
      SELECT object_key, etag, bytes, NULL AS parts_json, chunk_count, 1 AS priority FROM backup_r2_live_chunks
        WHERE user_id = ? AND snapshot_id = ? AND chunk_index = ? AND invalidated = 0 AND etag <> ''
    ) SELECT * FROM candidates WHERE EXISTS (SELECT 1 FROM backup_r2_live_state WHERE id = 1 AND enabled = 1)
      ORDER BY priority LIMIT 1`).bind(userId, snapshotId, userId, snapshotId, chunkIndex).first();
    if (!copy) return null;
    const parts = copy.parts_json ? JSON.parse(copy.parts_json) : null;
    const length = parts ? parts[chunkIndex] : copy.bytes;
    if (!Number.isSafeInteger(length) || length < 1) return null;
    const range = parts ? { offset: parts.slice(0, chunkIndex).reduce((sum, size) => sum + size, 0), length } : undefined;
    const object = await readBudgetedObject(env, copy, range);
    if (!object) return null;
    const data = await object.text();
    return new TextEncoder().encode(data).byteLength === length ? { data, chunkCount: parts?.length ?? copy.chunk_count } : null;
  });
}

async function readBudgetedObject(env, copy, range) {
  const admitted = await env.DB.prepare(`INSERT INTO backup_r2_live_daily_usage(day, reads)
    SELECT date('now'), 1 WHERE EXISTS (SELECT 1 FROM backup_r2_live_state WHERE id = 1 AND enabled = 1)
    ON CONFLICT(day) DO UPDATE SET reads = reads + 1 WHERE reads < ? RETURNING reads`).bind(MAX_DAILY_READS).first();
  if (!admitted) return null;
  const object = await env.BACKUP_R2_PILOT.get(copy.object_key, range ? { range } : undefined);
  return object?.etag === copy.etag && object.size === copy.bytes ? object : null;
}

export async function readDirectBackupR2(env, userId, snapshotId) {
  if (!env.BACKUP_R2_PILOT) return null;
  return withBackupR2ReadTimeout(async () => {
    const copy = await env.DB.prepare(`SELECT object_key, etag, bytes FROM backup_r2_live_snapshots
      WHERE user_id = ? AND snapshot_id = ? AND invalidated = 0 AND etag <> '' AND object_key LIKE 'live/direct/%'`)
      .bind(userId, snapshotId).first();
    return copy ? readBudgetedObject(env, copy) : null;
  });
}

async function reserveSnapshot(env, key, userId, snapshotId, size, parts, expectedManifest) {
  return env.DB.prepare(`INSERT OR IGNORE INTO backup_r2_live_snapshots
    (object_key, user_id, snapshot_id, bytes, parts_json)
    SELECT ?, ?, ?, ?, ? FROM backup_r2_live_state WHERE id = 1 AND enabled = 1 AND stored_bytes <= ?
      AND COALESCE((SELECT writes FROM backup_r2_live_daily_usage WHERE day = date('now')), 0) < ?
      AND (SELECT payload FROM user_backups WHERE user_id = ?) IS ?
      AND NOT EXISTS (SELECT 1 FROM user_backup_deletion_locks WHERE user_id = ?)
    RETURNING object_key`).bind(key, userId, snapshotId, size, JSON.stringify(parts),
    MAX_STORED_BYTES - size, MAX_DAILY_WRITES, userId, expectedManifest, userId).first();
}

export async function storeDirectBackupR2(env, { userId, snapshotId, size, chunkSize, body, checksum, previous, manifest, version }) {
  const key = `live/direct/${crypto.randomUUID()}`;
  const parts = Array.from({ length: Math.ceil(size / chunkSize) }, (_, index) => Math.min(chunkSize, size - index * chunkSize));
  await pruneDirectBackups(env, userId);
  if (!await reserveSnapshot(env, key, userId, snapshotId, size, parts, previous)) return 'limited';

  // The fixed-length stream enforces the reservation even when the sender omits Content-Length.
  const stream = new FixedLengthStream(size);
  const pump = new AbortController();
  let object;
  try {
    [object] = await Promise.all([
      env.BACKUP_R2_PILOT.put(key, stream.readable, { storageClass: 'Standard', sha256: checksum }),
      body.pipeTo(stream.writable, { signal: pump.signal }),
    ]);
  } finally {
    pump.abort();
  }
  if (!object?.etag || object.size !== size) throw new Error('R2 did not confirm the declared backup size');

  const [, result] = await env.DB.batch([
    env.DB.prepare(`UPDATE backup_r2_live_snapshots SET etag = ? WHERE object_key = ? AND invalidated = 0
      AND (SELECT payload FROM user_backups WHERE user_id = ?) IS ?
      AND NOT EXISTS (SELECT 1 FROM user_backup_deletion_locks WHERE user_id = ?)`).bind(object.etag, key, userId, previous, userId),
    env.DB.prepare(`INSERT INTO user_backups (user_id, payload, version, updated_at)
      SELECT ?, ?, ?, CURRENT_TIMESTAMP FROM backup_r2_live_snapshots
        WHERE object_key = ? AND etag = ? AND invalidated = 0
          AND NOT EXISTS (SELECT 1 FROM user_backup_deletion_locks WHERE user_id = ?)
      ON CONFLICT(user_id) DO UPDATE SET payload = excluded.payload, version = excluded.version, updated_at = CURRENT_TIMESTAMP
        WHERE user_backups.payload IS ?
          AND NOT EXISTS (SELECT 1 FROM user_backup_deletion_locks WHERE user_id = ?)`).bind(userId, manifest, version, key, object.etag, userId, previous, userId),
  ]);
  if (Number(result.meta?.changes ?? result.changes) > 0) return 'saved';
  await env.BACKUP_R2_PILOT.delete(key);
  await env.DB.prepare('DELETE FROM backup_r2_live_snapshots WHERE object_key = ?').bind(key).run();
  return 'stale';
}

async function pruneDirectBackups(env, userId) {
  // Keep the current and preceding direct snapshots, and give in-flight legacy restores time to finish.
  await env.DB.prepare(`UPDATE backup_r2_live_snapshots SET invalidated = 1 WHERE object_key IN (
    SELECT object_key FROM backup_r2_live_snapshots WHERE user_id = ? AND object_key LIKE 'live/direct/%'
      AND invalidated = 0 AND etag <> '' AND created_at < datetime('now', '-15 minutes')
      AND snapshot_id IS NOT (SELECT json_extract(payload, '$.snapshotId') FROM user_backups WHERE user_id = ?)
      AND EXISTS (SELECT 1 FROM backup_r2_live_state WHERE id = 1 AND enabled = 1)
      ORDER BY created_at DESC, object_key DESC LIMIT 32 OFFSET 1
  )`).bind(userId, userId).run();
  await deleteStaleBackupR2Copies(env, userId);
}

export async function mirrorBackupR2Snapshot(env, { userId, snapshotId, chunkCount, manifest }) {
  const { results } = await env.DB.prepare(`SELECT chunk_index, chunk_count, octet_length(chunk_data) AS bytes
    FROM user_backup_chunks WHERE user_id = ? AND snapshot_id = ? ORDER BY chunk_index`)
    .bind(userId, snapshotId).all();
  if (results.length !== chunkCount || results.some((part, index) =>
    part.chunk_index !== index || part.chunk_count !== chunkCount || !part.bytes)) return;
  const parts = results.map((part) => part.bytes);
  const size = parts.reduce((sum, bytes) => sum + bytes, 0);

  await deleteStaleBackupR2Copies(env, userId);
  const key = `live/snapshots/${crypto.randomUUID()}`;
  const admitted = await reserveSnapshot(env, key, userId, snapshotId, size, parts, manifest);
  if (!admitted) return;

  // Keep the reservation on uncertain writes until the later sweep confirms deletion.
  const stream = new FixedLengthStream(size);
  const [object] = await Promise.all([
    env.BACKUP_R2_PILOT.put(key, stream.readable, { storageClass: 'Standard' }),
    backupSnapshotStream(env, userId, snapshotId, parts).pipeTo(stream.writable),
  ]);
  const ready = object?.etag && object.size === size && await env.DB.prepare(`UPDATE backup_r2_live_snapshots SET etag = ?
    WHERE object_key = ? AND invalidated = 0 AND EXISTS (SELECT 1 FROM user_backups WHERE user_id = ? AND payload = ?)
      AND NOT EXISTS (SELECT 1 FROM user_backup_deletion_locks WHERE user_id = ?)
    RETURNING object_key`).bind(object.etag, key, userId, manifest, userId).first();
  if (ready) return;
  await env.BACKUP_R2_PILOT.delete(key);
  await env.DB.prepare('DELETE FROM backup_r2_live_snapshots WHERE object_key = ?').bind(key).run();
}

function backupSnapshotStream(env, userId, snapshotId, parts) {
  const encoder = new TextEncoder();
  let next = 0;
  return new ReadableStream({
    async pull(controller) {
      const end = Math.min(next + CHUNKS_PER_READ, parts.length);
      const { results } = await env.DB.prepare(`SELECT chunk_index, chunk_data FROM user_backup_chunks
        WHERE user_id = ? AND snapshot_id = ? AND chunk_index >= ? AND chunk_index < ? ORDER BY chunk_index`)
        .bind(userId, snapshotId, next, end).all();
      if (results.length !== end - next) throw new Error('R2 snapshot chunks changed');
      for (const row of results) {
        const bytes = encoder.encode(row.chunk_data);
        if (row.chunk_index !== next || bytes.byteLength !== parts[next]) throw new Error('R2 snapshot chunks changed');
        controller.enqueue(bytes);
        next++;
      }
      if (next === parts.length) controller.close();
    },
  });
}

async function deleteStaleBackupR2Copies(env, userId) {
  for (const table of ['backup_r2_live_chunks', 'backup_r2_live_snapshots']) {
    const { results } = await env.DB.prepare(`SELECT object_key FROM ${table} WHERE user_id = ?
      AND ((invalidated = 1 AND etag <> '') OR (etag = '' AND created_at < datetime('now', '-2 hours')))
      AND EXISTS (SELECT 1 FROM backup_r2_live_state WHERE id = 1 AND enabled = 1)
      LIMIT 32`).bind(userId).all();
    if (!results.length) continue;
    const keys = results.map((row) => row.object_key);
    await env.BACKUP_R2_PILOT.delete(keys);
    const placeholders = keys.map(() => '?').join(', ');
    await env.DB.prepare(`DELETE FROM ${table} WHERE object_key IN (${placeholders})`).bind(...keys).run();
  }
}
