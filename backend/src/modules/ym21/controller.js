import pool from '../../config/db.js';
// YM21 · Rashmika Ravihara · Driver overview & vehicle
export async function getStatus(req, res, next) {
  try {
    // Parameterised, caller-scoped example; this query runs only when /status is requested.
    const { rows } = await pool.query('SELECT id, name, role FROM users WHERE id = $1 AND role = $2 AND approval_status = $3', [req.user.id, req.user.role, 'approved']);
    if (!rows[0]) return res.status(403).json({ error: 'Account is not approved', requestId: req.requestId });
    return res.json({ module: 'YM21', status: 'ready', user: rows[0], requestId: req.requestId });
  } catch (error) { next(error); }
}

export async function getDriverOverview(req, res, next) {
  try {
    const [vehicles, trips] = await Promise.all([
      pool.query('SELECT id, registration, vehicle_type, capacity_kg, availability FROM vehicles WHERE driver_id = $1 ORDER BY registration', [req.user.id]),
      pool.query(`SELECT t.id, t.status, t.scheduled_start, o.destination
        FROM trips t JOIN orders o ON o.id = t.order_id
        WHERE t.driver_id = $1 AND t.status IN ('assigned','in_progress') ORDER BY t.scheduled_start LIMIT 12`, [req.user.id]),
    ]);
    return res.json({ vehicles: vehicles.rows, trips: trips.rows, requestId: req.requestId });
  } catch (error) { return next(error); }
}

export async function updateVehicle(req, res, next) {
  const { id } = req.params;
  const { availability, capacityKg } = req.body ?? {};
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ||
      !['available', 'unavailable'].includes(availability) ||
      !/^\d{1,9}(?:\.\d{1,3})?$/.test(String(capacityKg)) || Number(capacityKg) <= 0) {
    return res.status(422).json({ error: 'Enter a positive capacity and valid availability.', requestId: req.requestId });
  }
  try {
    const { rows: [vehicle] } = await pool.query(`UPDATE vehicles SET availability = $1, capacity_kg = $2
      WHERE id = $3 AND driver_id = $4 AND availability <> 'on_trip'
      RETURNING id, registration, vehicle_type, capacity_kg, availability`, [availability, capacityKg, id, req.user.id]);
    if (!vehicle) return res.status(409).json({ error: 'Vehicle is unavailable for editing.', requestId: req.requestId });
    return res.json({ vehicle, requestId: req.requestId });
  } catch (error) { return next(error); }
}
