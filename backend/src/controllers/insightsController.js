// YieldMatrix AI Market Insights · Node.js Gateway Controller (Yasindu Janapriya)
// Read-only gateway: reads market_records from PostgreSQL and forwards to Python FastAPI (:8000).
// Never modifies stock, orders, prices, wallets, or market history.

import pool from '../config/db.js';

const AI_TIMEOUT_MS = 5000;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

const SERVICE_UNAVAILABLE_BODY = Object.freeze({
  status: 'service_unavailable',
  message: 'AI service is currently unavailable',
});

function getAiServiceBaseUrl() {
  const configured = process.env.AI_SERVICE_URL || 'http://localhost:8000';
  return configured.trim().replace(/\/+$/, '');
}

function getColomboDateIso(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function getColomboTimestampIso(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}:${map.second}+05:30`;
}

function addDaysIso(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function normalizeRequiredString(value, fieldName, maxLen = 100) {
  if (typeof value !== 'string') {
    return { error: `Query parameter "${fieldName}" is required` };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > maxLen) {
    return { error: `Query parameter "${fieldName}" must be 1 to ${maxLen} characters` };
  }
  return { value: trimmed };
}

function validateOptionalReferenceDate(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return { value: null };
  }
  const str = String(value).trim();
  const match = ISO_DATE_REGEX.exec(str);
  if (!match) {
    return { error: 'Query parameter "reference_date" must use YYYY-MM-DD format' };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return { error: 'Query parameter "reference_date" is not a valid calendar date' };
  }
  return { value: str };
}

function mapDbRecordsForPython(rows) {
  return rows.map((row) => ({
    crop: row.crop,
    grade: row.grade,
    district: row.district,
    date: row.date,
    demand_kg: Number(row.demand_kg),
    price_per_kg: Number(row.price_per_kg),
    source: row.source,
  }));
}

async function callPythonAiService(path, { method = 'GET', body } = {}) {
  const url = `${getAiServiceBaseUrl()}${path}`;
  const options = {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };

  try {
    const response = await fetch(url, options);
    if (!response.ok) {
      return { ok: false };
    }
    const payload = await response.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false };
    }
    return { ok: true, data: payload };
  } catch {
    return { ok: false };
  }
}

// GET /api/insights/demand-forecast?crop=...&district=...&reference_date=...
export async function getDemandForecast(req, res, next) {
  try {
    const cropCheck = normalizeRequiredString(req.query.crop, 'crop');
    if (cropCheck.error) return res.status(400).json({ error: cropCheck.error, requestId: req.requestId });

    const districtCheck = normalizeRequiredString(req.query.district, 'district');
    if (districtCheck.error) return res.status(400).json({ error: districtCheck.error, requestId: req.requestId });

    const refDateCheck = validateOptionalReferenceDate(req.query.reference_date);
    if (refDateCheck.error) return res.status(400).json({ error: refDateCheck.error, requestId: req.requestId });

    const crop = cropCheck.value;
    const district = districtCheck.value;
    const referenceDate = refDateCheck.value;

    const { rows } = await pool.query(
      `SELECT
         crop,
         grade,
         district,
         to_char(date, 'YYYY-MM-DD') AS date,
         demand_kg,
         price_per_kg,
         source
       FROM market_records
       WHERE LOWER(TRIM(crop)) = LOWER($1)
         AND LOWER(TRIM(district)) = LOWER($2)
         AND ($3::DATE IS NULL OR date <= $3::DATE)
       ORDER BY date ASC`,
      [crop, district, referenceDate],
    );

    // Do NOT send an empty list to Python (which would silently switch to sample_market_data.csv).
    if (rows.length === 0) {
      return res.json({
        status: 'insufficient_data',
        is_sample_data: false,
        crop,
        district,
        input_date_range: null,
        method: null,
        evaluation: null,
        generated_at: getColomboTimestampIso(),
        series: [],
        explanation: `No historical market records found for ${crop} in ${district}. At least 56 continuous daily records are required.`,
      });
    }

    const requestBody = {
      crop,
      district,
      records: mapDbRecordsForPython(rows),
      ...(referenceDate ? { reference_date: referenceDate } : {}),
    };

    const aiResult = await callPythonAiService('/api/ai/demand-forecast', {
      method: 'POST',
      body: requestBody,
    });

    if (!aiResult.ok) {
      return res.status(503).json(SERVICE_UNAVAILABLE_BODY);
    }

    return res.json(aiResult.data);
  } catch (error) {
    next(error);
  }
}

// GET /api/insights/price-insights?crop=...&grade=...&district=...&reference_date=...
export async function getPriceInsights(req, res, next) {
  try {
    const cropCheck = normalizeRequiredString(req.query.crop, 'crop');
    if (cropCheck.error) return res.status(400).json({ error: cropCheck.error, requestId: req.requestId });

    const gradeCheck = normalizeRequiredString(req.query.grade, 'grade');
    if (gradeCheck.error) return res.status(400).json({ error: gradeCheck.error, requestId: req.requestId });

    const districtCheck = normalizeRequiredString(req.query.district, 'district');
    if (districtCheck.error) return res.status(400).json({ error: districtCheck.error, requestId: req.requestId });

    const refDateCheck = validateOptionalReferenceDate(req.query.reference_date);
    if (refDateCheck.error) return res.status(400).json({ error: refDateCheck.error, requestId: req.requestId });

    const crop = cropCheck.value;
    const grade = gradeCheck.value;
    const district = districtCheck.value;
    const referenceDate = refDateCheck.value;
    const effectiveRefDate = referenceDate || getColomboDateIso();

    const { rows } = await pool.query(
      `SELECT
         crop,
         grade,
         district,
         to_char(date, 'YYYY-MM-DD') AS date,
         demand_kg,
         price_per_kg,
         source
       FROM market_records
       WHERE LOWER(TRIM(crop)) = LOWER($1)
         AND LOWER(TRIM(grade)) = LOWER($2)
         AND LOWER(TRIM(district)) = LOWER($3)
         AND date BETWEEN ($4::DATE - 13) AND $4::DATE
       ORDER BY date ASC`,
      [crop, grade, district, effectiveRefDate],
    );

    // Do NOT send an empty list to Python (which would silently switch to sample_market_data.csv).
    if (rows.length === 0) {
      return res.json({
        status: 'insufficient_data',
        is_sample_data: false,
        crop,
        grade,
        district,
        suggested_min_lkr_per_kg: null,
        suggested_max_lkr_per_kg: null,
        median_lkr_per_kg: null,
        sample_count: 0,
        date_window: {
          from: addDaysIso(effectiveRefDate, -13),
          to: effectiveRefDate,
        },
        generated_at: getColomboTimestampIso(),
        explanation: `No comparable price records found for ${crop} (${grade}) in ${district} within the preceding 14 days. At least 5 matching records are required.`,
      });
    }

    const requestBody = {
      crop,
      grade,
      district,
      records: mapDbRecordsForPython(rows),
      reference_date: effectiveRefDate,
    };

    const aiResult = await callPythonAiService('/api/ai/price-insights', {
      method: 'POST',
      body: requestBody,
    });

    if (!aiResult.ok) {
      return res.status(503).json(SERVICE_UNAVAILABLE_BODY);
    }

    return res.json(aiResult.data);
  } catch (error) {
    next(error);
  }
}

// GET /api/insights/weather-context?district=...
export async function getWeatherContext(req, res, next) {
  try {
    const districtCheck = normalizeRequiredString(req.query.district, 'district');
    if (districtCheck.error) return res.status(400).json({ error: districtCheck.error, requestId: req.requestId });

    const district = districtCheck.value;
    const aiResult = await callPythonAiService(
      `/api/ai/weather-context?district=${encodeURIComponent(district)}`,
      { method: 'GET' },
    );

    if (!aiResult.ok) {
      return res.status(503).json(SERVICE_UNAVAILABLE_BODY);
    }

    return res.json(aiResult.data);
  } catch (error) {
    next(error);
  }
}
