import { Router } from 'express';
import { verifyToken, authorizeRoles } from '../../middleware/authMiddleware.js';
import {
  getStatus,
  listOperations,
  // Orders
  getOrdersStats,
  getOrders,
  getOrderById,
  cancelOrder,
  exportOrders,
  // Dispatch
  getDispatchStats,
  getDispatchQueue,
  getActiveTrips,
  getAvailableDriversAndVehicles,
  getOrderRoute,
  assignDispatch,
  // Incidents
  getIncidentsStats,
  getIncidents,
  getIncidentById,
  resolveIncident,
  exportIncidents,
  // Disputes
  getDisputesStats,
  getDisputes,
  getDisputeById,
  saveDisputeDraft,
  issueDisputeRuling
} from './controller.js';

// YM26 · Shermi Weerasinghe · Admin operations
const router = Router();

const requireAdmin = [verifyToken, authorizeRoles('admin')];

// Module status & health check
router.get('/status', requireAdmin, getStatus);
router.get('/operations', requireAdmin, listOperations);
router.post('/orders/:orderId/dispatch', requireAdmin, assignDispatch);

// ==========================================
// 1. ORDER OPERATIONS
// ==========================================
router.get('/orders/stats', requireAdmin, getOrdersStats);
router.get('/orders', requireAdmin, getOrders);
router.get('/orders/export', requireAdmin, exportOrders);
router.get('/orders/:id', requireAdmin, getOrderById);
router.post('/orders/:id/cancel', requireAdmin, cancelOrder);

// ==========================================
// 2. DISPATCH AND DRIVER ASSIGNMENT
// ==========================================
router.get('/dispatch/stats', requireAdmin, getDispatchStats);
router.get('/dispatch/queue', requireAdmin, getDispatchQueue);
router.get('/dispatch/active-trips', requireAdmin, getActiveTrips);
router.get('/dispatch/drivers-vehicles', requireAdmin, getAvailableDriversAndVehicles);
router.get('/dispatch/route/:orderId', requireAdmin, getOrderRoute);
router.post('/dispatch/assign', requireAdmin, assignDispatch);

// ==========================================
// 3. INCIDENT REVIEW
// ==========================================
router.get('/incidents/stats', requireAdmin, getIncidentsStats);
router.get('/incidents', requireAdmin, getIncidents);
router.get('/incidents/export', requireAdmin, exportIncidents);
router.get('/incidents/:id', requireAdmin, getIncidentById);
router.post('/incidents/:id/resolve', requireAdmin, resolveIncident);

// ==========================================
// 4. DISPUTE RESOLUTION
// ==========================================
router.get('/disputes/stats', requireAdmin, getDisputesStats);
router.get('/disputes', requireAdmin, getDisputes);
router.get('/disputes/:id', requireAdmin, getDisputeById);
router.post('/disputes/:id/draft', requireAdmin, saveDisputeDraft);
router.post('/disputes/:id/ruling', requireAdmin, issueDisputeRuling);

export default router;
