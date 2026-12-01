# YM09 – Produce Listings Dependency & Media Integration Notes

## 1. Purpose

This document describes how **YM09 – Produce Listings** (`frontend/src/features/ym09/` and `backend/src/modules/ym09/`) works today, how **Cloudinary** produce image storage is integrated with `listings.image_key`, and how YM09 integrates with **YM07** and **YM08**/**YM09** read endpoints.

---

## 2. Current YM09 Functionality Scope

### Integrated Against Live Neon PostgreSQL & Cloudinary
- **My Produce (`/farmer/produce`):** Live `GET /api/ym09/produce` listings, DR-01 stock math (`availableKg = Math.max(0, offeredKg - reservedKg)`), search, category/status/farm filtering, grid/table views, pagination, and listing status transitions (`PATCH /api/ym09/produce/:id/status`).
- **Produce Listing Details (`/farmer/produce/:id`):** Live `GET /api/ym09/produce/:id/details`, overview metrics, allocations table, orders table, price history chart/log, chronological activity log, Edit navigation, Pause/Reactivate, and Archive with confirmations.
- **Edit Produce (`/farmer/produce/:id/edit`):** Live `GET /api/ym09/produce/:id` and `PUT /api/ym09/produce/:id` in-place updates (quantity, price, availability dates, status) with read-only source lock on farm, batch, crop, and grade.
- **Add Produce Listing (`/farmer/produce/new`):** Live active farm loading from YM07 (`GET /api/ym07/farms`), live eligible batch loading from YM09 (`GET /api/ym09/eligible-batches`), and `POST /api/ym09/produce` creation with batch `FOR UPDATE` serialization and audit logging.
- **Live Produce Image Upload, Replacement & Deletion:** Implemented end-to-end with **Cloudinary** and persisted in `listings.image_key`.

---

## 3. Cloudinary Produce Image Storage

### 3.1 Architecture Implemented
- **Backend adapter:** `backend/src/modules/ym09/ym09.cloudinary.js` (`cloudinary` v2 SDK).
- **Database storage:** `public.listings.image_key TEXT NULL` stores the validated Cloudinary `public_id` (`yieldmatrix/produce/<listingId>/<uuid>`).
- **Backend endpoints:**
  - `POST /api/ym09/produce/:id/image/signature` — validates MIME (`image/jpeg`, `image/png`, `image/webp`), max size (5 MB), farmer approval, ownership, and non-`closed` listing status, then signs `folder` (`yieldmatrix/produce/<listingId>`), `public_id` (`<uuid>`), and `timestamp`.
  - `POST /api/ym09/produce/:id/image/confirm` — verifies uploaded asset existence, `resource_type: 'image'`, allowed format, and `<= 5 MB` via Cloudinary Admin API (`cloudinary.api.resource`), updates `listings.image_key` atomically with `update_listing_image` audit log, and deletes any replaced Cloudinary asset after commit.
  - `DELETE /api/ym09/produce/:id/image` — clears `listings.image_key`, writes `delete_listing_image` audit log, and deletes the Cloudinary asset inside the transaction so failures roll back safely.
- **Public URL derivation:** `ym09.mapper.js` derives `imageUrl` from `listings.image_key` and never exposes raw `image_key` or `CLOUDINARY_API_SECRET`.
- **Frontend upload workflow:** `frontend/src/features/ym09/services/produceApi.ts` (`uploadProduceImageWorkflow`) requests the backend signature, `POST`s `FormData` (`file`, `api_key`, `timestamp`, `signature`, `folder`, `public_id`) directly to Cloudinary using a separate Axios call (no JWT `Authorization` header), then calls `/confirm`.

### 3.2 Required Backend Environment Variables
Set in `backend/.env` (backend-only; never expose secrets via `VITE_*`):
- `CLOUDINARY_CLOUD_NAME=`
- `CLOUDINARY_API_KEY=`
- `CLOUDINARY_API_SECRET=`
- `YM09_IMAGE_MAX_BYTES=5242880`

---

## 4. External Module Integration Status & Contracts

| Module | Owner | Current Backend Route Status | Integration Role for YM09 | YM09 Frontend Integration Point |
| --- | --- | --- | --- | --- |
| **YM07 – Farms & Land Management** | Hathiff Haleem | **Integrated (Live)** (`GET /api/ym07/farms` returning `{ farms, summary, pagination }`) | Supplies authenticated farmer's active farms for Add Produce (`Select Farm`) | `frontend/src/features/ym09/services/produceDependenciesApi.ts` (`fetchFarmerFarms`, `YM07_FARMS_ENDPOINT`) |
| **YM08 / YM09 Eligible Batches** | Imalka Randev (YM09 read endpoint) / Imalka Deshan (YM08) | **Integrated via YM09 Read Endpoint** (`GET /api/ym09/eligible-batches`) | Supplies eligible harvested batches from active farms (`status = 'harvested'`, `sellable_kg > 0`, DR-01 available stock `> 0`, no active listing), optionally filtered by `farmId` | `frontend/src/features/ym09/services/produceDependenciesApi.ts` (`fetchEligibleHarvestBatches`, `YM09_ELIGIBLE_BATCHES_ENDPOINT`) |
| **YM04 – Reference Data (Crops & Grades)** | Reference Data owner | **Not required separately at runtime** (`GET /api/ym04/status` only) | Crop (`cropId`, `cropName`, `category`) and Grade (`gradeId`, `gradeName`) are joined in eligible batch and listing payloads | Normalized inside `produceDependenciesApi.ts` and YM09 listing responses |

### 4.1 Live YM07 Integration (`GET /api/ym07/farms`)
- `fetchFarmerFarms()` requests `/ym07/farms` with `{ status: 'active', page: 1, limit: 100 }` (and fetches additional pages when `pagination.totalPages > 1`), excludes any non-`active` farm, and handles empty or failed states cleanly.

### 4.2 Live Eligible Harvest Batches Integration (`GET /api/ym09/eligible-batches`)
- `GET /api/ym09/eligible-batches` (optional validated UUID query parameter `farmId`) runs strictly scoped to the authenticated approved farmer inside `backend/src/modules/ym09/`.
- Returns `id`, `displayId`, `batchNumber`, `farmId`, `farmName`, `farmDistrict`, `cropId`, `cropName`, `gradeId`, `gradeName`, `harvestDate`, `status`, `actualKg`, `sellableKg`, `reservedKg`, `committedKg`, `availableStockKg`, and `hasActiveListing` computed using the canonical DR-01 stock rules.
- `POST /api/ym09/produce` continues enforcing server-side batch/farm ownership, active farm status, harvested batch status, available uncommitted stock, and duplicate-active-listing prevention inside a `FOR UPDATE` transaction.

### 4.3 Runtime Failure Handling & Edit Mode Independence
- Sample batch preview data (`SAMPLE_HARVEST_BATCHES`, `ENABLE_DEV_SAMPLE_DATA`) and `IS_YM08_BATCHES_API_AVAILABLE` have been removed now that live YM07 and `/api/ym09/eligible-batches` integrations are active.
- Empty and API error states render explicit status/error banners cleanly without fabricating batch or farm records.
- Edit Produce (`/farmer/produce/:id/edit`), My Produce, and Listing Details do **not** require YM07 or `/api/ym09/eligible-batches` at runtime.
