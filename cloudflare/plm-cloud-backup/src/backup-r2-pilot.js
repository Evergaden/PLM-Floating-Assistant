const MAX_OBJECTS = 2;
const MAX_SNAPSHOT_BYTES = 1_500_000;
const MAX_STORED_BYTES = 16_000_000;
const MAX_CLASS_A = 8;
const MAX_CLASS_B = 1024;
const READ_TIMEOUT_MS = 1500;

async function reserve(env, bytes, writes, reads) {
  // These counters never reset during the pilot. Charge before each attempt,
  // even if it fails or times out, and include unpublished objects in storage.
  return env.DB.prepare(`UPDATE backup_r2_pilot_budget SET
    stored_bytes = stored_bytes + ?, class_a = class_a + ?, class_b = class_b + ?
    WHERE id = 1 AND enabled_until > CURRENT_TIMESTAMP
      AND stored_bytes <= ? AND class_a <= ? AND class_b <= ?
    RETURNING id`).bind(bytes, writes, reads,
    MAX_STORED_BYTES - bytes, MAX_CLASS_A - writes, MAX_CLASS_B - reads).first();
}

async function readObject(env, object, range) {
  if (!await reserve(env, 0, 0, 1)) return null;
  const result = await env.BACKUP_R2_PILOT.get(object.object_key, range ? { range } : undefined);
  if (!result || result.etag !== object.etag) return null;
  return result.text();
}

export async function readBackupR2Pilot(env, userId, snapshotId, chunkIndex) {
  if (!env.BACKUP_R2_PILOT) return null;
  return withBackupR2ReadTimeout(() => readPublishedBackup(env, userId, snapshotId, chunkIndex));
}

export async function withBackupR2ReadTimeout(read) {
  let timeout;
  try {
    return await Promise.race([
      read(),
      new Promise((resolve) => { timeout = setTimeout(() => resolve(null), READ_TIMEOUT_MS); }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function readPublishedBackup(env, userId, snapshotId, chunkIndex) {
  const object = await env.DB.prepare(`SELECT object_key, etag, parts_json
    FROM backup_r2_pilot_objects WHERE user_id = ? AND snapshot_id = ? AND etag <> ''`)
    .bind(userId, snapshotId).first();
  if (!object) return null;
  const parts = JSON.parse(object.parts_json);
  const length = chunkIndex === undefined ? parts.reduce((sum, part) => sum + part, 0) : parts[chunkIndex];
  if (!Number.isSafeInteger(length) || length < 1 || length > MAX_SNAPSHOT_BYTES) return null;
  const range = chunkIndex === undefined ? undefined : {
    offset: parts.slice(0, chunkIndex).reduce((sum, part) => sum + part, 0), length,
  };
  const data = await readObject(env, object, range);
  return data?.length === length ? { data, chunkCount: parts.length } : null;
}

const CANDIDATE = `WITH manifests AS (
  SELECT user_id, payload, json_extract(payload, '$.snapshotId') AS snapshot_id,
    json_extract(payload, '$.chunkCount') AS chunk_count
  FROM user_backups WHERE json_valid(payload)
    AND json_extract(payload, '$.format') = 'plm-backup-v2'
    AND json_extract(payload, '$.encryption') = 'aes-256-gcm'
    AND json_extract(payload, '$.chunked') = 1
)
SELECT m.user_id, m.snapshot_id, m.payload, m.chunk_count
FROM manifests m JOIN user_backup_chunks c ON c.user_id = m.user_id AND c.snapshot_id = m.snapshot_id
WHERE NOT EXISTS (SELECT 1 FROM backup_r2_pilot_objects p WHERE p.user_id = m.user_id AND p.snapshot_id = m.snapshot_id)
  AND NOT EXISTS (SELECT 1 FROM user_backup_deletion_locks d WHERE d.user_id = m.user_id)
  AND (SELECT COUNT(*) FROM backup_r2_pilot_objects) < ?
  AND EXISTS (SELECT 1 FROM backup_r2_pilot_budget WHERE id = 1 AND enabled_until > CURRENT_TIMESTAMP AND class_a < ? AND class_b < ?)
GROUP BY m.user_id, m.snapshot_id
HAVING m.chunk_count BETWEEN 1 AND 64 AND COUNT(*) = m.chunk_count
  AND MIN(c.chunk_index) = 0 AND MAX(c.chunk_index) = m.chunk_count - 1
  AND SUM(octet_length(c.chunk_data)) BETWEEN 1 AND ?
ORDER BY SUM(octet_length(c.chunk_data)), m.user_id LIMIT 1`;

export async function migrateBackupR2Pilot(env) {
  const candidate = await env.DB.prepare(CANDIDATE).bind(MAX_OBJECTS, MAX_CLASS_A, MAX_CLASS_B, MAX_SNAPSHOT_BYTES).first();
  if (!candidate) return { status: 'idle' };
  const { user_id: userId, snapshot_id: snapshotId, chunk_count: chunkCount, payload } = candidate;
  const objectKey = `snapshots/${crypto.randomUUID()}`;
  const claim = await env.DB.prepare(`INSERT OR IGNORE INTO backup_r2_pilot_objects (user_id, snapshot_id, object_key)
    SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM backup_r2_pilot_objects) < ?
      AND NOT EXISTS (SELECT 1 FROM user_backup_deletion_locks WHERE user_id = ?) RETURNING object_key`)
    .bind(userId, snapshotId, objectKey, MAX_OBJECTS, userId).first();
  if (!claim) return { status: 'busy' };

  let putAttempted = false;
  let published = false;
  try {
    const { results: rows } = await env.DB.prepare(`SELECT chunk_index, chunk_count, chunk_data FROM user_backup_chunks
      WHERE user_id = ? AND snapshot_id = ? ORDER BY chunk_index`)
      .bind(userId, snapshotId).all();
    if (rows.length !== chunkCount || rows.some((row, index) =>
      row.chunk_index !== index || row.chunk_count !== chunkCount || !/^[A-Za-z0-9+/=]+$/.test(row.chunk_data))) {
      return { status: 'skipped' };
    }
    const parts = rows.map((row) => row.chunk_data.length);
    const size = parts.reduce((total, part) => total + part, 0);
    if (size > MAX_SNAPSHOT_BYTES || !await reserve(env, size, 1, 0)) return { status: 'limited' };

    const data = rows.map((row) => row.chunk_data).join('');
    putAttempted = true;
    const stored = await env.BACKUP_R2_PILOT.put(objectKey, data, { storageClass: 'Standard' });
    if (!stored?.etag || await readObject(env, { object_key: objectKey, etag: stored.etag }) !== data) {
      return { status: 'unverified' };
    }
    const publishedRow = await env.DB.prepare(`UPDATE backup_r2_pilot_objects SET etag = ?, parts_json = ?
      WHERE user_id = ? AND snapshot_id = ? AND object_key = ?
        AND EXISTS (SELECT 1 FROM user_backups WHERE user_id = ? AND payload = ?)
        AND NOT EXISTS (SELECT 1 FROM user_backup_deletion_locks WHERE user_id = ?)
      RETURNING object_key`).bind(stored.etag, JSON.stringify(parts), userId, snapshotId, objectKey, userId, payload, userId).first();
    if (!publishedRow) return { status: 'changed' };
    published = true;
    return { status: 'migrated', bytes: size, chunkCount };
  } finally {
    if (putAttempted && !published) {
      try { await env.BACKUP_R2_PILOT.delete(objectKey); } catch (_) { /* Best-effort cleanup for an unpublished copy. */ }
    }
    await env.DB.prepare(`DELETE FROM backup_r2_pilot_objects
      WHERE user_id = ? AND snapshot_id = ? AND object_key = ? AND etag = ''`)
      .bind(userId, snapshotId, objectKey).run();
  }
}
