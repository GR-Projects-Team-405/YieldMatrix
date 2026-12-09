import { createHash } from 'node:crypto';
import pool from '../config/db.js';

export function sharedAuthRateLimit(group, limit) {
  return async function limitAuthRequest(req, res, next) {
    const ip = req.ip || 'unknown';
    const identity = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 254) : '';
    const digest = (parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
    const keys = [digest([group, ip, 'all'])];
    if (identity) keys.push(digest([group, ip, 'email', identity]));

    try {
      const { rows } = await pool.query(`
        INSERT INTO auth_rate_limits (key, attempts, expires_at)
        SELECT key, 1, now() + interval '15 minutes' FROM unnest($1::text[]) AS t(key) ORDER BY key
        ON CONFLICT (key) DO UPDATE SET
          attempts = CASE WHEN auth_rate_limits.expires_at <= now() THEN 1 ELSE LEAST(auth_rate_limits.attempts + 1, 1000) END,
          expires_at = CASE WHEN auth_rate_limits.expires_at <= now() THEN EXCLUDED.expires_at ELSE auth_rate_limits.expires_at END
        RETURNING key, attempts, CEIL(EXTRACT(EPOCH FROM expires_at - now())) AS retry_after
      `, [keys]);
      const blocked = rows.find((row) => row.attempts > (row.key === keys[0] && identity ? limit * 6 : limit));
      if (blocked) {
        res.set('Retry-After', String(Math.max(1, Number(blocked.retry_after))));
        return res.status(429).json({ error: 'Too many attempts. Try again later.', requestId: req.requestId });
      }
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
