import { Router } from 'express';
import { verifyToken, authorizeRoles } from '../../middleware/authMiddleware.js';
import { getDriverOverview, getStatus, updateVehicle } from './controller.js';
// YM21 · Rashmika Ravihara · Driver overview & vehicle
const router = Router();
router.get('/status', verifyToken, authorizeRoles('driver'), getStatus);
router.get('/overview', verifyToken, authorizeRoles('driver'), getDriverOverview);
router.patch('/vehicles/:id', verifyToken, authorizeRoles('driver'), updateVehicle);
export default router;
