import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtempSync, rmdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from '../../../node_modules/esbuild/lib/main.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const bundleDirectory = mkdtempSync(path.join(tmpdir(), 'ym09-frontend-'));
const bundleOutFile = path.join(bundleDirectory, 'bundle.mjs');
process.on('exit', () => {
  rmSync(bundleOutFile, { force: true });
  rmdirSync(bundleDirectory);
});

const entrySource = `
  export * as React from 'react';
  export { renderToStaticMarkup } from 'react-dom/server';
  export { MemoryRouter } from 'react-router-dom';
  export * as constants from ${JSON.stringify(path.join(__dirname, 'constants/produceConstants.ts'))};
  export * as formatters from ${JSON.stringify(path.join(__dirname, 'utils/produceFormatters.ts'))};
  export * as defaults from ${JSON.stringify(path.join(__dirname, 'utils/produceFormDefaults.ts'))};
  export * as validation from ${JSON.stringify(path.join(__dirname, 'utils/produceFormValidation.ts'))};
  export * as chartUtils from ${JSON.stringify(path.join(__dirname, 'utils/priceChartUtils.ts'))};
  export * as depsApi from ${JSON.stringify(path.join(__dirname, 'services/produceDependenciesApi.ts'))};
  export * as produceApi from ${JSON.stringify(path.join(__dirname, 'services/produceApi.ts'))};
  export { OverviewTab } from ${JSON.stringify(path.join(__dirname, 'components/details/OverviewTab.tsx'))};
  export { ProduceSummaryCard } from ${JSON.stringify(path.join(__dirname, 'components/details/ProduceSummaryCard.tsx'))};
  export { ProduceInformationForm } from ${JSON.stringify(path.join(__dirname, 'components/add-produce/ProduceInformationForm.tsx'))};
  export { ProduceImageSelector } from ${JSON.stringify(path.join(__dirname, 'components/add-produce/ProduceImageSelector.tsx'))};
  export { ProduceCard } from ${JSON.stringify(path.join(__dirname, 'components/ProduceCard.tsx'))};
  export { default as axios } from 'axios';
  export { default as apiClient } from ${JSON.stringify(path.resolve(__dirname, '../../services/api.ts'))};
`;

esbuild.buildSync({
  stdin: {
    contents: entrySource,
    resolveDir: __dirname,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'node22',
  outfile: bundleOutFile,
  define: {
    'import.meta.env': '{}',
  },
});

if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
    clear: () => {},
  };
}

const ym09 = await import(`${pathToFileURL(bundleOutFile).href}?t=${Date.now()}`);

function renderDetailsElement(component, props) {
  return ym09.renderToStaticMarkup(
    ym09.React.createElement(
      ym09.MemoryRouter,
      null,
      ym09.React.createElement(component, props)
    )
  );
}

test('YM09 defaults to live API mode and removes sample data constants and YM08 flag', () => {
  assert.equal(ym09.constants.IMAGE_UNAVAILABLE_MESSAGE, 'Image cannot be shown');
  assert.equal('ENABLE_DEV_SAMPLE_DATA' in ym09.constants, false);
  assert.equal('SAMPLE_HARVEST_BATCHES' in ym09.constants, false);
  assert.equal('PRODUCE_PLACEHOLDERS' in ym09.constants, false);
  assert.equal('getPlaceholderImageForCategory' in ym09.constants, false);
  assert.equal('DEV_SAMPLE_PRODUCE' in ym09.constants, false);
  assert.equal('DEV_SAMPLE_SUMMARY' in ym09.constants, false);

  assert.deepEqual(
    ym09.constants.getAvailableListingStatusActions('active', 'Tomato').map((a) => ({
      target: a.targetStatus,
      label: a.label,
    })),
    [
      { target: 'paused', label: 'Pause listing' },
      { target: 'closed', label: 'Archive listing' },
    ]
  );
  assert.deepEqual(
    ym09.constants.getAvailableListingStatusActions('paused', 'Tomato').map((a) => ({
      target: a.targetStatus,
      label: a.label,
    })),
    [
      { target: 'active', label: 'Resume listing' },
      { target: 'closed', label: 'Archive listing' },
    ]
  );
  assert.deepEqual(
    ym09.constants.getAvailableListingStatusActions('draft', 'Tomato').map((a) => ({
      target: a.targetStatus,
      label: a.label,
    })),
    [
      { target: 'active', label: 'Activate listing' },
      { target: 'closed', label: 'Archive listing' },
    ]
  );
  assert.deepEqual(
    ym09.constants.getAvailableListingStatusActions('expired', 'Tomato').map((a) => ({
      target: a.targetStatus,
      label: a.label,
    })),
    [{ target: 'closed', label: 'Archive listing' }]
  );
  assert.deepEqual(
    ym09.constants.getAvailableListingStatusActions('closed', 'Tomato'),
    []
  );
});

test('YM09 Details components render all action buttons, remove Description section, and show Image cannot be shown', () => {
  const detailListing = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    batchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    batchNumber: 'HB-2026-001',
    cropName: 'Tomato',
    category: 'Vegetables',
    gradeName: 'Grade A',
    farmId: 'f1111111-1111-1111-1111-111111111111',
    farmName: 'GreenField Farm',
    district: 'Nuwara Eliya',
    unitPriceCents: 32000,
    offeredKg: 120,
    availableKg: 80,
    reservedKg: 40,
    committedKg: 20,
    status: 'active',
    validFrom: '2026-11-15T00:00:00Z',
    validUntil: '2026-11-30T23:59:59Z',
    createdAt: '2026-11-15T08:30:00Z',
    updatedAt: '2026-11-16T10:00:00Z',
    allocations: [],
    orders: [],
    priceHistory: [],
    priceTrend: [],
    activityLog: [],
  };

  // OverviewTab renders Listing Information cleanly with zero Description section
  const overviewHtml = renderDetailsElement(ym09.OverviewTab, { listing: detailListing });
  assert.match(overviewHtml, /Listing Information/);
  assert.match(overviewHtml, /Tomato/);
  assert.match(overviewHtml, /HB-2026-001/);
  assert.equal(/No description provided for this listing/i.test(overviewHtml), false);
  assert.equal(/listing-desc-title/.test(overviewHtml), false);
  assert.equal(/ym09-description-/.test(overviewHtml), false);

  // ProduceSummaryCard (active) renders all 3 visible action buttons + image fallback
  const activeSummaryHtml = renderDetailsElement(ym09.ProduceSummaryCard, {
    listing: detailListing,
  });
  assert.match(activeSummaryHtml, /Edit Listing/);
  assert.match(activeSummaryHtml, /Pause listing/);
  assert.match(activeSummaryHtml, /Archive listing/);
  assert.match(activeSummaryHtml, /Image cannot be shown/);

  // ProduceSummaryCard (paused) switches Pause -> Resume while keeping Edit & Archive visible
  const pausedSummaryHtml = renderDetailsElement(ym09.ProduceSummaryCard, {
    listing: { ...detailListing, status: 'paused' },
  });
  assert.match(pausedSummaryHtml, /Edit Listing/);
  assert.match(pausedSummaryHtml, /Resume listing/);
  assert.match(pausedSummaryHtml, /Archive listing/);

  // ProduceSummaryCard (draft) displays Activate listing + Archive listing + Edit Listing
  const draftSummaryHtml = renderDetailsElement(ym09.ProduceSummaryCard, {
    listing: { ...detailListing, status: 'draft' },
  });
  assert.match(draftSummaryHtml, /Edit Listing/);
  assert.match(draftSummaryHtml, /Activate listing/);
  assert.match(draftSummaryHtml, /Archive listing/);

  // ProduceSummaryCard (closed) prevents invalid Pause/Activate/Archive buttons
  const closedSummaryHtml = renderDetailsElement(ym09.ProduceSummaryCard, {
    listing: { ...detailListing, status: 'closed' },
  });
  assert.match(closedSummaryHtml, /Edit Listing/);
  assert.equal(/Pause listing|Resume listing|Activate listing|Archive listing/.test(closedSummaryHtml), false);
});

test('YM09 form validation & defaults enforce edit source lock, stock precision, and clean mapping', () => {
  const emptyDefaults = ym09.defaults.createDefaultProduceFormState([]);
  assert.equal(emptyDefaults.totalQuantity, '');
  assert.equal(emptyDefaults.unitPrice, '');
  assert.equal(emptyDefaults.status, 'active');
  assert.equal(emptyDefaults.cropId, '');
  assert.equal(emptyDefaults.gradeId, '');

  const listing = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    batchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    batchNumber: 'HB-BBBBBBBB',
    cropName: 'Tomato',
    category: 'Vegetables',
    gradeName: 'Grade A',
    farmId: 'f1111111-1111-1111-1111-111111111111',
    farmName: 'Green Valley Farm',
    district: 'Nuwara Eliya',
    unitPriceCents: 32050,
    offeredKg: 100,
    availableKg: 60,
    reservedKg: 40,
    committedKg: 20,
    sellableKg: 120,
    status: 'active',
    validFrom: '2026-11-15T00:00:00Z',
    validUntil: '2026-11-30T23:59:59Z',
    createdAt: '2026-11-15T08:00:00Z',
  };

  const unencumberedEditLock = ym09.validation.getHarvestSourceLockState('edit', {
    ...listing,
    reservedKg: 0,
    committedKg: 0,
  });
  assert.equal(unencumberedEditLock.isSourceLocked, true);

  const editBounds = ym09.validation.calculateStockValidationBounds({
    mode: 'edit',
    existingListing: listing,
    activeHolds: 40,
  });
  assert.equal(editBounds.minAvailableKg, 40);
  assert.equal(editBounds.maxAvailableKg, 120);

  const mappedEdit = ym09.defaults.mapListingToFormState(listing);
  assert.equal(mappedEdit.batchNumber, 'HB-BBBBBBBB');
  assert.equal(mappedEdit.unitPrice, 320.5);
  assert.equal(mappedEdit.availableFrom, '2026-11-15');
  assert.equal(mappedEdit.availableUntil, '2026-11-30');

  assert.deepEqual(
    ym09.validation.validateProduceListingForm(mappedEdit, editBounds, 'edit'),
    {}
  );

  const badPrecisionErrors = ym09.validation.validateProduceListingForm(
    { ...mappedEdit, totalQuantity: 45.1234, unitPrice: 320.123, availableUntil: '2026-11-10' },
    editBounds,
    'edit'
  );
  assert.match(badPrecisionErrors.totalQuantity, /3 decimal/i);
  assert.match(badPrecisionErrors.unitPrice, /2 decimal/i);
  assert.match(badPrecisionErrors.availableUntil, /earlier than start date/i);

  assert.equal(ym09.formatters.formatLkrTotal(32050), 'LKR 320.50');
  assert.equal(ym09.chartUtils.formatCompactLkrRate(32050), 'LKR 320.50 / kg');
});

test('YM07 fetchFarmerFarms and YM09 fetchEligibleHarvestBatches integrate live endpoints, filter by farm, and handle loading/empty/error states', async () => {
  const originalAdapter = ym09.apiClient.defaults.adapter;
  const farmRequests = [];
  const batchRequests = [];

  try {
    ym09.apiClient.defaults.adapter = async (config) => {
      if (config.url === '/ym07/farms') {
        farmRequests.push({ url: config.url, params: config.params });
        if (config.params?.page === 1) {
          return {
            status: 200,
            statusText: 'OK',
            headers: {},
            config,
            data: {
              farms: [
                { id: 'f1111111-1111-1111-1111-111111111111', name: 'Green Valley Farm', district: 'Nuwara Eliya', status: 'active' },
                { id: 'inactive-1', name: 'Archived Farm', district: 'Kandy', status: 'inactive' },
              ],
              pagination: { page: 1, limit: 100, total: 3, totalPages: 2 },
            },
          };
        }
        if (config.params?.page === 2) {
          return {
            status: 200,
            statusText: 'OK',
            headers: {},
            config,
            data: {
              farms: [
                { id: 'f2222222-2222-4222-8222-222222222222', name: 'Highland Harvest', district: 'Kandy', status: 'active' },
              ],
              pagination: { page: 2, limit: 100, total: 3, totalPages: 2 },
            },
          };
        }
      }

      if (config.url === '/ym09/eligible-batches') {
        batchRequests.push({ url: config.url, params: config.params });
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            total: 4,
            data: [
              {
                id: 'b1111111-1111-4111-8111-111111111101',
                displayId: 'BM-11',
                farmId: 'f1111111-1111-1111-1111-111111111111',
                farmName: 'Green Valley Farm',
                cropId: 'crop-1',
                cropName: 'Tomato',
                gradeId: 'grade-1',
                gradeName: 'Grade A',
                status: 'harvested',
                actualKg: 150,
                sellableKg: 120,
                reservedKg: 35,
                committedKg: 15,
                availableStockKg: 85,
                hasActiveListing: false,
              },
              {
                id: 'b2222222-2222-4222-8222-222222222202',
                displayId: 'BM-12',
                farmId: 'f2222222-2222-4222-8222-222222222222',
                farmName: 'Highland Harvest',
                cropId: 'crop-2',
                cropName: 'Carrot',
                gradeId: 'grade-1',
                gradeName: 'Grade A',
                status: 'harvested',
                actualKg: 90,
                sellableKg: 80,
                reservedKg: 10,
                committedKg: 0,
                availableStockKg: 70,
                hasActiveListing: false,
              },
              {
                id: 'b-ineligible-active',
                displayId: 'BM-13',
                farmId: 'f1111111-1111-1111-1111-111111111111',
                farmName: 'Green Valley Farm',
                cropId: 'crop-1',
                cropName: 'Tomato',
                gradeId: 'grade-1',
                gradeName: 'Grade A',
                status: 'harvested',
                actualKg: 50,
                sellableKg: 40,
                reservedKg: 0,
                committedKg: 0,
                availableStockKg: 40,
                hasActiveListing: true,
              },
              {
                id: 'b-ineligible-zero',
                displayId: 'BM-14',
                farmId: 'f1111111-1111-1111-1111-111111111111',
                farmName: 'Green Valley Farm',
                cropId: 'crop-1',
                cropName: 'Tomato',
                gradeId: 'grade-1',
                gradeName: 'Grade A',
                status: 'harvested',
                actualKg: 50,
                sellableKg: 40,
                reservedKg: 40,
                committedKg: 10,
                availableStockKg: 0,
                hasActiveListing: false,
              },
            ],
          },
        };
      }

      throw new Error(`Unexpected request: ${config.url}`);
    };

    const liveFarms = await ym09.depsApi.fetchFarmerFarms();
    assert.equal(liveFarms.status, 'ready');
    assert.equal('isSampleData' in liveFarms, false);
    assert.equal(liveFarms.items.length, 2);
    assert.deepEqual(
      liveFarms.items.map((f) => f.name),
      ['Green Valley Farm', 'Highland Harvest']
    );
    assert.equal(farmRequests.length, 2);
    assert.equal(farmRequests[0].params.status, 'active');
    assert.equal(farmRequests[0].params.limit, 100);

    // Fetch batches filtered by selected farmId -> excludes ineligible & foreign-farm batches
    const filteredBatches = await ym09.depsApi.fetchEligibleHarvestBatches({
      farmId: 'f1111111-1111-1111-1111-111111111111',
    });
    assert.equal(batchRequests.length, 1);
    assert.equal(batchRequests[0].params.farmId, 'f1111111-1111-1111-1111-111111111111');
    assert.equal(filteredBatches.status, 'ready');
    assert.equal(filteredBatches.items.length, 1);
    assert.deepEqual(
      {
        id: filteredBatches.items[0].id,
        displayId: filteredBatches.items[0].displayId,
        batchNumber: filteredBatches.items[0].batchNumber,
        farmId: filteredBatches.items[0].farmId,
        availableStockKg: filteredBatches.items[0].availableStockKg,
        activeReservedKg: filteredBatches.items[0].activeReservedKg,
        committedKg: filteredBatches.items[0].committedKg,
      },
      {
        id: 'b1111111-1111-4111-8111-111111111101',
        displayId: 'BM-11',
        batchNumber: 'BM-11',
        farmId: 'f1111111-1111-1111-1111-111111111111',
        availableStockKg: 85,
        activeReservedKg: 35,
        committedKg: 15,
      }
    );

    // Missing canonical stock or status fields must be rejected as invalid API data (never defaulted)
    assert.throws(
      () =>
        ym09.depsApi.normalizeHarvestBatchOption({
          id: 'b-missing-available',
          displayId: 'BM-99',
          farmId: 'f1',
          farmName: 'Farm 1',
          cropId: 'c1',
          cropName: 'Potato',
          gradeId: 'g1',
          gradeName: 'Grade B',
          status: 'harvested',
          actualKg: 100,
          sellableKg: 80,
          reservedKg: 35,
          committedKg: 12.5,
        }),
      /missing 'availableStockKg'/i
    );

    assert.throws(
      () =>
        ym09.depsApi.normalizeHarvestBatchOption({
          id: 'b-missing-status',
          displayId: 'BM-100',
          farmId: 'f1',
          farmName: 'Farm 1',
          cropId: 'c1',
          cropName: 'Potato',
          gradeId: 'g1',
          gradeName: 'Grade B',
          actualKg: 100,
          sellableKg: 80,
          reservedKg: 35,
          committedKg: 12.5,
          availableStockKg: 45,
        }),
      /missing 'status'/i
    );

    assert.throws(
      () =>
        ym09.depsApi.normalizeHarvestBatchOption({
          id: 'b-bad-stock',
          displayId: 'BM-101',
          farmId: 'f1',
          farmName: 'Farm 1',
          cropId: 'c1',
          cropName: 'Potato',
          gradeId: 'g1',
          gradeName: 'Grade B',
          status: 'harvested',
          actualKg: 100,
          sellableKg: 80,
          reservedKg: null,
          committedKg: 12.5,
          availableStockKg: 45,
        }),
      /missing 'reservedKg'/i
    );

    const validBatchBase = {
      id: 'b-bool-test',
      displayId: 'BM-102',
      farmId: 'f1',
      farmName: 'Farm 1',
      cropId: 'c1',
      cropName: 'Potato',
      gradeId: 'g1',
      gradeName: 'Grade B',
      status: 'harvested',
      actualKg: 100,
      sellableKg: 80,
      reservedKg: 10,
      committedKg: 5,
      availableStockKg: 70,
    };

    assert.equal(
      ym09.depsApi.normalizeHarvestBatchOption({ ...validBatchBase, hasActiveListing: true }).hasActiveListing,
      true
    );
    assert.equal(
      ym09.depsApi.normalizeHarvestBatchOption({ ...validBatchBase, hasActiveListing: false }).hasActiveListing,
      false
    );

    for (const badHasActiveListing of ['false', 'true', null, undefined, 0, 1]) {
      const candidate =
        badHasActiveListing === undefined
          ? { ...validBatchBase }
          : { ...validBatchBase, hasActiveListing: badHasActiveListing };
      assert.throws(
        () => ym09.depsApi.normalizeHarvestBatchOption(candidate),
        /'hasActiveListing' must be a boolean/i
      );
    }

    ym09.apiClient.defaults.adapter = async (config) => ({
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      data: {
        success: true,
        total: 1,
        data: [
          {
            id: 'b-corrupt-row',
            displayId: 'BM-102',
            farmId: 'f1111111-1111-1111-1111-111111111111',
            farmName: 'Green Valley Farm',
            cropId: 'c1',
            cropName: 'Tomato',
            gradeId: 'g1',
            gradeName: 'Grade A',
            actualKg: 100,
            sellableKg: 90,
            reservedKg: 0,
            committedKg: 0,
          },
        ],
      },
    });
    await assert.rejects(
      () => ym09.depsApi.fetchEligibleHarvestBatches(),
      /Invalid eligible batch API data/i
    );

    // Empty farms & empty batches states
    ym09.apiClient.defaults.adapter = async (config) => ({
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      data: config.url === '/ym07/farms'
        ? { farms: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 1 } }
        : { success: true, total: 0, data: [] },
    });
    const emptyFarms = await ym09.depsApi.fetchFarmerFarms();
    assert.equal(emptyFarms.status, 'ready');
    assert.deepEqual(emptyFarms.items, []);
    assert.match(emptyFarms.message, /no active farms found/i);

    const emptyBatches = await ym09.depsApi.fetchEligibleHarvestBatches({
      farmId: 'f1111111-1111-1111-1111-111111111111',
    });
    assert.equal(emptyBatches.status, 'ready');
    assert.deepEqual(emptyBatches.items, []);
    assert.match(emptyBatches.message, /no eligible harvested batches/i);

    // API error states
    ym09.apiClient.defaults.adapter = async () => {
      const err = new Error('Forbidden');
      err.isAxiosError = true;
      err.response = { status: 403, data: { error: 'Account is not approved' } };
      throw err;
    };
    await assert.rejects(() => ym09.depsApi.fetchFarmerFarms(), /Account is not approved/);
    await assert.rejects(() => ym09.depsApi.fetchEligibleHarvestBatches(), /Account is not approved/);
  } finally {
    ym09.apiClient.defaults.adapter = originalAdapter;
  }

  assert.equal('IS_YM07_FARMS_API_AVAILABLE' in ym09.depsApi, false);
  assert.equal('IS_YM08_BATCHES_API_AVAILABLE' in ym09.depsApi, false);
  assert.equal('YM08_HARVEST_BATCHES_ENDPOINT' in ym09.depsApi, false);
  assert.equal('YM04_INTEGRATION_NOTE' in ym09.depsApi, false);
  assert.equal('extractResponseArray' in ym09.depsApi, false);
  assert.equal(ym09.depsApi.YM09_ELIGIBLE_BATCHES_ENDPOINT, '/ym09/eligible-batches');

  const emptyDefaults = ym09.defaults.createDefaultProduceFormState([]);

  // Render ready state with farm selected -> shows ONLY matching farm's eligible batch
  const selectedFarmDefaults = {
    ...emptyDefaults,
    farmId: 'f1111111-1111-1111-1111-111111111111',
    farmName: 'Green Valley Farm',
  };
  const liveReadyFormHtml = renderDetailsElement(ym09.ProduceInformationForm, {
    mode: 'create',
    formState: selectedFarmDefaults,
    errors: {},
    farms: [
      { id: 'f1111111-1111-1111-1111-111111111111', name: 'Green Valley Farm', district: 'Nuwara Eliya', status: 'active' },
      { id: 'f2222222-2222-4222-8222-222222222222', name: 'Highland Harvest', district: 'Kandy', status: 'active' },
    ],
    harvestBatches: [
      {
        id: 'b1',
        displayId: 'BM-11',
        batchNumber: 'BM-11',
        farmId: 'f1111111-1111-1111-1111-111111111111',
        farmName: 'Green Valley Farm',
        cropId: 'c1',
        cropName: 'Tomato',
        category: 'Vegetables',
        gradeId: 'g1',
        gradeName: 'Grade A',
        status: 'harvested',
        actualKg: 120,
        sellableKg: 100,
        activeReservedKg: 15,
        committedKg: 0,
        availableStockKg: 85,
        hasActiveListing: false,
      },
      {
        id: 'b2-other-farm',
        displayId: 'BM-22',
        batchNumber: 'BM-22',
        farmId: 'f2222222-2222-4222-8222-222222222222',
        farmName: 'Highland Harvest',
        cropId: 'c2',
        cropName: 'Carrot',
        category: 'Vegetables',
        gradeId: 'g1',
        gradeName: 'Grade A',
        status: 'harvested',
        actualKg: 90,
        sellableKg: 80,
        activeReservedKg: 0,
        committedKg: 0,
        availableStockKg: 80,
        hasActiveListing: false,
      },
    ],
    onFarmChange: () => {},
    onBatchChange: () => {},
  });
  assert.equal(/DEVELOPMENT PREVIEW/.test(liveReadyFormHtml), false);
  assert.match(liveReadyFormHtml, /Green Valley Farm \(Nuwara Eliya\)/);
  assert.match(liveReadyFormHtml, /BM-11 — 85 kg available/);
  assert.equal(/BM-22/.test(liveReadyFormHtml), false);

  // Loading state
  const loadingHtml = renderDetailsElement(ym09.ProduceInformationForm, {
    mode: 'create',
    formState: emptyDefaults,
    errors: {},
    farms: [],
    harvestBatches: [],
    farmsLoading: true,
    batchesLoading: true,
    onFarmChange: () => {},
    onBatchChange: () => {},
  });
  assert.match(loadingHtml, /Loading active farms\.\.\./);
  assert.match(loadingHtml, /Loading eligible harvest batches\.\.\./);

  // Empty & error state
  const emptyErrorHtml = renderDetailsElement(ym09.ProduceInformationForm, {
    mode: 'create',
    formState: selectedFarmDefaults,
    errors: {},
    farms: [{ id: 'f1111111-1111-1111-1111-111111111111', name: 'Green Valley Farm', district: 'Nuwara Eliya', status: 'active' }],
    harvestBatches: [],
    dependencyNotice: 'No eligible harvested batches with available stock were found for the selected farm.',
    dependencyError: 'Account is not approved',
    onFarmChange: () => {},
    onBatchChange: () => {},
  });
  assert.match(emptyErrorHtml, /Unable to load farm or batch data:/);
  assert.match(emptyErrorHtml, /Account is not approved/);
  assert.match(emptyErrorHtml, /No eligible batches available for this farm/);
});

test('YM09 API client calls real backend endpoints, unwraps DTOs, handles status/error paths, never fabricates chart points', async () => {
  const originalAdapter = ym09.apiClient.defaults.adapter;
  const capturedRequests = [];

  try {
    ym09.apiClient.defaults.adapter = async (config) => {
      capturedRequests.push({
        method: config.method,
        url: config.url,
        data: config.data ? JSON.parse(config.data) : undefined,
      });

      if (config.url === '/ym09/produce' && config.method === 'get') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            total: 1,
            data: [
              {
                id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                batchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
                cropName: 'Tomato',
                gradeName: 'Grade A',
                farmId: 'f1111111-1111-1111-1111-111111111111',
                farmName: 'GreenField Farm',
                district: 'Nuwara Eliya',
                unitPriceCents: 32000,
                offeredKg: 100,
                availableKg: 80,
                reservedKg: 20,
                committedKg: 10,
                status: 'active',
                validFrom: '2026-11-15T00:00:00Z',
                validUntil: '2026-11-30T23:59:59Z',
                createdAt: '2026-11-15T08:00:00Z',
              },
            ],
          },
        };
      }

      if (config.url === '/ym09/produce/not-found' && config.method === 'get') {
        const err = new Error('Not found');
        err.isAxiosError = true;
        err.response = { status: 404, data: { error: 'Produce listing not found' } };
        throw err;
      }

      if (config.url === '/ym09/produce/forbidden' && config.method === 'get') {
        const err = new Error('Forbidden');
        err.isAxiosError = true;
        err.response = { status: 403, data: { error: 'Account is pending approval' } };
        throw err;
      }

      if (config.url === '/ym09/produce' && config.method === 'post') {
        return {
          status: 201,
          statusText: 'Created',
          headers: {},
          config,
          data: {
            success: true,
            data: {
              id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
              batchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
              cropName: 'Carrot',
              gradeName: 'Grade A',
              farmId: 'f1111111-1111-1111-1111-111111111111',
              farmName: 'GreenField Farm',
              district: 'Nuwara Eliya',
              unitPriceCents: 28000,
              offeredKg: 50,
              availableKg: 50,
              reservedKg: 0,
              committedKg: 0,
              status: 'draft',
              validFrom: '2026-11-20T00:00:00Z',
              validUntil: '2026-11-25T23:59:59Z',
              createdAt: '2026-11-20T09:00:00Z',
            },
          },
        };
      }

      if (config.url === '/ym09/produce/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/status' && config.method === 'patch') {
        const requestedStatus = JSON.parse(config.data).status;
        if (requestedStatus === 'expired') {
          const err = new Error('Conflict');
          err.isAxiosError = true;
          err.response = { status: 409, data: { error: 'Invalid listing status transition' } };
          throw err;
        }
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              batchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
              offeredKg: 100,
              unitPriceCents: 32000,
              status: requestedStatus,
              validFrom: '2026-11-15T00:00:00Z',
              validUntil: '2026-11-30T23:59:59Z',
              createdAt: '2026-11-15T08:00:00Z',
            },
          },
        };
      }

      if (config.url === '/ym09/produce/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/details' && config.method === 'get') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              batchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
              batchNumber: 'HB-BBBBBBBB',
              cropName: 'Tomato',
              gradeName: 'Grade A',
              farmId: 'f1111111-1111-1111-1111-111111111111',
              farmName: 'GreenField Farm',
              district: 'Nuwara Eliya',
              unitPriceCents: 32000,
              offeredKg: 100,
              availableKg: 80,
              reservedKg: 20,
              committedKg: 10,
              status: 'active',
              validFrom: '2026-11-15T00:00:00Z',
              validUntil: '2026-11-30T23:59:59Z',
              createdAt: '2026-11-15T08:00:00Z',
              allocations: [],
              orders: [],
              priceTrend: [],
              priceHistory: [],
              activityLog: [],
            },
          },
        };
      }

      throw new Error(`Unexpected test request: ${config.method} ${config.url}`);
    };

    const listRes = await ym09.produceApi.fetchMyProduce({
      search: '',
      category: 'All',
      status: 'all',
      farm: 'all',
      viewMode: 'grid',
      page: 1,
      pageSize: 8,
    });
    assert.equal('isSampleData' in listRes, false);
    assert.equal(listRes.listings[0].imageUrl, undefined);
    assert.equal(listRes.summary.activeListingsCount, 1);

    // Failed live list call must propagate API error cleanly and never silently substitute sample data
    ym09.apiClient.defaults.adapter = async () => {
      const err = new Error('Server error');
      err.isAxiosError = true;
      err.response = { status: 500, data: { error: 'Database unavailable' } };
      throw err;
    };
    await assert.rejects(
      () =>
        ym09.produceApi.fetchMyProduce({
          search: '',
          category: 'All',
          status: 'all',
          farm: 'all',
          viewMode: 'grid',
          page: 1,
          pageSize: 8,
        }),
      /Database unavailable/
    );

    // Restore mock adapter for remaining endpoint assertions
    ym09.apiClient.defaults.adapter = async (config) => {
      capturedRequests.push({
        method: config.method,
        url: config.url,
        data: config.data ? JSON.parse(config.data) : undefined,
      });
      if (config.url === '/ym09/produce/not-found' && config.method === 'get') {
        const err = new Error('Not found');
        err.isAxiosError = true;
        err.response = { status: 404, data: { error: 'Produce listing not found' } };
        throw err;
      }
      if (config.url === '/ym09/produce/forbidden' && config.method === 'get') {
        const err = new Error('Forbidden');
        err.isAxiosError = true;
        err.response = { status: 403, data: { error: 'Account is pending approval' } };
        throw err;
      }
      if (config.url === '/ym09/produce' && config.method === 'post') {
        return {
          status: 201,
          statusText: 'Created',
          headers: {},
          config,
          data: {
            success: true,
            data: {
              id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
              batchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
              cropName: 'Carrot',
              gradeName: 'Grade A',
              farmId: 'f1111111-1111-1111-1111-111111111111',
              farmName: 'GreenField Farm',
              district: 'Nuwara Eliya',
              unitPriceCents: 28000,
              offeredKg: 50,
              availableKg: 50,
              reservedKg: 0,
              committedKg: 0,
              status: 'draft',
              validFrom: '2026-11-20T00:00:00Z',
              validUntil: '2026-11-25T23:59:59Z',
              createdAt: '2026-11-20T09:00:00Z',
            },
          },
        };
      }
      if (config.url === '/ym09/produce/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/status' && config.method === 'patch') {
        const requestedStatus = JSON.parse(config.data).status;
        if (requestedStatus === 'expired') {
          const err = new Error('Conflict');
          err.isAxiosError = true;
          err.response = { status: 409, data: { error: 'Invalid listing status transition' } };
          throw err;
        }
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              batchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
              offeredKg: 100,
              unitPriceCents: 32000,
              status: requestedStatus,
              validFrom: '2026-11-15T00:00:00Z',
              validUntil: '2026-11-30T23:59:59Z',
              createdAt: '2026-11-15T08:00:00Z',
            },
          },
        };
      }
      if (config.url === '/ym09/produce/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/details' && config.method === 'get') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              batchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
              batchNumber: 'HB-BBBBBBBB',
              cropName: 'Tomato',
              gradeName: 'Grade A',
              farmId: 'f1111111-1111-1111-1111-111111111111',
              farmName: 'GreenField Farm',
              district: 'Nuwara Eliya',
              unitPriceCents: 32000,
              offeredKg: 100,
              availableKg: 80,
              reservedKg: 20,
              committedKg: 10,
              status: 'active',
              validFrom: '2026-11-15T00:00:00Z',
              validUntil: '2026-11-30T23:59:59Z',
              createdAt: '2026-11-15T08:00:00Z',
              allocations: [],
              orders: [],
              priceTrend: [],
              priceHistory: [],
              activityLog: [],
            },
          },
        };
      }
      throw new Error(`Unexpected test request: ${config.method} ${config.url}`);
    };

    assert.equal(await ym09.produceApi.getProduceListingById('not-found'), null);
    await assert.rejects(
      () => ym09.produceApi.getProduceListingById('forbidden'),
      /Account is pending approval/
    );

    const created = await ym09.produceApi.createProduceListing({
      farmId: 'f1111111-1111-1111-1111-111111111111',
      farmName: 'GreenField Farm',
      cropId: 'c1',
      cropName: 'Carrot',
      category: 'Vegetables',
      batchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      batchNumber: 'HB-1',
      gradeId: 'g1',
      gradeName: 'Grade A',
      totalQuantity: 50,
      unitPrice: 280,
      availableFrom: '2026-11-20',
      availableUntil: '2026-11-25',
      status: 'draft',
    });
    assert.equal(created.status, 'draft');
    const postReq = capturedRequests.find((r) => r.method === 'post');
    assert.equal(postReq.data.validFrom, '2026-11-20T00:00:00Z');
    assert.equal(postReq.data.validUntil, '2026-11-25T23:59:59Z');
    assert.equal(postReq.data.unitPriceCents, 28000);
    assert.equal(postReq.data.status, 'draft');

    // Pause, archive, and backend conflict error extraction
    const paused = await ym09.produceApi.updateProduceListingStatus(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'paused'
    );
    assert.equal(paused.status, 'paused');

    const archived = await ym09.produceApi.updateProduceListingStatus(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'closed'
    );
    assert.equal(archived.status, 'closed');

    await assert.rejects(
      () =>
        ym09.produceApi.updateProduceListingStatus(
          'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          'expired'
        ),
      /Invalid listing status transition/
    );

    const details = await ym09.produceApi.getProduceListingDetails(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    );
    assert.equal(details.imageUrl, undefined);
    assert.equal('description' in details, false);
    const preparedChart = ym09.chartUtils.preparePriceChartData(
      details.priceTrend,
      details.priceHistory,
      'all'
    );
    assert.equal(preparedChart.source, 'none');
    assert.deepEqual(preparedChart.points, []);
  } finally {
    ym09.apiClient.defaults.adapter = originalAdapter;
  }
});

test('Cloudinary validation, signed FormData upload workflow, retry/replacement, deleteProduceImage, and image fallback UI', async () => {
  assert.equal(
    ym09.produceApi.validateProduceImageFile({ type: 'image/jpeg', size: 1024 }),
    null
  );
  assert.equal(
    ym09.produceApi.validateProduceImageFile({ type: 'image/png', size: 2048 }),
    null
  );
  assert.equal(
    ym09.produceApi.validateProduceImageFile({ type: 'image/webp', size: 4096 }),
    null
  );
  assert.match(
    ym09.produceApi.validateProduceImageFile({ type: 'image/gif', size: 1024 }),
    /JPEG, PNG, or WebP/i
  );
  assert.match(
    ym09.produceApi.validateProduceImageFile({ type: 'image/jpeg', size: 0 }),
    /empty/i
  );
  assert.match(
    ym09.produceApi.validateProduceImageFile({ type: 'image/webp', size: 6 * 1024 * 1024 }),
    /5 MB/i
  );

  const originalApiAdapter = ym09.apiClient.defaults.adapter;
  const originalAxiosAdapter = ym09.axios.defaults.adapter;
  const apiCalls = [];
  const cloudinaryCalls = [];
  const listingId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const folder = `yieldmatrix/produce/${listingId}`;
  const leafPublicId = '11111111-1111-4111-8111-111111111111';
  const fullPublicId = `${folder}/${leafPublicId}`;
  const replacementLeafId = '22222222-2222-4222-8222-222222222222';
  const replacementFullId = `${folder}/${replacementLeafId}`;
  const cloudinaryUploadUrl = 'https://api.cloudinary.com/v1_1/demo-cloud/image/upload';
  const publicUrl = `https://res.cloudinary.com/demo-cloud/image/upload/${fullPublicId}`;
  const replacementUrl = `https://res.cloudinary.com/demo-cloud/image/upload/${replacementFullId}`;

  let sigCallCount = 0;
  let failNextCloudinaryPost = false;

  try {
    ym09.apiClient.defaults.adapter = async (config) => {
      apiCalls.push({
        method: config.method,
        url: config.url,
        data: config.data ? JSON.parse(config.data) : undefined,
      });

      if (config.url === `/ym09/produce/${listingId}/image/signature` && config.method === 'post') {
        sigCallCount += 1;
        const activeLeaf = sigCallCount === 1 ? leafPublicId : replacementLeafId;
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: {
              uploadUrl: cloudinaryUploadUrl,
              cloudName: 'demo-cloud',
              apiKey: 'demo-api-key',
              timestamp: 1795671200,
              signature: `sig-${activeLeaf}`,
              folder,
              publicId: activeLeaf,
              fullPublicId: `${folder}/${activeLeaf}`,
            },
          },
        };
      }

      if (config.url === `/ym09/produce/${listingId}/image/confirm` && config.method === 'post') {
        const body = JSON.parse(config.data);
        const resolvedUrl = body.publicId === replacementFullId ? replacementUrl : publicUrl;
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: {
              id: listingId,
              imageUrl: resolvedUrl,
            },
          },
        };
      }

      if (config.url === `/ym09/produce/${listingId}/image` && config.method === 'delete') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: {
              id: listingId,
              imageUrl: null,
              removed: true,
            },
          },
        };
      }

      throw new Error(`Unexpected API request: ${config.method} ${config.url}`);
    };

    ym09.axios.defaults.adapter = async (config) => {
      const headersObj = config.headers?.toJSON ? config.headers.toJSON() : { ...config.headers };
      const isFormData = config.data instanceof FormData;
      const formFields = isFormData ? Object.fromEntries(config.data.entries()) : {};
      cloudinaryCalls.push({
        method: config.method,
        url: config.url,
        headers: headersObj,
        isFormData,
        formKeys: Object.keys(formFields).sort(),
        apiKey: formFields.api_key,
        folder: formFields.folder,
        publicId: formFields.public_id,
        signature: formFields.signature,
        timestamp: formFields.timestamp,
      });

      if (config.onUploadProgress) {
        config.onUploadProgress({ loaded: 512, total: 1024 });
      }
      if (failNextCloudinaryPost) {
        failNextCloudinaryPost = false;
        const err = new Error('Cloudinary upload rejected');
        err.isAxiosError = true;
        err.response = { status: 400, data: { error: { message: 'Upload timeout' } } };
        throw err;
      }
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: {
          public_id: `${formFields.folder}/${formFields.public_id}`,
        },
      };
    };

    const progressUpdates = [];
    const mockFile = new File([new Uint8Array(1024)], 'tomato.webp', { type: 'image/webp' });
    const uploaded = await ym09.produceApi.uploadProduceImageWorkflow(listingId, mockFile, (pct) => {
      progressUpdates.push(pct);
    });

    assert.equal(uploaded.publicId, fullPublicId);
    assert.equal(uploaded.imageUrl, publicUrl);
    assert.deepEqual(progressUpdates, [50, 100]);
    assert.equal(apiCalls.length, 2);
    assert.equal(apiCalls[0].url, `/ym09/produce/${listingId}/image/signature`);
    assert.equal(apiCalls[1].url, `/ym09/produce/${listingId}/image/confirm`);
    assert.deepEqual(apiCalls[1].data, { publicId: fullPublicId });

    assert.equal(cloudinaryCalls.length, 1);
    assert.equal(cloudinaryCalls[0].method, 'post');
    assert.equal(cloudinaryCalls[0].url, cloudinaryUploadUrl);
    assert.equal(cloudinaryCalls[0].isFormData, true);
    assert.deepEqual(cloudinaryCalls[0].formKeys, [
      'api_key',
      'file',
      'folder',
      'public_id',
      'signature',
      'timestamp',
    ]);
    assert.equal(cloudinaryCalls[0].apiKey, 'demo-api-key');
    assert.equal(cloudinaryCalls[0].folder, folder);
    assert.equal(cloudinaryCalls[0].publicId, leafPublicId);
    assert.equal(cloudinaryCalls[0].signature, `sig-${leafPublicId}`);
    assert.equal(cloudinaryCalls[0].headers.Authorization, undefined);

    // Simulate upload failure followed by retry + replacement
    failNextCloudinaryPost = true;
    await assert.rejects(
      () => ym09.produceApi.uploadProduceImageWorkflow(listingId, mockFile),
      /Cloudinary upload rejected/i
    );

    const retried = await ym09.produceApi.uploadProduceImageWorkflow(listingId, mockFile);
    assert.equal(retried.publicId, replacementFullId);
    assert.equal(retried.imageUrl, replacementUrl);

    const deleted = await ym09.produceApi.deleteProduceImage(listingId);
    assert.deepEqual(deleted, { id: listingId, imageUrl: null, removed: true });
  } finally {
    ym09.apiClient.defaults.adapter = originalApiAdapter;
    ym09.axios.defaults.adapter = originalAxiosAdapter;
  }

  // Verify ProduceCard & ProduceImageSelector fallback & active image rendering
  const cardWithoutImageHtml = renderDetailsElement(ym09.ProduceCard, {
    listing: {
      id: listingId,
      batchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      cropName: 'Tomato',
      category: 'Vegetables',
      gradeName: 'Grade A',
      farmId: 'f1111111-1111-1111-1111-111111111111',
      farmName: 'GreenField Farm',
      district: 'Nuwara Eliya',
      unitPriceCents: 32000,
      offeredKg: 100,
      availableKg: 80,
      reservedKg: 20,
      committedKg: 10,
      status: 'active',
      validFrom: '2026-11-15T00:00:00Z',
      validUntil: '2026-11-30T23:59:59Z',
      createdAt: '2026-11-15T08:00:00Z',
    },
  });
  assert.match(cardWithoutImageHtml, /Image cannot be shown/);

  const cardWithImageHtml = renderDetailsElement(ym09.ProduceCard, {
    listing: {
      id: listingId,
      batchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      cropName: 'Tomato',
      category: 'Vegetables',
      gradeName: 'Grade A',
      farmId: 'f1111111-1111-1111-1111-111111111111',
      farmName: 'GreenField Farm',
      district: 'Nuwara Eliya',
      unitPriceCents: 32000,
      offeredKg: 100,
      availableKg: 80,
      reservedKg: 20,
      committedKg: 10,
      status: 'active',
      imageUrl: publicUrl,
      validFrom: '2026-11-15T00:00:00Z',
      validUntil: '2026-11-30T23:59:59Z',
      createdAt: '2026-11-15T08:00:00Z',
    },
  });
  assert.match(cardWithImageHtml, new RegExp(publicUrl));

  const selectorEmptyHtml = renderDetailsElement(ym09.ProduceImageSelector, {
    mode: 'create',
    selectedFile: null,
    hasExistingImage: false,
    imageError: null,
    uploadProgress: null,
    isUploading: false,
    isRemoving: false,
    onSelectFile: () => {},
    onClearSelectedFile: () => {},
    onRemoveExistingImage: async () => {},
  });
  assert.match(selectorEmptyHtml, /Image cannot be shown/);
  assert.match(selectorEmptyHtml, /Choose Image/);
  assert.match(selectorEmptyHtml, /Stored securely via Cloudinary\./);

  const selectorEditHtml = renderDetailsElement(ym09.ProduceImageSelector, {
    mode: 'edit',
    imageUrl: publicUrl,
    selectedFile: null,
    hasExistingImage: true,
    imageError: null,
    uploadProgress: null,
    isUploading: false,
    isRemoving: false,
    onSelectFile: () => {},
    onClearSelectedFile: () => {},
    onRemoveExistingImage: async () => {},
  });
  assert.match(selectorEditHtml, /Replace Image/);
  assert.match(selectorEditHtml, /Remove/);
  assert.equal('getYm09ModuleStatus' in ym09.produceApi, false);
  assert.equal(/Temporarily unavailable|Upload Unavailable/.test(selectorEditHtml), false);
});
