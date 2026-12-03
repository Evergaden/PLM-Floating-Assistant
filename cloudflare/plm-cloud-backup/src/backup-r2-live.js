import { withBackupR2ReadTimeout } from './backup-r2-pilot.js';

const MAX_STORED_BYTES = 1_000_000_000;
// Even a billing period touching 32 UTC days stays well below the free limits.
const MAX_DAILY_WRITES = 1000;
const MAX_DAILY_READS = 3000;

export async function readBackupR2LiveChunk(env, userId, snapshotId, chunkIndex) {
  if (!env.BACKUP_R2_PILOT) return null;
  return withBackupR2ReadTimeout(async () => {
    const copy = await env.DB.prepare(`SELECT object_key, etag, chunk_count, bytes FROM backup_r2_live_chunks
      WHERE user_id = ? AND snapshot_id = ? AND chunk_index = ? AND invalidated = 0 AND etag <> ''
        AND EXISTS (SELECT 1 FROM backup_r2_live_state WHERE id = 1 AND enabled = 1)`)
      .bind(userId, snapshotId, chunkIndex).first();
    if (!copy) return null;
    const admitted = await env.DB.prepare(`INSERT INTO backup_r2_live_daily_usage(day, reads)
      SELECT date('now'), 1 WHERE EXISTS (SELECT 1 FROM backup_r2_live_state WHERE id = 1 AND enabled = 1)
      ON CONFLICT(day) DO UPDATE SET reads = reads + 1 WHERE reads < ? RETURNING reads`).bind(MAX_DAILY_READS).first();
    if (!admitted) return null;
    const object = await env.BACKUP_R2_PILOT.get(copy.object_key);
    if (!object || object.etag !== copy.etag || object.size !== copy.bytes) return null;
    const data = await object.text();
    return data.length === copy.bytes ? { data, chunkCount: copy.chunk_count } : null;
  });
}

export async function mirrorBackupR2Chunk(env, { userId, snapshotId, chunkIndex, chunkCount, data }) {
  if (!/^[A-Za-z0-9+/=]+$/.test(data)) return;
  // A terminated Worker can leave a reservation with an uncertain R2 outcome.
  // Wait past the Worker lifetime before sweeping an unfinished reservation.
  await deleteStaleBackupR2Copies(env, userId);

  const key = `live/${crypto.randomUUID()}`;
  const admitted = await env.DB.prepare(`INSERT OR IGNORE INTO backup_r2_live_chunks
    (object_key, user_id, snapshot_id, chunk_index, chunk_count, bytes)
    SELECT ?, ?, ?, ?, ?, ? FROM backup_r2_live_state WHERE id = 1 AND enabled = 1 AND stored_bytes <= ?
      AND COALESCE((SELECT writes FROM backup_r2_live_daily_usage WHERE day = date('now')), 0) < ?
      AND EXISTS (SELECT 1 FROM user_backup_chunks WHERE user_id = ? AND snapshot_id = ?
        AND chunk_index = ? AND chunk_count = ? AND chunk_data = ?)
    RETURNING object_key`).bind(key, userId, snapshotId, chunkIndex, chunkCount, data.length,
    MAX_STORED_BYTES - data.length, MAX_DAILY_WRITES, userId, snapshotId, chunkIndex, chunkCount, data).first();
  if (!admitted) return;

  // If put throws, keep the reservation until the sweep can safely reconcile it.
  const object = await env.BACKUP_R2_PILOT.put(key, data, { storageClass: 'Standard' });
  const ready = object?.etag && object.size === data.length && await env.DB.prepare(`UPDATE backup_r2_live_chunks SET etag = ?
    WHERE object_key = ? AND invalidated = 0 RETURNING object_key`).bind(object.etag, key).first();
  if (ready) return;
  await env.BACKUP_R2_PILOT.delete(key);
  await env.DB.prepare('DELETE FROM backup_r2_live_chunks WHERE object_key = ?').bind(key).run();
}

async function deleteStaleBackupR2Copies(env, userId) {
  const { results } = await env.DB.prepare(`SELECT object_key FROM backup_r2_live_chunks WHERE user_id = ?
    AND ((invalidated = 1 AND etag <> '') OR (etag = '' AND created_at < datetime('now', '-2 hours')))
    AND EXISTS (SELECT 1 FROM backup_r2_live_state WHERE id = 1 AND enabled = 1)
    LIMIT 32`).bind(userId).all();
  if (!results.length) return;
  const keys = results.map((row) => row.object_key);
  await env.BACKUP_R2_PILOT.delete(keys);
  const placeholders = keys.map(() => '?').join(', ');
  await env.DB.prepare(`DELETE FROM backup_r2_live_chunks WHERE object_key IN (${placeholders})`).bind(...keys).run();
}
