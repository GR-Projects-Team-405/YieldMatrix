import pool from '../../config/db.js';
// YM26 · Shermi Weerasinghe · Admin operations
export async function getStatus(req, res, next) {
  try {
    // Parameterised, caller-scoped example; this query runs only when /status is requested.
    const { rows } = await pool.query('SELECT id, name, role FROM users WHERE id = $1 AND role = $2 AND approval_status = $3', [req.user.id, req.user.role, 'approved']);
    if (!rows[0]) return res.status(403).json({ error: 'Account is not approved', requestId: req.requestId });
    return res.json({ module: 'YM26', status: 'ready', user: rows[0], requestId: req.requestId });
  } catch (error) { next(error); }
}

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function listOperations(req, res, next) {
  try {
    const [orders, vehicles, incidents, disputes] = await Promise.all([
      pool.query(`SELECT o.id, o.destination, o.destination_district, o.delivery_date::text, o.status,
        u.name AS buyer_name, t.id AS trip_id, t.status AS trip_status, driver.name AS driver_name,
        (SELECT COALESCE(SUM(a.committed_kg), 0) FROM allocations a WHERE a.order_id = o.id) AS load_kg
        FROM orders o JOIN users u ON u.id = o.buyer_id
        LEFT JOIN LATERAL (SELECT id, status, driver_id FROM trips WHERE order_id = o.id AND status <> 'cancelled' ORDER BY created_at DESC LIMIT 1) t ON true
        LEFT JOIN users driver ON driver.id = t.driver_id
        WHERE o.status <> 'draft' ORDER BY (o.status = 'confirmed') DESC, o.created_at DESC, o.id DESC LIMIT 100`),
      pool.query(`SELECT v.id, v.registration, v.capacity_kg, u.name AS driver_name
        FROM vehicles v JOIN users u ON u.id = v.driver_id
        WHERE v.availability = 'available' AND u.role = 'driver' AND u.approval_status = 'approved'
        ORDER BY u.name, v.registration`),
      pool.query(`SELECT i.id, i.trip_id, i.status, i.description, i.created_at
        FROM incidents i ORDER BY i.created_at DESC LIMIT 50`),
      pool.query(`SELECT d.id, d.reason, d.status, d.disputed_kg, a.held_cents
        FROM disputes d JOIN allocations a ON a.id = d.allocation_id
        ORDER BY (d.status <> 'resolved') DESC, d.created_at DESC LIMIT 50`),
    ]);
    return res.json({ orders: orders.rows, vehicles: vehicles.rows, incidents: incidents.rows, disputes: disputes.rows, requestId: req.requestId });
  } catch (error) { return next(error); }
}

export async function assignDispatch(req, res, next) {
  const { orderId } = req.params;
  const { vehicleId, scheduledStart, scheduledEnd } = req.body ?? {};
  const start = typeof scheduledStart === 'string' ? Date.parse(scheduledStart) : NaN;
  const end = typeof scheduledEnd === 'string' ? Date.parse(scheduledEnd) : NaN;
  if (!uuid.test(orderId) || typeof vehicleId !== 'string' || !uuid.test(vehicleId) ||
      !Number.isFinite(start) || !Number.isFinite(end) || end <= start || end <= Date.now()) {
    return res.status(422).json({ error: 'Select a vehicle and a valid time window ending in the future.', requestId: req.requestId });
  }

  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const fail = async (status, error) => {
      await client.query('ROLLBACK');
      return res.status(status).json({ error, requestId: req.requestId });
    };
    const { rows: [order] } = await client.query('SELECT status FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
    if (!order) return await fail(404, 'Order not found.');
    if (order.status !== 'confirmed') return await fail(409, 'Only confirmed orders can be dispatched.');

    const { rows: [vehicle] } = await client.query(`SELECT v.id, v.driver_id, v.capacity_kg, v.availability
      FROM vehicles v JOIN users u ON u.id = v.driver_id
      WHERE v.id = $1 AND u.role = 'driver' AND u.approval_status = 'approved' FOR UPDATE OF v, u`, [vehicleId]);
    if (!vehicle || vehicle.availability !== 'available') return await fail(409, 'The selected vehicle or driver is unavailable.');
    const { rows: busy } = await client.query(`SELECT 1 FROM trips WHERE driver_id = $1 AND status IN ('assigned','in_progress') LIMIT 1`, [vehicle.driver_id]);
    if (busy.length) return await fail(409, 'This driver already has an active trip.');
    const { rows: [total] } = await client.query(`SELECT COALESCE(SUM(committed_kg), 0) AS load
      FROM allocations WHERE order_id = $1 AND status = 'committed'`, [orderId]);
    if (Number(total.load) <= 0 || Number(total.load) > Number(vehicle.capacity_kg)) {
      return await fail(409, 'Select a vehicle that can carry the committed load.');
    }

    const { rows: [trip] } = await client.query(`INSERT INTO trips
      (order_id, driver_id, vehicle_id, assigned_by, scheduled_start, scheduled_end, capacity_kg, planned_load_kg, routing_method, operation_key)
      VALUES ($1::uuid,$2,$3,$4,$5,$6,$7,$8,'manual','ym26:dispatch:' || $1::uuid::text) RETURNING id, status`,
    [orderId, vehicle.driver_id, vehicle.id, req.user.id, new Date(start), new Date(end), vehicle.capacity_kg, total.load]);
    await client.query(`INSERT INTO trip_stops (trip_id, order_id, allocation_id, sequence, scheduled_at)
      SELECT $1, order_id, id, ROW_NUMBER() OVER (ORDER BY created_at, id), $3
      FROM allocations WHERE order_id = $2 AND status = 'committed'`, [trip.id, orderId, new Date(start)]);
    await client.query("UPDATE orders SET status = 'in_fulfilment', updated_at = now() WHERE id = $1", [orderId]);
    await client.query("UPDATE vehicles SET availability = 'on_trip' WHERE id = $1", [vehicle.id]);
    await client.query(`INSERT INTO audit_logs (actor_id, action, target_type, target_id, request_id, safe_changes)
      VALUES ($1,'trip.assigned','trip',$2,$3,$4::jsonb)`,
    [req.user.id, trip.id, req.requestId, JSON.stringify({ orderId, vehicleId })]);
    await client.query('COMMIT');
    return res.status(201).json({ trip, requestId: req.requestId });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    if (error.code === '23505') return res.status(409).json({ error: 'This order already has a dispatch.', requestId: req.requestId });
    return next(error);
  } finally {
    client?.release();
  }
}

export async function resolveIncident(req, res, next) {
  const { incidentId } = req.params;
  const resolution = typeof req.body?.resolution === 'string' ? req.body.resolution.trim() : '';
  if (!uuid.test(incidentId) || resolution.length < 3 || resolution.length > 1000) {
    return res.status(422).json({ error: 'Enter an incident resolution of 3 to 1000 characters.', requestId: req.requestId });
  }
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    await client.query("UPDATE incidents SET status = 'under_review' WHERE id = $1 AND status = 'open'", [incidentId]);
    const result = await client.query(`WITH resolved AS (
      UPDATE incidents SET status = 'resolved', resolution = $2, resolved_by = $3, resolved_at = now()
      WHERE id = $1 AND status = 'under_review' RETURNING id, status
    ), audit AS (
      INSERT INTO audit_logs (actor_id, action, target_type, target_id, reason, request_id)
      SELECT $3, 'incident.resolved', 'incident', id, $2, $4 FROM resolved
    ) SELECT id, status FROM resolved`, [incidentId, resolution, req.user.id, req.requestId]);
    await client.query('COMMIT');
    if (!result.rows[0]) return res.status(409).json({ error: 'Incident is missing or already resolved.', requestId: req.requestId });
    return res.json({ incident: result.rows[0], requestId: req.requestId });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    return next(error);
  } finally { client?.release(); }
}
