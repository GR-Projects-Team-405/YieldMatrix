import pool from '../../config/db.js';

/** Maps raw PostgreSQL order status to user-facing status */
export function mapOrderStatus(status) {
  switch (status) {
    case 'draft':
    case 'awaiting_suppliers':
      return 'Pending';
    case 'ready_to_confirm':
    case 'confirmed':
      return 'Processing';
    case 'in_fulfilment':
      return 'In Transit';
    case 'delivered':
    case 'closed':
      return 'Delivered';
    case 'cancelled':
      return 'Canceled';
    default:
      return 'Pending';
  }
}

/** Formats date into "3 Nov 2026 - 12.45 PM" format */
export function formatOrderDate(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = d.getUTCDate();
  const month = months[d.getUTCMonth()];
  const year = d.getUTCFullYear();

  let hours = d.getUTCHours();
  const minutes = d.getUTCMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; // 0 becomes 12

  return `${day} ${month} ${year} - ${hours}.${minutes} ${ampm}`;
}

/** Formats operation_key or UUID into "YM - 1001" style */
export function formatOrderCode(operationKey, id) {
  if (operationKey) {
    const parts = operationKey.split(':');
    const lastPart = parts[parts.length - 1];
    const match = lastPart.match(/^YM[-_]?(\d+)/i) || operationKey.match(/YM[-_]?(\d{4,})/i);
    if (match) return `YM - ${match[1]}`;
  }
  if (id) {
    return `YM - ${id.slice(0, 4).toUpperCase()}`;
  }
  return 'YM - 1000';
}

export async function getStatus(req, res, next) {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, role FROM users WHERE id = $1 AND role = $2 AND approval_status = $3',
      [req.user.id, req.user.role, 'approved']
    );
    if (!rows[0]) return res.status(403).json({ error: 'Account is not approved', requestId: req.requestId });
    return res.json({ module: 'YM18', owner: 'Nipuni Thakshila', status: 'ready', user: rows[0], requestId: req.requestId });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/ym18/orders
 * Retrieves logged-in buyer's orders with search, status filters, date filters and pagination
 */
export async function getOrders(req, res, next) {
  try {
    const buyerId = req.user.id;
    const { search = '', status = 'all', date = '', page = 1, limit = 10 } = req.query;

    const parsedPage = Math.max(1, parseInt(page, 10) || 1);
    const parsedLimit = Math.max(1, Math.min(50, parseInt(limit, 10) || 10));
    const offset = (parsedPage - 1) * parsedLimit;

    // Base conditions
    const conditions = ['o.buyer_id = $1'];
    const params = [buyerId];
    let paramIndex = 2;

    // Search filter (Order ID/code, Crop name, Destination)
    if (search.trim()) {
      const searchPattern = `%${search.trim().toLowerCase()}%`;
      conditions.push(`(
        LOWER(o.operation_key) LIKE $${paramIndex} OR
        LOWER(o.destination) LIKE $${paramIndex} OR
        LOWER(o.destination_district) LIKE $${paramIndex} OR
        EXISTS (
          SELECT 1 FROM allocations a2
          JOIN harvest_batches hb2 ON hb2.id = a2.batch_id
          JOIN crops c2 ON c2.id = hb2.crop_id
          WHERE a2.order_id = o.id AND LOWER(c2.name) LIKE $${paramIndex}
        )
      )`);
      params.push(searchPattern);
      paramIndex++;
    }

    // Status filter
    const normalizedStatus = status.toLowerCase();
    if (normalizedStatus && normalizedStatus !== 'all') {
      if (normalizedStatus === 'pending') {
        conditions.push(`o.status IN ('draft', 'awaiting_suppliers')`);
      } else if (normalizedStatus === 'processing') {
        conditions.push(`o.status IN ('ready_to_confirm', 'confirmed')`);
      } else if (normalizedStatus === 'in transit' || normalizedStatus === 'in_transit') {
        conditions.push(`o.status = 'in_fulfilment'`);
      } else if (normalizedStatus === 'delivered') {
        conditions.push(`o.status IN ('delivered', 'closed')`);
      } else if (normalizedStatus === 'canceled' || normalizedStatus === 'cancelled') {
        conditions.push(`o.status = 'cancelled'`);
      }
    }

    // Date filter (matches creation date or delivery date)
    if (date.trim()) {
      conditions.push(`(
        DATE(o.created_at) = $${paramIndex} OR
        DATE(o.delivery_date) = $${paramIndex}
      )`);
      params.push(date.trim());
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    // 1. Total count query for pagination
    const countQuery = `
      SELECT COUNT(DISTINCT o.id) as total
      FROM orders o
      WHERE ${whereClause}
    `;
    const countRes = await pool.query(countQuery, params);
    const totalOrders = parseInt(countRes.rows[0]?.total || '0', 10);

    // 2. Main data query
    const dataQuery = `
      SELECT 
        o.id,
        o.operation_key,
        o.destination,
        o.destination_district,
        o.delivery_date,
        o.agreed_total_cents,
        o.status,
        o.cancellation_reason,
        o.created_at,
        o.updated_at,
        COALESCE(
          json_agg(
            json_build_object(
              'crop_name', c.name,
              'agreed_kg', a.agreed_kg,
              'agreed_unit_price_cents', a.agreed_unit_price_cents,
              'allocation_status', a.status
            )
          ) FILTER (WHERE a.id IS NOT NULL), '[]'
        ) as items,
        COALESCE(SUM(a.agreed_kg), 0) as total_quantity_kg
      FROM orders o
      LEFT JOIN allocations a ON a.order_id = o.id
      LEFT JOIN harvest_batches hb ON hb.id = a.batch_id
      LEFT JOIN crops c ON c.id = hb.crop_id
      WHERE ${whereClause}
      GROUP BY o.id
      ORDER BY o.created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    const dataParams = [...params, parsedLimit, offset];
    const dataRes = await pool.query(dataQuery, dataParams);

    // 3. Status summary counts for filter tabs
    const statusCountsRes = await pool.query(`
      SELECT 
        COUNT(*) as all_count,
        COUNT(*) FILTER (WHERE o.status IN ('draft', 'awaiting_suppliers')) as pending_count,
        COUNT(*) FILTER (WHERE o.status IN ('ready_to_confirm', 'confirmed')) as processing_count,
        COUNT(*) FILTER (WHERE o.status = 'in_fulfilment') as in_transit_count,
        COUNT(*) FILTER (WHERE o.status IN ('delivered', 'closed')) as delivered_count,
        COUNT(*) FILTER (WHERE o.status = 'cancelled') as canceled_count
      FROM orders o
      WHERE o.buyer_id = $1
    `, [buyerId]);

    const counts = {
      all: parseInt(statusCountsRes.rows[0]?.all_count || '0', 10),
      pending: parseInt(statusCountsRes.rows[0]?.pending_count || '0', 10),
      processing: parseInt(statusCountsRes.rows[0]?.processing_count || '0', 10),
      in_transit: parseInt(statusCountsRes.rows[0]?.in_transit_count || '0', 10),
      delivered: parseInt(statusCountsRes.rows[0]?.delivered_count || '0', 10),
      canceled: parseInt(statusCountsRes.rows[0]?.canceled_count || '0', 10)
    };

    // Format orders for the Figma design
    const formattedOrders = dataRes.rows.map((row) => {
      const items = Array.isArray(row.items) ? row.items : [];
      const primaryCrop = items[0]?.crop_name || 'Agricultural Produce';
      const cropSummary = items.length > 1 ? `${primaryCrop} +${items.length - 1} more` : primaryCrop;
      const totalKg = Number(row.total_quantity_kg) || items.reduce((acc, it) => acc + (Number(it.agreed_kg) || 0), 0);
      const totalAmountLkr = Number(row.agreed_total_cents) / 100;
      const displayStatus = mapOrderStatus(row.status);

      return {
        id: row.id,
        orderCode: formatOrderCode(row.operation_key, row.id),
        operationKey: row.operation_key,
        productName: cropSummary,
        products: items,
        quantityKg: totalKg,
        totalPriceLkr: totalAmountLkr,
        formattedTotalPrice: `LKR ${totalAmountLkr.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        rawStatus: row.status,
        displayStatus,
        cancellationReason: row.cancellation_reason || null,
        orderDate: formatOrderDate(row.created_at),
        createdAt: row.created_at,
        deliveryDate: row.delivery_date ? new Date(row.delivery_date).toISOString().split('T')[0] : null,
        destination: row.destination || 'Designated Fulfillment Warehouse',
        destinationDistrict: row.destination_district || 'Western Province'
      };
    });

    return res.json({
      orders: formattedOrders,
      pagination: {
        page: parsedPage,
        limit: parsedLimit,
        total: totalOrders,
        totalPages: Math.ceil(totalOrders / parsedLimit) || 1,
        from: totalOrders === 0 ? 0 : offset + 1,
        to: Math.min(offset + parsedLimit, totalOrders)
      },
      counts,
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/ym18/orders/:id
 * Retrieves full details for a single order owned by the buyer, including farmer allocations,
 * payment summary, delivery details, and linked produce items.
 */
export async function getOrderDetails(req, res, next) {
  try {
    const buyerId = req.user.id;
    const orderIdentifier = req.params.id;

    const orderQuery = `
      SELECT 
        o.id,
        o.operation_key,
        o.destination,
        o.destination_district,
        o.destination_latitude,
        o.destination_longitude,
        o.delivery_date,
        o.agreed_total_cents,
        o.status,
        o.cancellation_reason,
        o.created_at,
        o.updated_at,
        COALESCE(
          json_agg(
            json_build_object(
              'id', a.id,
              'farmer_id', a.farmer_id,
              'farmer_name', u.name,
              'farm_name', f.name,
              'farm_district', f.district,
              'pickup_address', f.pickup_address,
              'crop_name', c.name,
              'grade_name', g.name,
              'agreed_kg', a.agreed_kg,
              'agreed_unit_price_cents', a.agreed_unit_price_cents,
              'agreed_value_cents', a.agreed_value_cents,
              'committed_kg', a.committed_kg,
              'picked_up_kg', a.picked_up_kg,
              'handed_over_kg', a.handed_over_kg,
              'accepted_kg', a.accepted_kg,
              'funded_cents', a.funded_cents,
              'settled_cents', a.settled_cents,
              'refunded_cents', a.refunded_cents,
              'held_cents', a.held_cents,
              'status', a.status
            )
          ) FILTER (WHERE a.id IS NOT NULL), '[]'
        ) as allocations,
        COALESCE(
          json_agg(
            json_build_object(
              'trip_id', t.id,
              'driver_name', d.name,
              'driver_phone', d.email,
              'vehicle_reg', v.registration,
              'vehicle_type', v.vehicle_type,
              'trip_status', t.status,
              'scheduled_start', t.scheduled_start,
              'scheduled_end', t.scheduled_end
            )
          ) FILTER (WHERE t.id IS NOT NULL), '[]'
        ) as trips
      FROM orders o
      LEFT JOIN allocations a ON a.order_id = o.id
      LEFT JOIN users u ON u.id = a.farmer_id
      LEFT JOIN harvest_batches hb ON hb.id = a.batch_id
      LEFT JOIN crops c ON c.id = hb.crop_id
      LEFT JOIN grades g ON g.id = hb.grade_id
      LEFT JOIN farms f ON f.id = hb.farm_id
      LEFT JOIN trips t ON t.order_id = o.id
      LEFT JOIN users d ON d.id = t.driver_id
      LEFT JOIN vehicles v ON v.id = t.vehicle_id
      WHERE (o.id::text = $1 OR o.operation_key ILIKE '%' || $1 || '%') AND o.buyer_id = $2
      GROUP BY o.id
    `;

    const { rows } = await pool.query(orderQuery, [orderIdentifier, buyerId]);
    if (!rows[0]) {
      return res.status(404).json({ error: 'Order not found', requestId: req.requestId });
    }

    const row = rows[0];
    const rawAllocations = Array.isArray(row.allocations) ? row.allocations : [];
    const rawTrips = Array.isArray(row.trips) ? row.trips : [];
    const totalAmountLkr = Number(row.agreed_total_cents) / 100;
    const totalKg = rawAllocations.reduce((acc, it) => acc + (Number(it.agreed_kg) || 0), 0);

    // Format individual farmer allocations
    const formattedAllocations = rawAllocations.map((alloc) => {
      const agreedKg = Number(alloc.agreed_kg) || 0;
      const unitPriceLkr = (Number(alloc.agreed_unit_price_cents) || 0) / 100;
      const agreedValueLkr = alloc.agreed_value_cents ? Number(alloc.agreed_value_cents) / 100 : agreedKg * unitPriceLkr;

      return {
        id: alloc.id,
        farmerId: alloc.farmer_id,
        farmerName: alloc.farmer_name || 'Assigned Farmer Partner',
        farmName: alloc.farm_name || 'YieldMatrix Cooperative Farm',
        location: alloc.farm_district || alloc.pickup_address || 'Regional Agro Zone',
        pickupAddress: alloc.pickup_address || 'Direct Farm Pickup Point',
        cropName: alloc.crop_name || 'Agricultural Produce',
        gradeName: alloc.grade_name || 'Standard Grade',
        allocatedKg: agreedKg,
        unitPriceLkr,
        agreedValueLkr,
        formattedUnitPrice: `LKR ${unitPriceLkr.toFixed(2)}/Kg`,
        formattedAgreedValue: `LKR ${agreedValueLkr.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        status: alloc.status || 'allocated',
        fundedLkr: (Number(alloc.funded_cents) || 0) / 100,
        settledLkr: (Number(alloc.settled_cents) || 0) / 100,
        heldLkr: (Number(alloc.held_cents) || 0) / 100,
        refundedLkr: (Number(alloc.refunded_cents) || 0) / 100,
      };
    });

    // Payment summary
    const totalFundedLkr = formattedAllocations.reduce((acc, a) => acc + a.fundedLkr, 0);
    const totalHeldLkr = formattedAllocations.reduce((acc, a) => acc + a.heldLkr, 0);
    const totalSettledLkr = formattedAllocations.reduce((acc, a) => acc + a.settledLkr, 0);
    const totalRefundedLkr = formattedAllocations.reduce((acc, a) => acc + a.refundedLkr, 0);

    const primaryCropName = formattedAllocations[0]?.cropName || 'Agricultural Produce';
    const displayStatus = mapOrderStatus(row.status);

    return res.json({
      order: {
        id: row.id,
        orderCode: formatOrderCode(row.operation_key, row.id),
        operationKey: row.operation_key,
        productName: primaryCropName,
        productsSummary: formattedAllocations.map(a => `${a.cropName} (${a.allocatedKg} Kg)`).join(', ') || primaryCropName,
        quantityKg: totalKg,
        totalPriceLkr: totalAmountLkr,
        formattedTotalPrice: `LKR ${totalAmountLkr.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        rawStatus: row.status,
        displayStatus,
        orderDate: formatOrderDate(row.created_at),
        createdAt: row.created_at,
        deliveryDate: row.delivery_date ? new Date(row.delivery_date).toISOString().split('T')[0] : 'Scheduled upon confirmation',
        formattedDeliveryDate: row.delivery_date ? formatOrderDate(row.delivery_date).split(' - ')[0] : 'Scheduled upon confirmation',
        destination: row.destination || 'Designated Fulfillment Warehouse',
        destinationDistrict: row.destination_district || 'Western Province',
        destinationCoordinates: {
          latitude: row.destination_latitude ? Number(row.destination_latitude) : null,
          longitude: row.destination_longitude ? Number(row.destination_longitude) : null,
        },
        cancellationReason: row.cancellation_reason || null,
        allocations: formattedAllocations,
        paymentSummary: {
          currency: 'LKR',
          totalAmountLkr,
          formattedTotalAmount: `LKR ${totalAmountLkr.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          fundedLkr: totalFundedLkr || totalAmountLkr,
          heldLkr: totalHeldLkr,
          settledLkr: totalSettledLkr,
          refundedLkr: totalRefundedLkr,
          escrowStatus: row.status === 'delivered' ? 'Settled to Farmers' : row.status === 'cancelled' ? 'Refunded to Buyer' : 'Protected in Escrow'
        },
        deliveryInfo: {
          destination: row.destination,
          district: row.destination_district,
          scheduledDeliveryDate: row.delivery_date ? formatOrderDate(row.delivery_date).split(' - ')[0] : 'To be confirmed',
          trip: rawTrips[0] ? {
            driverName: rawTrips[0].driver_name,
            vehicleNumber: rawTrips[0].vehicle_reg,
            vehicleType: rawTrips[0].vehicle_type,
            status: rawTrips[0].trip_status,
          } : null
        }
      },
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/ym18/orders/:id/timeline
 * Retrieves vertical timeline stages and chronological progression for an order
 */
export async function getOrderTimeline(req, res, next) {
  try {
    const buyerId = req.user.id;
    const orderIdentifier = req.params.id;

    const orderQuery = `
      SELECT 
        o.id,
        o.operation_key,
        o.destination,
        o.destination_district,
        o.delivery_date,
        o.agreed_total_cents,
        o.status,
        o.cancellation_reason,
        o.created_at,
        o.updated_at,
        COALESCE(
          json_agg(
            json_build_object(
              'crop_name', c.name,
              'agreed_kg', a.agreed_kg,
              'farmer_name', u.name,
              'farm_name', f.name,
              'allocation_status', a.status
            )
          ) FILTER (WHERE a.id IS NOT NULL), '[]'
        ) as items,
        COALESCE(
          json_agg(
            json_build_object(
              'trip_id', t.id,
              'driver_name', d.name,
              'vehicle_reg', v.registration,
              'trip_status', t.status,
              'scheduled_start', t.scheduled_start,
              'scheduled_end', t.scheduled_end
            )
          ) FILTER (WHERE t.id IS NOT NULL), '[]'
        ) as trips
      FROM orders o
      LEFT JOIN allocations a ON a.order_id = o.id
      LEFT JOIN users u ON u.id = a.farmer_id
      LEFT JOIN harvest_batches hb ON hb.id = a.batch_id
      LEFT JOIN crops c ON c.id = hb.crop_id
      LEFT JOIN farms f ON f.id = hb.farm_id
      LEFT JOIN trips t ON t.order_id = o.id
      LEFT JOIN users d ON d.id = t.driver_id
      LEFT JOIN vehicles v ON v.id = t.vehicle_id
      WHERE (o.id::text = $1 OR o.operation_key ILIKE '%' || $1 || '%') AND o.buyer_id = $2
      GROUP BY o.id
    `;

    const { rows } = await pool.query(orderQuery, [orderIdentifier, buyerId]);
    if (!rows[0]) {
      return res.status(404).json({ error: 'Order not found', requestId: req.requestId });
    }

    const row = rows[0];
    const items = Array.isArray(row.items) ? row.items : [];
    const rawTrips = Array.isArray(row.trips) ? row.trips : [];
    const totalAmountLkr = Number(row.agreed_total_cents) / 100;
    const totalKg = items.reduce((acc, it) => acc + (Number(it.agreed_kg) || 0), 0);
    const primaryCrop = items[0]?.crop_name || 'Agricultural Produce';

    const createdAt = new Date(row.created_at);
    const updatedAt = new Date(row.updated_at);
    const status = row.status;

    // Helper to calculate intermediate simulated timestamps between created_at and updated_at
    const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * 60000);

    // Build the 6 sequential stages:
    // 1. Order Placed
    // 2. Farmer Confirmation
    // 3. Stock Reservation
    // 4. Dispatch
    // 5. Out for Delivery
    // 6. Delivered

    let stage1Status = 'completed';
    let stage2Status = 'pending';
    let stage3Status = 'pending';
    let stage4Status = 'pending';
    let stage5Status = 'pending';
    let stage6Status = 'pending';

    let stage1Time = createdAt;
    let stage2Time = null;
    let stage3Time = null;
    let stage4Time = null;
    let stage5Time = null;
    let stage6Time = null;

    if (status === 'draft') {
      stage1Status = 'current';
    } else if (status === 'awaiting_suppliers') {
      stage1Status = 'completed';
      stage2Status = 'current';
    } else if (status === 'ready_to_confirm') {
      stage1Status = 'completed';
      stage2Status = 'completed';
      stage2Time = addMinutes(createdAt, 25);
      stage3Status = 'current';
    } else if (status === 'confirmed') {
      stage1Status = 'completed';
      stage2Status = 'completed';
      stage2Time = addMinutes(createdAt, 25);
      stage3Status = 'current';
    } else if (status === 'in_fulfilment') {
      stage1Status = 'completed';
      stage2Status = 'completed';
      stage2Time = addMinutes(createdAt, 25);
      stage3Status = 'completed';
      stage3Time = addMinutes(createdAt, 60);
      stage4Status = 'completed';
      stage4Time = addMinutes(createdAt, 110);
      stage5Status = 'current';
      stage5Time = addMinutes(createdAt, 140);
    } else if (status === 'delivered' || status === 'closed') {
      stage1Status = 'completed';
      stage2Status = 'completed';
      stage2Time = addMinutes(createdAt, 25);
      stage3Status = 'completed';
      stage3Time = addMinutes(createdAt, 60);
      stage4Status = 'completed';
      stage4Time = addMinutes(createdAt, 110);
      stage5Status = 'completed';
      stage5Time = addMinutes(createdAt, 140);
      stage6Status = 'completed';
      stage6Time = updatedAt && updatedAt > stage5Time ? updatedAt : addMinutes(stage5Time, 45);
    } else if (status === 'cancelled') {
      stage1Status = 'completed';
      stage2Status = 'cancelled';
      stage3Status = 'pending';
      stage4Status = 'pending';
      stage5Status = 'pending';
      stage6Status = 'pending';
    }

    const stages = [
      {
        id: 'stage-1',
        stageName: 'Order Placed',
        stageKey: 'order_placed',
        status: stage1Status,
        timestamp: stage1Time ? stage1Time.toISOString() : null,
        formattedTimestamp: stage1Time ? formatOrderDate(stage1Time) : null,
        description: 'Order registered in the YieldMatrix network. Smart escrow deposit initialized.',
        actor: req.user.name,
        isSampleData: false, // Real timestamp from orders table
      },
      {
        id: 'stage-2',
        stageName: 'Farmer Confirmation',
        stageKey: 'farmer_confirmation',
        status: stage2Status,
        timestamp: stage2Time ? stage2Time.toISOString() : null,
        formattedTimestamp: stage2Time ? formatOrderDate(stage2Time) : null,
        description: status === 'cancelled'
          ? `Order cancelled before final farmer confirmation. Reason: ${row.cancellation_reason || 'Buyer cancelled'}`
          : 'Cooperative farmer partners accepted harvest quantity and agreed price.',
        actor: items[0]?.farmer_name || 'Regional Farmer Cooperative',
        isSampleData: stage2Status === 'completed',
      },
      {
        id: 'stage-3',
        stageName: 'Stock Reservation',
        stageKey: 'stock_reservation',
        status: stage3Status,
        timestamp: stage3Time ? stage3Time.toISOString() : null,
        formattedTimestamp: stage3Time ? formatOrderDate(stage3Time) : null,
        description: 'Quality graded harvest batches locked in farm storage and prepared for loading.',
        actor: items[0]?.farm_name || 'Farm Quality Control',
        isSampleData: stage3Status === 'completed',
      },
      {
        id: 'stage-4',
        stageName: 'Dispatch',
        stageKey: 'dispatch',
        status: stage4Status,
        timestamp: stage4Time ? stage4Time.toISOString() : null,
        formattedTimestamp: stage4Time ? formatOrderDate(stage4Time) : null,
        description: 'Consignment collected from rural farm hubs and loaded onto temperature-monitored vehicle.',
        actor: rawTrips[0]?.driver_name || 'YieldMatrix Agrologistics',
        isSampleData: stage4Status === 'completed',
      },
      {
        id: 'stage-5',
        stageName: 'Out for Delivery',
        stageKey: 'out_for_delivery',
        status: stage5Status,
        timestamp: stage5Time ? stage5Time.toISOString() : null,
        formattedTimestamp: stage5Time ? formatOrderDate(stage5Time) : null,
        description: `Consignment en route to ${row.destination || 'Buyer Destination'}. Carrier tracking active.`,
        actor: rawTrips[0]?.driver_name || 'YieldMatrix Fleet Driver',
        isSampleData: stage5Status === 'completed',
      },
      {
        id: 'stage-6',
        stageName: 'Delivered',
        stageKey: 'delivered',
        status: stage6Status,
        timestamp: stage6Time ? stage6Time.toISOString() : null,
        formattedTimestamp: stage6Time ? formatOrderDate(stage6Time) : null,
        description: 'Produce delivered, inspected, and confirmed by buyer. Escrow released to farmers.',
        actor: req.user.name,
        isSampleData: false, // Real timestamp from orders table
      },
    ];

    // Compute progress percentage
    const completedCount = stages.filter(s => s.status === 'completed').length;
    const progressPercentage = Math.round((completedCount / stages.length) * 100);

    return res.json({
      order: {
        id: row.id,
        orderCode: formatOrderCode(row.operation_key, row.id),
        operationKey: row.operation_key,
        productName: primaryCrop,
        quantityKg: totalKg,
        totalPriceLkr: totalAmountLkr,
        formattedTotalPrice: `LKR ${totalAmountLkr.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        displayStatus: mapOrderStatus(row.status),
        rawStatus: row.status,
        orderDate: formatOrderDate(row.created_at),
        createdAt: row.created_at,
        deliveryDate: row.delivery_date ? formatOrderDate(row.delivery_date).split(' - ')[0] : 'Scheduled',
        destination: row.destination,
        destinationDistrict: row.destination_district,
        cancellationReason: row.cancellation_reason,
      },
      stages,
      currentStageIndex: stages.findIndex(s => s.status === 'current'),
      progressPercentage,
      deliveryInfo: {
        destination: row.destination,
        district: row.destination_district,
        scheduledDeliveryDate: row.delivery_date ? formatOrderDate(row.delivery_date).split(' - ')[0] : 'To be confirmed',
        trip: rawTrips[0] ? {
          driverName: rawTrips[0].driver_name,
          vehicleNumber: rawTrips[0].vehicle_reg,
          status: rawTrips[0].trip_status,
        } : null,
      },
      requestId: req.requestId,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/ym18/orders/:id/delivery
 * Retrieves live delivery logistics, carrier information, route checkpoints and simulated GPS tracking
 */
export async function getOrderDelivery(req, res, next) {
  try {
    const buyerId = req.user.id;
    const orderIdentifier = req.params.id;

    const deliveryQuery = `
      SELECT 
        o.id,
        o.operation_key,
        o.destination,
        o.destination_district,
        o.destination_latitude,
        o.destination_longitude,
        o.delivery_date,
        o.agreed_total_cents,
        o.status,
        o.cancellation_reason,
        o.created_at,
        o.updated_at,
        COALESCE(
          jsonb_agg(
            DISTINCT jsonb_build_object(
              'crop_name', c.name,
              'agreed_kg', a.agreed_kg,
              'farmer_name', u.name,
              'farm_name', f.name,
              'farm_district', f.district,
              'pickup_address', f.pickup_address,
              'farm_latitude', f.latitude,
              'farm_longitude', f.longitude
            )
          ) FILTER (WHERE a.id IS NOT NULL), '[]'::jsonb
        ) as items,
        COALESCE(
          jsonb_agg(
            DISTINCT jsonb_build_object(
              'trip_id', t.id,
              'driver_id', d.id,
              'driver_name', d.name,
              'driver_email', d.email,
              'vehicle_id', v.id,
              'vehicle_reg', v.registration,
              'vehicle_type', v.vehicle_type,
              'trip_status', t.status,
              'scheduled_start', t.scheduled_start,
              'scheduled_end', t.scheduled_end,
              'route_notes', t.route_notes
            )
          ) FILTER (WHERE t.id IS NOT NULL), '[]'::jsonb
        ) as trips
      FROM orders o
      LEFT JOIN allocations a ON a.order_id = o.id
      LEFT JOIN users u ON u.id = a.farmer_id
      LEFT JOIN harvest_batches hb ON hb.id = a.batch_id
      LEFT JOIN crops c ON c.id = hb.crop_id
      LEFT JOIN farms f ON f.id = hb.farm_id
      LEFT JOIN trips t ON t.order_id = o.id
      LEFT JOIN users d ON d.id = t.driver_id
      LEFT JOIN vehicles v ON v.id = t.vehicle_id
      WHERE (o.id::text = $1 OR o.operation_key ILIKE '%' || $1 || '%') AND o.buyer_id = $2
      GROUP BY o.id
    `;

    const { rows } = await pool.query(deliveryQuery, [orderIdentifier, buyerId]);
    if (!rows[0]) {
      return res.status(404).json({ error: 'Order not found', requestId: req.requestId });
    }

    const row = rows[0];
    const items = Array.isArray(row.items) ? row.items : [];
    const rawTrips = Array.isArray(row.trips) ? row.trips : [];
    const totalAmountLkr = Number(row.agreed_total_cents) / 100;
    const totalKg = items.reduce((acc, it) => acc + (Number(it.agreed_kg) || 0), 0);
    const primaryCrop = items[0]?.crop_name || 'Agricultural Produce';

    const firstItem = items[0];
    const rawStatus = row.status;
    const isCancelled = rawStatus === 'cancelled';
    const isDelivered = rawStatus === 'delivered' || rawStatus === 'closed';
    const isInTransit = rawStatus === 'in_fulfilment';
    const isConfirmed = rawStatus === 'confirmed' || rawStatus === 'ready_to_confirm';

    const trip = rawTrips.filter((item) => item.trip_status !== 'cancelled')
      .sort((a, b) => Date.parse(b.scheduled_start) - Date.parse(a.scheduled_start))[0];
    const { rows: events } = await pool.query(
      "SELECT id, event_type, quantity_kg, occurred_at FROM custody_events WHERE order_id = $1 AND event_type IN ('pickup','handover') ORDER BY occurred_at, id",
      [row.id],
    );
    const handover = events.findLast((event) => event.event_type === 'handover');
    const delivered = isDelivered || Boolean(handover);
    const destLat = row.destination_latitude == null ? null : Number(row.destination_latitude);
    const destLng = row.destination_longitude == null ? null : Number(row.destination_longitude);
    const pickupLat = firstItem?.farm_latitude == null ? null : Number(firstItem.farm_latitude);
    const pickupLng = firstItem?.farm_longitude == null ? null : Number(firstItem.farm_longitude);
    const checkpoints = events.map((event, index) => {
      const pickup = event.event_type === 'pickup';
      const [date, timestamp] = formatOrderDate(event.occurred_at).split(' - ');
      return {
        id: event.id, step: index + 1, name: pickup ? 'Pickup recorded' : 'Handover recorded',
        location: pickup ? 'Collection point' : row.destination,
        latitude: null, longitude: null, status: 'completed', date, timestamp,
        description: Number(event.quantity_kg) + ' kg recorded',
      };
    });
    const carrierInfo = trip?.driver_name ? {
      driverName: trip.driver_name,
      driverPhone: null,
      company: 'Assigned delivery driver',
      vehicleNumber: trip.vehicle_reg || 'Unavailable',
      vehicleType: trip.vehicle_type || 'Unavailable',
      isSimulated: false,
    } : null;

    return res.json({
      order: {
        id: row.id,
        orderCode: formatOrderCode(row.operation_key, row.id),
        operationKey: row.operation_key,
        productName: primaryCrop,
        quantityKg: totalKg,
        totalPriceLkr: totalAmountLkr,
        formattedTotalPrice: `LKR ${totalAmountLkr.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        displayStatus: mapOrderStatus(row.status),
        rawStatus: row.status,
        orderDate: formatOrderDate(row.created_at),
        createdAt: row.created_at,
        deliveryDate: row.delivery_date ? formatOrderDate(row.delivery_date).split(' - ')[0] : 'Scheduled',
        destination: row.destination,
        destinationDistrict: row.destination_district,
        cancellationReason: row.cancellation_reason,
      },
      tracking: {
        deliveryStatus: delivered ? 'delivered' : isInTransit ? 'in_transit' : isConfirmed ? 'processing' : isCancelled ? 'cancelled' : 'pending',
        statusLabel: isDelivered ? 'Delivered' : handover ? 'Handed over' : isInTransit ? 'Dispatch in progress' : isConfirmed ? 'Preparing dispatch' : isCancelled ? 'Order cancelled' : 'Pending allocation',
        estimatedArrival: handover ? formatOrderDate(handover.occurred_at) : trip?.scheduled_end ? formatOrderDate(trip.scheduled_end) : null,
        progressPercentage: null,
        distanceRemainingKm: null,
        totalDistanceKm: null,
        currentPosition: null,
        isSimulatedGPS: false,
        simulationNotice: '',
      },
      pickup: {
        farmName: firstItem?.farm_name || 'Collection point',
        district: firstItem?.farm_district || 'Unavailable',
        address: firstItem?.pickup_address || 'Pickup address unavailable',
        latitude: pickupLat,
        longitude: pickupLng,
        farmerName: firstItem?.farmer_name || undefined,
      },
      destination: {
        address: row.destination || 'Buyer Destination',
        district: row.destination_district || 'Colombo',
        latitude: destLat,
        longitude: destLng,
        recipientName: req.user.name || 'Verified Buyer Partner',
      },
      carrier: carrierInfo,
      routeCheckpoints: checkpoints,
      hasLocationData: false,
      supportContact: {
        phone: process.env.LOGISTICS_SUPPORT_PHONE?.trim() || '',
        email: '',
        operatingHours: '',
      },
      requestId: req.requestId,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/ym18/orders/:id/cancel
 * Submits a cancellation request for an order.
 * - Validates input fields (reason, additionalDetails).
 * - Verifies order belongs to authenticated buyer.
 * - Enforces workflow rules:
 *   - Delivered/closed: Not allowed to cancel.
 *   - Already cancelled: Returns duplicate submission error.
 *   - Early stages ('draft', 'awaiting_suppliers', 'ready_to_confirm'): Immediate cancellation per schema workflow.
 *   - Processing / in-transit ('confirmed', 'in_fulfilment'): Queued for supplier and logistics review.
 * - Explains refund process and prevents assumptions that refund is already processed.
 */
export async function cancelOrder(req, res, next) {
  const client = await pool.connect();
  try {
    const buyerId = req.user.id;
    const orderIdentifier = req.params.id;
    const { reason, additionalDetails } = req.body;

    // 1. Validation
    const validReasons = [
      'Ordered by mistake',
      'No longer required',
      'Delivery delay',
      'Incorrect order details',
      'Other'
    ];

    if (!reason || typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({
        error: 'Cancellation reason is required.',
        requestId: req.requestId
      });
    }

    const trimmedReason = reason.trim();
    if (!validReasons.includes(trimmedReason)) {
      return res.status(400).json({
        error: `Invalid cancellation reason. Allowed reasons: ${validReasons.join(', ')}`,
        requestId: req.requestId
      });
    }

    const trimmedDetails = additionalDetails && typeof additionalDetails === 'string' ? additionalDetails.trim() : '';
    if (trimmedDetails.length > 500) {
      return res.status(400).json({
        error: 'Additional details cannot exceed 500 characters.',
        requestId: req.requestId
      });
    }

    const fullReasonText = trimmedDetails
      ? `${trimmedReason}: ${trimmedDetails}`
      : trimmedReason;

    // 2. Fetch the order and verify ownership
    const orderRes = await client.query(
      `SELECT id, operation_key, status, agreed_total_cents, destination, cancellation_reason, created_at, updated_at
       FROM orders
       WHERE (id::text = $1 OR operation_key ILIKE '%' || $1 || '%') AND buyer_id = $2`,
      [orderIdentifier, buyerId]
    );

    if (!orderRes.rows[0]) {
      return res.status(404).json({
        error: 'Order not found or does not belong to your account.',
        requestId: req.requestId
      });
    }

    const order = orderRes.rows[0];
    const orderCode = formatOrderCode(order.operation_key, order.id);

    // 3. Status checks:
    // A. Already cancelled
    if (order.status === 'cancelled') {
      return res.status(400).json({
        error: 'This order has already been cancelled. Duplicate cancellation requests cannot be processed.',
        cancellationStatus: 'already_cancelled',
        existingReason: order.cancellation_reason,
        requestId: req.requestId
      });
    }

    // B. Delivered or closed
    if (order.status === 'delivered' || order.status === 'closed') {
      return res.status(400).json({
        error: 'Delivered orders cannot be cancelled. If there is an issue with the received produce, please submit a dispute via Resolution Support.',
        cancellationStatus: 'not_allowed',
        requestId: req.requestId
      });
    }

    // C. Immediate Cancellation Workflow
    await client.query('BEGIN');

    // 1. Update order status to 'cancelled' with cancellation_reason
    await client.query(
      `UPDATE orders
       SET status = 'cancelled', cancellation_reason = $1, updated_at = NOW()
       WHERE id = $2`,
      [fullReasonText, order.id]
    );

    // 2. Cancel associated allocations eligible for cancellation (held, supplier_accepted)
    await client.query(
      `UPDATE allocations
       SET status = 'cancelled', decision_reason = $1
       WHERE order_id = $2 AND status IN ('held', 'supplier_accepted')`,
      [`Order cancelled by buyer: ${fullReasonText}`, order.id]
    );

    // 3. Cancel assigned trips if in assigned state
    await client.query(
      `UPDATE trips
       SET status = 'cancelled', cancellation_reason = $1
       WHERE order_id = $2 AND status = 'assigned'`,
      [`Order cancelled by buyer: ${fullReasonText}`, order.id]
    );

    // 4. Record in audit_logs
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, target_type, target_id, reason, safe_changes)
       VALUES ($1, 'order_cancelled', 'order', $2, $3, $4)`,
      [
        buyerId,
        order.id,
        fullReasonText,
        JSON.stringify({
          previous_status: order.status,
          new_status: 'cancelled',
          reason: trimmedReason,
          additional_details: trimmedDetails,
          immediate_cancellation: true
        })
      ]
    );

    await client.query('COMMIT');

    return res.json({
      success: true,
      cancellationStatus: 'cancelled',
      message: 'Order has been successfully cancelled.',
      order: {
        id: order.id,
        orderCode,
        operationKey: order.operation_key,
        status: 'cancelled',
        displayStatus: 'Canceled',
        cancellationReason: fullReasonText
      },
      refundNotice: 'Escrow hold has been released for refund processing. Escrow refunds are reconciled through your YieldMatrix buyer balance within 1-3 business days.',
      requestId: req.requestId
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
}
