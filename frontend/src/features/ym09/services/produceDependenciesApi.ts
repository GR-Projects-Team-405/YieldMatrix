import api from '../../../services/api';
import {
  extractApiErrorMessage,
  inferProduceCategory,
  isRequestAbortedError,
} from './produceApi';
import type {
  DependencyIntegrationState,
  FarmerFarmOption,
  HarvestBatchOption,
} from '../types/produce';

/**
 * Dependency Integration Configuration for YM09 – Produce Listings
 *
 * - YM07 (Farms, owner: Hathiff Haleem): Live API `GET /api/ym07/farms` supplies active farms.
 * - YM09 Eligible Batches: Live read-only endpoint `GET /api/ym09/eligible-batches` supplies
 *   eligible harvested batches scoped to the authenticated farmer (optionally filtered by farmId)
 *   using canonical DR-01 stock rules.
 */
export const YM07_FARMS_ENDPOINT = '/ym07/farms';
export const YM07_FARMS_PAGE_LIMIT = 100;
export const YM09_ELIGIBLE_BATCHES_ENDPOINT = '/ym09/eligible-batches';

const VALID_BATCH_STATUSES: ReadonlySet<HarvestBatchOption['status']> = new Set([
  'planned',
  'ready',
  'harvested',
  'depleted',
  'cancelled',
]);

export interface DependencyFetchOptions {
  signal?: AbortSignal;
  farmId?: string;
}

export function isEligibleCreateBatch(batch: HarvestBatchOption): boolean {
  return (
    batch.status === 'harvested' &&
    batch.actualKg > 0 &&
    batch.sellableKg > 0 &&
    batch.availableStockKg > 0 &&
    !batch.hasActiveListing
  );
}

function extractResponseRows(
  payload: unknown,
  arrayKey: 'farms' | 'data'
): Record<string, unknown>[] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error(`Invalid API response payload: expected an object containing '${arrayKey}'.`);
  }
  const rows = (payload as Record<string, unknown>)[arrayKey];
  if (!Array.isArray(rows)) {
    throw new Error(`Invalid API response payload: '${arrayKey}' must be an array.`);
  }
  return rows as Record<string, unknown>[];
}

function requireNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Invalid eligible batch API data: missing or empty '${fieldName}'.`);
  }
  return value.trim();
}

function requireNonNegativeNumber(value: unknown, fieldName: string): number {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    throw new Error(`Invalid eligible batch API data: missing '${fieldName}'.`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`Invalid eligible batch API data: '${fieldName}' must be a non-negative number.`);
  }
  return parsed;
}

function requireBoolean(value: unknown, fieldName: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`Invalid eligible batch API data: '${fieldName}' must be a boolean.`);
  }
  return value;
}

function requireBatchStatus(value: unknown): HarvestBatchOption['status'] {
  if (typeof value !== 'string') {
    throw new Error("Invalid eligible batch API data: missing 'status'.");
  }
  const normalized = value.trim() as HarvestBatchOption['status'];
  if (!VALID_BATCH_STATUSES.has(normalized)) {
    throw new Error(`Invalid eligible batch API data: unsupported status '${value}'.`);
  }
  return normalized;
}

function normalizeFarmOption(raw: Record<string, unknown>): FarmerFarmOption {
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? ''),
    district: typeof raw.district === 'string' ? raw.district : undefined,
    status: typeof raw.status === 'string' ? raw.status : undefined,
  };
}

export function normalizeHarvestBatchOption(raw: Record<string, unknown>): HarvestBatchOption {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid eligible batch API data: expected batch object.');
  }

  const batchId = requireNonEmptyString(raw.id, 'id');
  const displayId = requireNonEmptyString(raw.displayId, 'displayId');
  const farmId = requireNonEmptyString(raw.farmId, 'farmId');
  const farmName = requireNonEmptyString(raw.farmName, 'farmName');
  const cropId = requireNonEmptyString(raw.cropId, 'cropId');
  const cropName = requireNonEmptyString(raw.cropName, 'cropName');
  const gradeId = requireNonEmptyString(raw.gradeId, 'gradeId');
  const gradeName = requireNonEmptyString(raw.gradeName, 'gradeName');
  const status = requireBatchStatus(raw.status);

  const actualKg = requireNonNegativeNumber(raw.actualKg, 'actualKg');
  const sellableKg = requireNonNegativeNumber(raw.sellableKg, 'sellableKg');
  const reservedKg = requireNonNegativeNumber(raw.reservedKg, 'reservedKg');
  const committedKg = requireNonNegativeNumber(raw.committedKg, 'committedKg');
  const availableStockKg = requireNonNegativeNumber(raw.availableStockKg, 'availableStockKg');
  const hasActiveListing = requireBoolean(raw.hasActiveListing, 'hasActiveListing');

  return {
    id: batchId,
    displayId,
    batchNumber: displayId,
    farmId,
    farmName,
    farmDistrict:
      typeof raw.farmDistrict === 'string' && raw.farmDistrict.trim()
        ? raw.farmDistrict.trim()
        : undefined,
    cropId,
    cropName,
    category: inferProduceCategory(cropName),
    gradeId,
    gradeName,
    harvestDate:
      typeof raw.harvestDate === 'string' && raw.harvestDate.trim()
        ? raw.harvestDate.trim()
        : undefined,
    status,
    actualKg,
    sellableKg,
    activeReservedKg: reservedKg,
    committedKg,
    availableStockKg,
    hasActiveListing,
  };
}

function extractYm07TotalPages(payload: unknown): number {
  if (!payload || typeof payload !== 'object') return 1;
  const pagination = (payload as { pagination?: { totalPages?: unknown } }).pagination;
  const totalPages = Number(pagination?.totalPages);
  return Number.isInteger(totalPages) && totalPages > 1 ? totalPages : 1;
}

/**
 * Fetches active farms for the authenticated farmer directly from YM07 (`GET /api/ym07/farms`).
 * Requests max page limit (`100`) and paginates remaining pages when totalPages > 1.
 */
export async function fetchFarmerFarms(
  options: DependencyFetchOptions = {}
): Promise<DependencyIntegrationState<FarmerFarmOption>> {
  try {
    const firstResponse = await api.get<unknown>(YM07_FARMS_ENDPOINT, {
      params: { status: 'active', page: 1, limit: YM07_FARMS_PAGE_LIMIT },
      signal: options.signal,
    });

    const firstPayload = firstResponse?.data;
    const totalPages = extractYm07TotalPages(firstPayload);
    const collectedRows: Record<string, unknown>[] = [...extractResponseRows(firstPayload, 'farms')];

    if (totalPages > 1) {
      const remainingPages = Array.from({ length: totalPages - 1 }, (_, idx) => idx + 2);
      const extraResponses = await Promise.all(
        remainingPages.map((page) =>
          api.get<unknown>(YM07_FARMS_ENDPOINT, {
            params: { status: 'active', page, limit: YM07_FARMS_PAGE_LIMIT },
            signal: options.signal,
          })
        )
      );
      for (const extra of extraResponses) {
        collectedRows.push(...extractResponseRows(extra?.data, 'farms'));
      }
    }

    const seenIds = new Set<string>();
    const farms: FarmerFarmOption[] = [];
    for (const raw of collectedRows) {
      const farm = normalizeFarmOption(raw);
      if (!farm.id || seenIds.has(farm.id)) continue;
      if (farm.status && farm.status !== 'active') continue;
      seenIds.add(farm.id);
      farms.push(farm);
    }

    return {
      status: 'ready',
      items: farms,
      message:
        farms.length === 0
          ? 'No active farms found for your account. Add or reactivate a farm in Farm Management before listing produce.'
          : undefined,
    };
  } catch (err: unknown) {
    if (isRequestAbortedError(err)) {
      throw err;
    }
    throw new Error(extractApiErrorMessage(err, 'Failed to load certified farms from YM07.'));
  }
}

/**
 * Fetches eligible harvested batches for the authenticated farmer from
 * `GET /api/ym09/eligible-batches`, optionally scoped to a selected `farmId`.
 */
export async function fetchEligibleHarvestBatches(
  options: DependencyFetchOptions = {}
): Promise<DependencyIntegrationState<HarvestBatchOption>> {
  try {
    const response = await api.get<unknown>(YM09_ELIGIBLE_BATCHES_ENDPOINT, {
      params: options.farmId ? { farmId: options.farmId } : undefined,
      signal: options.signal,
    });

    const seenIds = new Set<string>();
    const batches: HarvestBatchOption[] = [];

    for (const raw of extractResponseRows(response?.data, 'data')) {
      const batch = normalizeHarvestBatchOption(raw);
      if (seenIds.has(batch.id)) continue;
      if (!isEligibleCreateBatch(batch)) continue;
      if (options.farmId && batch.farmId !== options.farmId) continue;
      seenIds.add(batch.id);
      batches.push(batch);
    }

    return {
      status: 'ready',
      items: batches,
      message:
        batches.length === 0
          ? options.farmId
            ? 'No eligible harvested batches with available stock were found for the selected farm.'
            : 'No eligible harvested batches with available stock are currently ready to list.'
          : undefined,
    };
  } catch (err: unknown) {
    if (isRequestAbortedError(err)) {
      throw err;
    }
    throw new Error(extractApiErrorMessage(err, 'Failed to load eligible harvest batches.'));
  }
}
