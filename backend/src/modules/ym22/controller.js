import pool from '../../config/db.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const tripSelect = `
  SELECT t.id,
         'YM ' || left(upper(replace(t.id::text, '-', '')), 4) AS reference,
         'YM ' || left(upper(replace(t.order_id::text, '-', '')), 4) AS order_reference,
         o.destination, o.destination_district, o.delivery_date,
         o.destination_latitude, o.destination_longitude,
         buyer.name AS buyer_name, buyer.phone AS buyer_phone, buyer.district AS buyer_district,
         t.scheduled_start, t.scheduled_end, t.routing_method, t.route_notes, t.created_at AS assigned_at,
         t.capacity_kg, t.planned_load_kg, t.status,
         v.registration || ' · ' || v.vehicle_type AS vehicle,
         COALESCE((
           SELECT json_agg(json_build_object(
             'id', ts.id, 'sequence', ts.sequence, 'farmer', u.name, 'farm', f.name,
             'district', f.district, 'address', f.pickup_address, 'latitude', f.latitude, 'longitude', f.longitude,
             'phone', u.phone, 'crop', c.name, 'grade', g.name,
             'allocationReference', 'AL ' || left(upper(replace(a.id::text, '-', '')), 4) || '-' || lpad(ts.sequence::text, 2, '0'),
             'scheduledAt', ts.scheduled_at, 'status', ts.status, 'quantityKg', a.agreed_kg,
             'actualKg', a.picked_up_kg, 'actualCompletedAt', ts.completed_at
           ) ORDER BY ts.sequence)
           FROM trip_stops ts
           JOIN allocations a ON a.id = ts.allocation_id AND a.order_id = ts.order_id
           JOIN harvest_batches hb ON hb.id = a.batch_id AND hb.farmer_id = a.farmer_id
           JOIN farms f ON f.id = hb.farm_id AND f.farmer_id = hb.farmer_id
           JOIN users u ON u.id = a.farmer_id
           JOIN crops c ON c.id = hb.crop_id
           JOIN grades g ON g.id = hb.grade_id
           WHERE ts.trip_id = t.id AND ts.order_id = t.order_id
         ), '[]'::json) AS stops
         , COALESCE((
           SELECT json_agg(json_build_object('type', ce.event_type, 'occurredAt', ce.occurred_at, 'actor', actor.name, 'quantityKg', ce.quantity_kg) ORDER BY ce.occurred_at)
           FROM custody_events ce JOIN users actor ON actor.id = ce.actor_id WHERE ce.trip_id = t.id
         ), '[]'::json) AS progress_events
    FROM trips t
    JOIN orders o ON o.id = t.order_id
    JOIN vehicles v ON v.id = t.vehicle_id AND v.driver_id = t.driver_id
    JOIN users buyer ON buyer.id = o.buyer_id
   WHERE t.driver_id = $1 AND t.status <> 'cancelled'
`;

function mapTrip(row) {
  const stops = row.stops.map((stop) => ({
    ...stop,
    quantityKg: Number(stop.quantityKg),
    actualKg: Number(stop.actualKg || 0),
    latitude: stop.latitude == null ? null : Number(stop.latitude),
    longitude: stop.longitude == null ? null : Number(stop.longitude),
  }));
  const destinationPoint = { latitude: row.destination_latitude == null ? null : Number(row.destination_latitude), longitude: row.destination_longitude == null ? null : Number(row.destination_longitude) };
  const distanceKm = (from, to) => {
    const radians = (degrees) => degrees * Math.PI / 180;
    const dLat = radians(to.latitude - from.latitude);
    const dLon = radians(to.longitude - from.longitude);
    const value = Math.sin(dLat / 2) ** 2 + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
  };
  // The database has no driver-base coordinates, so a complete route distance cannot be claimed.
  const plannedDistanceKm = null;
  const routeLegs = [];
  if (stops.length) {
    routeLegs.push({sequence:1,from:'Driver base (location not recorded)',to:stops[0].farm,distanceKm:null,durationMinutes:null,arriveAt:stops[0].scheduledAt,approximate:false});
    for (let index=1; index<stops.length; index+=1) {
      const from=stops[index-1];
      const to=stops[index];
      const hasCoordinates=from.latitude!=null&&from.longitude!=null&&to.latitude!=null&&to.longitude!=null;
      const legDistance=hasCoordinates?Math.round(distanceKm(from,to)*10)/10:null;
      routeLegs.push({sequence:routeLegs.length+1,from:from.farm,to:to.farm,distanceKm:legDistance,durationMinutes:null,arriveAt:to.scheduledAt,approximate:legDistance!=null});
    }
    const last=stops[stops.length-1];
    const hasDestinationRoute=last.latitude!=null&&last.longitude!=null&&destinationPoint.latitude!=null&&destinationPoint.longitude!=null;
    const destinationDistance=hasDestinationRoute?Math.round(distanceKm(last,destinationPoint)*10)/10:null;
    routeLegs.push({sequence:routeLegs.length+1,from:last.farm,to:row.destination,distanceKm:destinationDistance,durationMinutes:null,arriveAt:row.scheduled_end,approximate:destinationDistance!=null});
  }
  return {
    id: row.id,
    reference: row.reference,
    orderReference: row.order_reference,
    destination: row.destination,
    destinationDistrict: row.destination_district,
    buyerName: row.buyer_name,
    buyerPhone: row.buyer_phone,
    buyerDistrict: row.buyer_district,
    deliveryDate: row.delivery_date,
    destinationLatitude: row.destination_latitude == null ? null : Number(row.destination_latitude),
    destinationLongitude: row.destination_longitude == null ? null : Number(row.destination_longitude),
    scheduledStart: row.scheduled_start,
    scheduledEnd: row.scheduled_end,
    routingMethod: row.routing_method,
    routeNotes: row.route_notes,
    assignedAt: row.assigned_at,
    capacityKg: Number(row.capacity_kg),
    plannedLoadKg: Number(row.planned_load_kg),
    status: row.status,
    vehicle: row.vehicle,
    plannedDistanceKm,
    plannedDistanceIsApproximate: false,
    startLocation: 'Driver base not recorded',
    startLatitude: null,
    startLongitude: null,
    estimatedDriveMinutes: null,
    routeLegs,
    beforeYouGo: [
      ...(stops.length ? ['Driver base location is not recorded; the first-leg distance is unavailable.'] : []),
      ...stops.filter((stop)=>stop.latitude==null||stop.longitude==null).map((stop)=>`${stop.farm} has no saved coordinates. Confirm its address with the farm contact.`),
    ],
    sampleWeather: null,
    progressEvents: row.progress_events,
    stops,
  };
}

async function requireApprovedDriver(req, res) {
  const { rows } = await pool.query("SELECT id FROM users WHERE id = $1 AND role = 'driver' AND approval_status = 'approved'", [req.user.id]);
  if (rows[0]) return true;
  res.status(403).json({ error: 'Driver account is not approved', requestId: req.requestId });
  return false;
}

export async function getAssignedTrips(req, res, next) {
  try {
    if (!(await requireApprovedDriver(req, res))) return;
    const { rows } = await pool.query(`${tripSelect} ORDER BY t.scheduled_start ASC`, [req.user.id]);
    return res.json({ trips: rows.map(mapTrip), requestId: req.requestId, demo: Boolean(req.user.demo) });
  } catch (error) { next(error); }
}

export async function getAssignedTrip(req, res, next) {
  try {
    if (!(await requireApprovedDriver(req, res))) return;
    if (!UUID_RE.test(req.params.tripId)) return res.status(400).json({ error: 'Invalid trip id', requestId: req.requestId });
    const { rows } = await pool.query(`${tripSelect} AND t.id = $2`, [req.user.id, req.params.tripId]);
    if (!rows[0]) return res.status(404).json({ error: 'Assigned trip not found', requestId: req.requestId });
    return res.json({ trip: mapTrip(rows[0]), requestId: req.requestId, demo: Boolean(req.user.demo) });
  } catch (error) { next(error); }
}
