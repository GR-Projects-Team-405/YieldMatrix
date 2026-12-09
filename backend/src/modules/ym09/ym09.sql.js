import {
  AUDIT_TARGET_TYPE_LISTING,
  COMMITTED_ALLOCATION_STATUSES,
  ENCUMBERED_ALLOCATION_STATUSES,
  FARM_ACTIVE_STATUS,
  HARVEST_BATCH_ELIGIBLE_STATUS,
  LISTING_STATUS,
} from './ym09.constants.js';

const formatSqlList = (values) => values.map((v) => `'${v}'`).join(', ');

const ENCUMBERED_STATUS_LIST_SQL = formatSqlList(ENCUMBERED_ALLOCATION_STATUSES);
const COMMITTED_STATUS_LIST_SQL = formatSqlList(COMMITTED_ALLOCATION_STATUSES);

/**
 * Builds the canonical SQL expression calculating active encumbered stock (DR-01):
 * - held & supplier_accepted lock agreed_kg
 * - committed & disputed lock uncollected (committed_kg - picked_up_kg)
 */
export function buildEncumberedKgCaseSql(alias = 'a') {
  return `SUM(
    CASE
      WHEN ${alias}.status IN ('held', 'supplier_accepted') THEN ${alias}.agreed_kg
      WHEN ${alias}.status IN ('committed', 'disputed') THEN GREATEST(0, ${alias}.committed_kg - ${alias}.picked_up_kg)
      ELSE 0
    END
  )`;
}

/**
 * Builds the canonical SQL subquery calculating active encumbered stock (DR-01):
 * Reserved kg = active holds (held, supplier_accepted) + uncollected commitments/disputes.
 * Cancelled, declined, expired, and already picked-up quantities contribute 0.
 */
function buildBatchReservedSubquery(batchIdExpr = 'l.batch_id') {
  return `COALESCE((
    SELECT ${buildEncumberedKgCaseSql('a')}
    FROM allocations a
    WHERE a.batch_id = ${batchIdExpr}
      AND a.status IN (${ENCUMBERED_STATUS_LIST_SQL})
  ), 0)`;
}

/**
 * Builds the canonical SQL subquery calculating uncollected committed stock (DR-01):
 * Always subtracts picked_up_kg so collected quantities are never counted twice.
 */
function buildBatchCommittedSubquery(batchIdExpr = 'l.batch_id') {
  return `COALESCE((
    SELECT SUM(GREATEST(0, a.committed_kg - a.picked_up_kg))
    FROM allocations a
    WHERE a.batch_id = ${batchIdExpr}
      AND a.status IN (${COMMITTED_STATUS_LIST_SQL})
  ), 0)`;
}

export const SQL_FIND_APPROVED_USER = `
  SELECT id, name, role, approval_status
  FROM users
  WHERE id = $1 AND role = $2 AND approval_status = $3
`;

export const SQL_FIND_LISTINGS_BY_FARMER = `
  SELECT l.id,
         l.batch_id AS "batchId",
         l.offered_kg AS "offeredKg",
         l.unit_price_cents AS "unitPriceCents",
         l.valid_from AS "validFrom",
         l.valid_until AS "validUntil",
         l.status,
         l.image_key AS "imageKey",
         l.created_at AS "createdAt",
         c.name AS "cropName",
         g.name AS "gradeName",
         f.name AS "farmName",
         f.id AS "farmId",
         f.district,
         ${buildBatchReservedSubquery()} AS "reservedKg",
         ${buildBatchCommittedSubquery()} AS "committedKg"
  FROM listings l
  JOIN harvest_batches hb ON l.batch_id = hb.id
  JOIN crops c ON hb.crop_id = c.id
  JOIN grades g ON hb.grade_id = g.id
  JOIN farms f ON hb.farm_id = f.id
  WHERE hb.farmer_id = $1
  ORDER BY l.created_at DESC
`;

export const SQL_FIND_ELIGIBLE_BATCHES = `
  SELECT hb.id,
         COALESCE(hb.display_id, 'HB-' || UPPER(SUBSTRING(hb.id::text, 1, 8))) AS "displayId",
         hb.farm_id AS "farmId",
         f.name AS "farmName",
         f.district AS "farmDistrict",
         hb.crop_id AS "cropId",
         c.name AS "cropName",
         hb.grade_id AS "gradeId",
         g.name AS "gradeName",
         COALESCE(hb.actual_harvest_date, hb.planned_harvest_date) AS "harvestDate",
         hb.status,
         hb.actual_kg AS "actualKg",
         hb.sellable_kg AS "sellableKg",
         ${buildBatchReservedSubquery('hb.id')} AS "reservedKg",
         ${buildBatchCommittedSubquery('hb.id')} AS "committedKg",
         GREATEST(0, hb.sellable_kg - (${buildBatchReservedSubquery('hb.id')})) AS "availableStockKg",
         EXISTS (
           SELECT 1
           FROM listings l
           WHERE l.batch_id = hb.id
             AND l.status = '${LISTING_STATUS.ACTIVE}'
         ) AS "hasActiveListing"
  FROM harvest_batches hb
  JOIN farms f ON hb.farm_id = f.id
  JOIN crops c ON hb.crop_id = c.id
  JOIN grades g ON hb.grade_id = g.id
  WHERE hb.farmer_id = $1
    AND f.status = '${FARM_ACTIVE_STATUS}'
    AND hb.status = '${HARVEST_BATCH_ELIGIBLE_STATUS}'
    AND hb.actual_kg > 0
    AND hb.sellable_kg > 0
    AND ($2::uuid IS NULL OR hb.farm_id = $2)
    AND GREATEST(0, hb.sellable_kg - (${buildBatchReservedSubquery('hb.id')})) > 0
    AND NOT EXISTS (
      SELECT 1
      FROM listings l
      WHERE l.batch_id = hb.id
        AND l.status = '${LISTING_STATUS.ACTIVE}'
    )
  ORDER BY hb.actual_harvest_date DESC NULLS LAST, hb.created_at DESC
`;

export const SQL_FIND_LISTING_BY_ID = `
  SELECT l.id,
         l.batch_id AS "batchId",
         l.offered_kg AS "offeredKg",
         l.unit_price_cents AS "unitPriceCents",
         l.valid_from AS "validFrom",
         l.valid_until AS "validUntil",
         l.status,
         l.image_key AS "imageKey",
         l.created_at AS "createdAt",
         c.name AS "cropName",
         g.name AS "gradeName",
         f.name AS "farmName",
         f.id AS "farmId",
         f.district,
         hb.farmer_id AS "farmerId",
         COALESCE('HB-' || UPPER(SUBSTRING(hb.id::text, 1, 8)), 'HB-UNKNOWN') AS "batchNumber",
         hb.actual_kg AS "actualKg",
         hb.sellable_kg AS "sellableKg",
         ${buildBatchReservedSubquery()} AS "reservedKg",
         ${buildBatchCommittedSubquery()} AS "committedKg"
  FROM listings l
  JOIN harvest_batches hb ON l.batch_id = hb.id
  JOIN crops c ON hb.crop_id = c.id
  JOIN grades g ON hb.grade_id = g.id
  JOIN farms f ON hb.farm_id = f.id
  WHERE l.id = $1 AND hb.farmer_id = $2
`;

export const SQL_FIND_LISTING_DETAILS_HEADER = `
  SELECT l.id,
         l.batch_id AS "batchId",
         l.offered_kg AS "offeredKg",
         l.unit_price_cents AS "unitPriceCents",
         l.valid_from AS "validFrom",
         l.valid_until AS "validUntil",
         l.status,
         l.image_key AS "imageKey",
         l.created_at AS "createdAt",
         c.name AS "cropName",
         g.name AS "gradeName",
         f.name AS "farmName",
         f.id AS "farmId",
         f.district,
         hb.farmer_id AS "farmerId",
         COALESCE('HB-' || UPPER(SUBSTRING(hb.id::text, 1, 8)), 'HB-UNKNOWN') AS "batchNumber",
         hb.actual_kg AS "actualKg",
         hb.sellable_kg AS "sellableKg",
         ${buildBatchReservedSubquery()} AS "reservedKg",
         ${buildBatchCommittedSubquery()} AS "committedKg"
  FROM listings l
  JOIN harvest_batches hb ON l.batch_id = hb.id
  JOIN crops c ON hb.crop_id = c.id
  JOIN grades g ON hb.grade_id = g.id
  JOIN farms f ON hb.farm_id = f.id
  WHERE l.id = $1 AND hb.farmer_id = $2
`;

export const SQL_FIND_LISTING_ALLOCATIONS = `
  SELECT a.id,
         a.order_id AS "orderId",
         a.agreed_kg AS "allocatedKg",
         a.agreed_unit_price_cents AS "agreedUnitPriceCents",
         a.agreed_value_cents AS "agreedValueCents",
         a.status,
         a.created_at AS "allocatedOn",
         u.name AS "buyerName"
  FROM allocations a
  JOIN orders o ON a.order_id = o.id
  JOIN users u ON o.buyer_id = u.id
  WHERE a.batch_id = $1
    AND a.farmer_id = $2
    AND a.created_at >= $3
    AND a.created_at <= $4
  ORDER BY a.created_at DESC
`;

export const SQL_FIND_LISTING_ORDERS = `
  SELECT DISTINCT o.id,
         o.created_at AS "orderDate",
         o.status,
         a.agreed_value_cents AS "allocationValueCents",
         a.agreed_kg AS "orderKg",
         u.name AS "buyerName"
  FROM orders o
  JOIN allocations a ON a.order_id = o.id
  JOIN users u ON o.buyer_id = u.id
  WHERE a.batch_id = $1
    AND a.farmer_id = $2
    AND a.created_at >= $3
    AND a.created_at <= $4
  ORDER BY o.created_at DESC
`;

export const SQL_FIND_LISTING_AUDIT_LOGS = `
  SELECT al.id,
         al.action,
         al.safe_changes AS "safeChanges",
         al.occurred_at AS "timestamp",
         al.reason,
         u.name AS "actorName"
  FROM audit_logs al
  LEFT JOIN users u ON al.actor_id = u.id
  WHERE al.target_type = '${AUDIT_TARGET_TYPE_LISTING}' AND al.target_id = $1
  ORDER BY al.occurred_at DESC
`;

export const SQL_LOCK_LISTING_FOR_UPDATE = `
  SELECT l.id,
         l.batch_id,
         l.offered_kg,
         l.unit_price_cents,
         l.valid_from,
         l.valid_until,
         l.status,
         l.image_key,
         hb.farmer_id,
         hb.farm_id
  FROM listings l
  JOIN harvest_batches hb ON l.batch_id = hb.id
  WHERE l.id = $1
  FOR UPDATE OF l
`;

export const SQL_FIND_LISTING_OWNER_STATUS = `
  SELECT l.id,
         l.status,
         l.image_key,
         hb.farmer_id
  FROM listings l
  JOIN harvest_batches hb ON l.batch_id = hb.id
  WHERE l.id = $1
`;

export const SQL_FIND_BATCH_ENCUMBRANCE = `
  SELECT
    COALESCE(${buildEncumberedKgCaseSql('a')}, 0) AS blocking_kg,
    COALESCE(SUM(GREATEST(0, a.committed_kg - a.picked_up_kg)) FILTER (WHERE a.status IN (${COMMITTED_STATUS_LIST_SQL})), 0) AS committed_kg,
    COUNT(*) FILTER (WHERE a.status = 'disputed') AS disputed_count
  FROM allocations a
  WHERE a.batch_id = $1
    AND a.status IN (${ENCUMBERED_STATUS_LIST_SQL})
`;

export const SQL_FIND_BATCH_ENCUMBRANCE_FOR_REASSIGN = SQL_FIND_BATCH_ENCUMBRANCE;

export const SQL_FIND_FARM_BY_ID = `
  SELECT id, farmer_id, name, district, status
  FROM farms
  WHERE id = $1
`;

export const SQL_LOCK_HARVEST_BATCH_FOR_UPDATE = `
  SELECT id, farmer_id, farm_id, status, actual_kg, sellable_kg
  FROM harvest_batches
  WHERE id = $1
  FOR UPDATE
`;

export const SQL_FIND_ACTIVE_LISTING_ON_BATCH = `
  SELECT id
  FROM listings
  WHERE batch_id = $1
    AND status = '${LISTING_STATUS.ACTIVE}'
`;

export const SQL_FIND_OTHER_ACTIVE_LISTING_ON_BATCH = `
  SELECT id
  FROM listings
  WHERE batch_id = $1
    AND status = '${LISTING_STATUS.ACTIVE}'
    AND id <> $2
`;

export const SQL_UPDATE_LISTING_IN_PLACE = `
  UPDATE listings
  SET batch_id = $1,
      offered_kg = $2,
      unit_price_cents = $3,
      valid_from = $4,
      valid_until = $5,
      status = $6
  WHERE id = $7
  RETURNING id,
            batch_id AS "batchId",
            offered_kg AS "offeredKg",
            unit_price_cents AS "unitPriceCents",
            valid_from AS "validFrom",
            valid_until AS "validUntil",
            status,
            image_key AS "imageKey",
            created_at AS "createdAt"
`;

export const SQL_INSERT_LISTING = `
  INSERT INTO listings (
    batch_id,
    unit_price_cents,
    offered_kg,
    valid_from,
    valid_until,
    status
  )
  VALUES ($1, $2, $3, $4, $5, $6)
  RETURNING id
`;

export const SQL_UPDATE_LISTING_STATUS = `
  UPDATE listings
  SET status = $1
  WHERE id = $2
  RETURNING id,
            batch_id AS "batchId",
            offered_kg AS "offeredKg",
            unit_price_cents AS "unitPriceCents",
            valid_from AS "validFrom",
            valid_until AS "validUntil",
            status,
            image_key AS "imageKey",
            created_at AS "createdAt"
`;

export const SQL_UPDATE_LISTING_IMAGE_KEY = `
  UPDATE listings
  SET image_key = $1
  WHERE id = $2
  RETURNING id,
            image_key AS "imageKey"
`;

export const SQL_INSERT_AUDIT_LOG = `
  INSERT INTO audit_logs (
    actor_id,
    action,
    target_type,
    target_id,
    request_id,
    reason,
    safe_changes,
    occurred_at
  )
  VALUES ($1, $2, '${AUDIT_TARGET_TYPE_LISTING}', $3, $4, $5, $6, now())
`;
