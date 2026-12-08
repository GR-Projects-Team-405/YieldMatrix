import { Router } from 'express';
import { verifyToken, authorizeRoles } from '../../middleware/authMiddleware.js';
import { assignDispatch, getStatus, listOperations, resolveIncident } from './controller.js';
// YM26 · Shermi Weerasinghe · Admin operations
const router = Router();
router.get('/status', verifyToken, authorizeRoles('admin'), getStatus);
router.get('/operations', verifyToken, authorizeRoles('admin'), listOperations);
router.post('/orders/:orderId/dispatch', verifyToken, authorizeRoles('admin'), assignDispatch);
router.post('/incidents/:incidentId/resolve', verifyToken, authorizeRoles('admin'), resolveIncident);
export default router;
