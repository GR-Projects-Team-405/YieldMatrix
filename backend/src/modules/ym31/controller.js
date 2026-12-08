import pool from '../../config/db.js';
// YM31 · Ashen Lakmal · Help
export async function getStatus(req, res, next) {
  try {
    // Parameterised, caller-scoped example; this query runs only when /status is requested.
    const { rows } = await pool.query('SELECT id, name, role FROM users WHERE id = $1 AND role = $2 AND approval_status = $3', [req.user.id, req.user.role, 'approved']);
    if (!rows[0]) return res.status(403).json({ error: 'Account is not approved', requestId: req.requestId });
    return res.json({ module: 'YM31', status: 'ready', emailConfigured: emailConfigured(), requestId: req.requestId });
  } catch (error) { next(error); }
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fields = 'id, subject, category, message, status, response, email_status, version, created_at, updated_at';
function emailConfigured() {
  return Boolean(process.env.SUPPORT_RESEND_API_KEY && process.env.SUPPORT_EMAIL_FROM && process.env.SUPPORT_EMAIL_TO);
}
function handleError(error, req, res, next) {
  if (error.code === '42P01') return res.status(503).json({ error: 'Support storage is not configured yet. Please contact the platform administrator.', requestId: req.requestId });
  return next(error);
}

async function notifySupport(ticket) {
  let status = 'not_configured';
  if (emailConfigured()) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(8000),
        headers: { Authorization: `Bearer ${process.env.SUPPORT_RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `support-request/${ticket.id}` },
        body: JSON.stringify({
          from: process.env.SUPPORT_EMAIL_FROM, to: [process.env.SUPPORT_EMAIL_TO],
          reply_to: ticket.requester_email,
          subject: `[YieldMatrix Support ${ticket.id.slice(0, 8)}] ${ticket.subject}`,
          text: `Reference: ${ticket.id}\nFrom: ${ticket.requester_name} (${ticket.requester_role})\nEmail: ${ticket.requester_email}\nCategory: ${ticket.category}\n\n${ticket.message}\n\nReview and respond in the administrator Help & support inbox.`,
        }),
      });
      const data = await response.json();
      status = response.ok && typeof data.id === 'string' ? 'accepted' : 'failed';
    } catch { status = 'failed'; }
  }
  await pool.query('UPDATE support_requests SET email_status = $1 WHERE id = $2', [status, ticket.id]);
  return status;
}

export async function createRequest(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !['subject', 'category', 'message', 'requestKey'].includes(key))) {
    return res.status(422).json({ error: 'Invalid support request.' });
  }
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (subject.length < 5 || subject.length > 120 || /[\r\n\x00-\x1f]/.test(subject) || message.length < 20 || message.length > 4000 || !['account', 'workspace', 'payments', 'other'].includes(body.category) || typeof body.requestKey !== 'string' || !uuid.test(body.requestKey)) {
    return res.status(422).json({ error: 'Enter a subject of 5–120 characters, a valid topic and details of 20–4000 characters.' });
  }
  let client;
  let ticket;
  let replay = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`support:${req.user.id}`]);
    const existing = await client.query('SELECT * FROM support_requests WHERE user_id = $1 AND request_key = $2', [req.user.id, body.requestKey]);
    if (existing.rows[0]) {
      ticket = existing.rows[0];
      if (ticket.subject !== subject || ticket.message !== message || ticket.category !== body.category) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'This submission reference was already used. Refresh your request history before submitting a different issue.' });
      }
      replay = true;
    } else {
      const account = await client.query("SELECT name, email, role FROM users WHERE id = $1 AND role = $2 AND approval_status = 'approved'", [req.user.id, req.user.role]);
      if (!account.rows[0]) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'An approved account is required to submit support requests.' }); }
      const count = await client.query("SELECT count(*)::int AS total FROM support_requests WHERE user_id = $1 AND created_at > now() - interval '1 hour'", [req.user.id]);
      if (count.rows[0].total >= 5) { await client.query('ROLLBACK'); res.set('Retry-After', '3600'); return res.status(429).json({ error: 'You can submit up to five requests per hour. Please try again later.' }); }
      const user = account.rows[0];
      const result = await client.query(`INSERT INTO support_requests (user_id, request_key, requester_name, requester_email, requester_role, subject, category, message, email_attempted_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now()) RETURNING *`, [req.user.id, body.requestKey, user.name, user.email, user.role, subject, body.category, message]);
      ticket = result.rows[0];
    }
    await client.query('COMMIT');
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    return handleError(error, req, res, next);
  } finally { client?.release(); }
  if (!replay) {
    try { ticket.email_status = await notifySupport(ticket); }
    catch { /* The saved request remains accessible even if email status persistence fails. */ }
  }
  return res.status(replay ? 200 : 201).json({ request: { id: ticket.id, status: ticket.status, email_status: ticket.email_status }, requestId: req.requestId });
}

export async function listRequests(req, res, next) {
  const all = req.query.scope === 'all';
  if (all && req.user.role !== 'admin') return res.status(403).json({ error: 'Administrator access required.' });
  const page = Number(req.query.page ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 10000) return res.status(422).json({ error: 'Invalid page.' });
  try {
    const where = all ? '' : 'WHERE user_id = $1';
    const args = all ? [] : [req.user.id];
    const result = await pool.query(`SELECT ${fields}${all ? ', requester_name, requester_email, requester_role' : ''} FROM support_requests ${where} ORDER BY created_at DESC, id DESC LIMIT 21 OFFSET $${args.length + 1}`, [...args, (page - 1) * 20]);
    return res.json({ requests: result.rows.slice(0, 20), hasMore: result.rows.length > 20, emailConfigured: emailConfigured(), requestId: req.requestId });
  } catch (error) { return handleError(error, req, res, next); }
}

export async function updateRequest(req, res, next) {
  const { status, response, version } = req.body ?? {};
  if (!uuid.test(req.params.id) || !['open', 'in_progress', 'resolved'].includes(status) || typeof response !== 'string' || response.trim().length > 4000 || (status === 'resolved' && !response.trim()) || !Number.isInteger(version) || version < 1) {
    return res.status(422).json({ error: 'Choose a valid status and include a response when resolving a request (maximum 4000 characters).' });
  }
  try {
    const result = await pool.query(`UPDATE support_requests SET status = $1, response = $2, responded_by = $3, updated_at = now(), version = version + 1 WHERE id = $4 AND version = $5 RETURNING ${fields}`, [status, response.trim(), req.user.id, req.params.id, version]);
    if (!result.rows[0]) return res.status(409).json({ error: 'This request changed or is no longer available. Refresh before saving.' });
    return res.json({ request: result.rows[0], requestId: req.requestId });
  } catch (error) { return handleError(error, req, res, next); }
}

export async function retryEmail(req, res, next) {
  if (!uuid.test(req.params.id)) return res.status(422).json({ error: 'Invalid request reference.' });
  if (!emailConfigured()) return res.status(503).json({ error: 'Configure the support email environment variables and restart the backend first.' });
  try {
    const result = await pool.query(`UPDATE support_requests SET email_status = 'pending', email_attempted_at = now()
      WHERE id = $1 AND (email_status IN ('failed','not_configured') OR (email_status = 'pending' AND email_attempted_at < now() - interval '2 minutes'))
      AND (email_attempted_at IS NULL OR email_attempted_at < now() - interval '1 minute') RETURNING *`, [req.params.id]);
    if (!result.rows[0]) return res.status(409).json({ error: 'Email was already accepted, is being sent, or was recently attempted. Refresh and wait before retrying.' });
    const status = await notifySupport(result.rows[0]);
    return res.json({ email_status: status, requestId: req.requestId });
  } catch (error) { return handleError(error, req, res, next); }
}
