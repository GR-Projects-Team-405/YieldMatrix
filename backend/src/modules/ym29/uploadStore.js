// Staged previews are separate from published market observations.

import { randomUUID } from 'node:crypto';
import pool from '../../config/db.js';

const MAX_STAGED_UPLOADS = 25;
const STAGED_TTL_MS = 30 * 60 * 1000; // 30 minutes
export async function createStagedUpload({
  uploadedBy,
  uploadedByName,
  fileName,
  fileSizeBytes,
  sampleData,
  validation,
}) {
  const id = randomUUID();
  const now = new Date();
  const entry = {
    id,
    status: 'pending_review',
    uploadedBy,
    uploadedByName,
    uploadedAt: now.toISOString(),
    expiresAt: now.getTime() + STAGED_TTL_MS,
    fileName,
    fileSizeBytes,
    sampleData: Boolean(sampleData),
    checksum: validation.checksum,
    totalRows: validation.totalRows,
    validCount: validation.validCount,
    duplicateCount: validation.duplicateCount,
    errorCount: validation.errorCount,
    canApprove: validation.canApprove,
    dateRange: validation.dateRange,
    sources: validation.sources,
    crops: validation.crops,
    districts: validation.districts,
    issueBreakdown: validation.issueBreakdown,
    rows: validation.rows,
    flaggedRows: validation.flaggedRows,
    validatedRows: validation.validatedRows,
    decisionReason: null,
    decidedAt: null,
    decidedBy: null,
  };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(29002)');
    await client.query('DELETE FROM market_upload_previews WHERE expires_at <= now()');
    const { rows: [capacity] } = await client.query('SELECT count(*)::int AS count FROM market_upload_previews');
    if (capacity.count >= MAX_STAGED_UPLOADS) {
      throw Object.assign(new Error('Upload preview capacity reached. Try again after older previews expire.'), { code: 'UPLOAD_PREVIEW_CAPACITY' });
    }
    await client.query('INSERT INTO market_upload_previews (id, expires_at, payload) VALUES ($1, $2, $3::jsonb)', [id, new Date(entry.expiresAt), JSON.stringify(entry)]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  return entry;
}

export async function getStagedUpload(id) {
  const { rows } = await pool.query('SELECT payload FROM market_upload_previews WHERE id = $1 AND expires_at > now()', [id]);
  return rows[0]?.payload ?? null;
}

export async function listPendingUploads() {
  const { rows } = await pool.query(`SELECT payload - 'rows' - 'flaggedRows' - 'validatedRows' AS payload
    FROM market_upload_previews WHERE expires_at > now() AND payload->>'status' = 'pending_review'
    ORDER BY expires_at DESC LIMIT $1`, [MAX_STAGED_UPLOADS]);
  return rows.map(({ payload }) => serializeUploadSummary(payload));
}

export async function decideStagedUpload(client, id, adminId, status, reason = null) {
  const decision = { status, decidedBy: adminId, decidedAt: new Date().toISOString(), decisionReason: reason, canApprove: false, validatedRows: [] };
  const { rows } = await client.query(`UPDATE market_upload_previews SET payload = payload || $2::jsonb
    WHERE id = $1 AND expires_at > now() AND payload->>'status' = 'pending_review'
    RETURNING payload - 'rows' - 'flaggedRows' AS payload`, [id, JSON.stringify(decision)]);
  if (!rows[0]) throw Object.assign(new Error('Upload preview has expired or has already been reviewed.'), { code: 'UPLOAD_ALREADY_REVIEWED' });
  return rows[0].payload;
}

export function serializeUploadSummary(entry) {
  return {
    id: entry.id,
    status: entry.status,
    file_name: entry.fileName,
    file_size_bytes: entry.fileSizeBytes,
    checksum: entry.checksum,
    sample_data: entry.sampleData,
    uploaded_by: entry.uploadedBy,
    uploaded_by_name: entry.uploadedByName,
    uploaded_at: entry.uploadedAt,
    decided_at: entry.decidedAt,
    decision_reason: entry.decisionReason,
    total_rows: entry.totalRows,
    valid_rows: entry.validCount,
    duplicate_rows: entry.duplicateCount,
    error_rows: entry.errorCount,
    can_approve: entry.canApprove && entry.status === 'pending_review',
    date_range: entry.dateRange,
    sources: entry.sources,
    crops: entry.crops,
    districts: entry.districts,
    issue_breakdown: entry.issueBreakdown,
  };
}

export function serializeUploadDetail(entry) {
  return {
    ...serializeUploadSummary(entry),
    rows: entry.rows,
    flagged_rows: entry.flaggedRows,
  };
}
