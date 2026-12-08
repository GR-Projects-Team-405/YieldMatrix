import { createHash } from 'node:crypto';
import pool from '../../config/db.js';
import { getColomboTodayIso } from './analytics.js';
import { ALLOWED_DISTRICTS } from './weatherService.js';

export async function refreshLiveForecasts(serviceUrl) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [lock] } = await client.query('SELECT pg_try_advisory_xact_lock(29001) AS acquired');
    if (!lock.acquired) {
      await client.query('ROLLBACK');
      return null;
    }

    const today = getColomboTodayIso();
    // Sum grades within each source, then average sources reporting the same day.
    const { rows: groups } = await client.query(`
      WITH source_totals AS (
        SELECT mo.crop_id, mo.district, mo.observation_date, mo.source,
               SUM(mo.demand_kg) AS demand_kg,
               array_agg(mo.id ORDER BY mo.id) AS observations
        FROM market_observations mo JOIN crops c ON c.id = mo.crop_id
        WHERE c.active AND mo.is_current AND NOT mo.sample_data
          AND mo.observation_date BETWEEN $1::date - 83 AND $1::date
          AND mo.district = ANY($2::text[])
        GROUP BY mo.crop_id, mo.district, mo.observation_date, mo.source
      ), daily AS (
        SELECT crop_id, district, observation_date, AVG(demand_kg) AS demand_kg,
               jsonb_agg(to_jsonb(observations) ORDER BY source) AS input_refs
        FROM source_totals GROUP BY crop_id, district, observation_date
      )
      SELECT crop_id, district,
             jsonb_agg(jsonb_build_object('date', observation_date, 'demand_kg', demand_kg)
                       ORDER BY observation_date) AS observations,
             jsonb_agg(input_refs ORDER BY observation_date) AS version_references
      FROM daily GROUP BY crop_id, district ORDER BY crop_id, district
    `, [today, ALLOWED_DISTRICTS.map(({ name }) => name)]);

    const summary = { available: 0, insufficient_data: 0, stale: 0, saved: 0 };
    for (let offset = 0; offset < groups.length; offset += 100) {
      const batch = groups.slice(offset, offset + 100);
      const inputs = batch.map(({ crop_id, district, observations }) => ({ crop_id, district, observations }));
      let runs;
      try {
        const res = await fetch(new URL('/api/ai/demand-forecast', serviceUrl), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ groups: inputs }),
          signal: AbortSignal.timeout(12000),
          redirect: 'error',
        });
        if (!res.ok) throw new Error('Forecast request failed');
        ({ runs } = await res.json());
        if (!Array.isArray(runs) || runs.length !== batch.length) throw new Error('Incomplete forecast results');
      } catch (cause) {
        throw Object.assign(new Error('Unable to generate forecasts. Check that the AI service is running and up to date.', { cause }), { code: 'FORECAST_SERVICE_UNAVAILABLE' });
      }

      for (const [index, run] of runs.entries()) {
        const group = batch[index];
        if (run.crop_id !== group.crop_id || run.district !== group.district ||
            !['available', 'stale', 'insufficient_data'].includes(run.status)) {
          throw Object.assign(new Error('The AI service returned an invalid forecast.'), { code: 'FORECAST_SERVICE_UNAVAILABLE' });
        }
        summary[run.status]++;
        // A single observation has no separate training and evaluation dates.
        if (!run.input_from) continue;
        const references = group.version_references.slice(group.observations.findIndex((row) => row.date === run.input_from)).flat(2).sort();
        const sourceHash = createHash('sha256').update(JSON.stringify(references)).digest('hex');
        const { rowCount } = await client.query(`
          INSERT INTO forecast_runs (
            crop_id, district, method, model_version, input_from, input_until,
            training_from, training_until, evaluation_from, evaluation_until,
            input_version_references, series, model_mae_kg, baseline_mae_kg, explanation, status
          )
          SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13, $14, $15, $16
          WHERE NOT EXISTS (
            SELECT 1 FROM forecast_runs
             WHERE crop_id = $1 AND district = $2 AND model_version = $4 AND NOT sample_data
               AND input_version_references = $11::jsonb AND status = $16
               AND (generated_at AT TIME ZONE 'Asia/Colombo')::date = $17::date
          )
        `, [group.crop_id, group.district, run.method, run.model_version, run.input_from, run.input_until,
          run.training_from, run.training_until, run.evaluation_from, run.evaluation_until,
          JSON.stringify([{ sha256: sourceHash, observation_ids: references }]), JSON.stringify(run.series),
          run.model_mae_kg ?? null, run.baseline_mae_kg ?? null, run.explanation, run.status, today]);
        summary.saved += rowCount;
      }
    }
    await client.query('COMMIT');
    return summary;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
