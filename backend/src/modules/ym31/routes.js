import { Router } from 'express';
import { verifyToken, authorizeRoles } from '../../middleware/authMiddleware.js';
import { getStatus, createRequest, listRequests, updateRequest, retryEmail } from './controller.js';
// YM31 · Ashen Lakmal · Help
const router = Router();
router.use(verifyToken, authorizeRoles('farmer', 'buyer', 'driver', 'admin'));
router.get('/status', getStatus);
router.get('/requests', listRequests);
router.post('/requests', createRequest);
router.patch('/requests/:id', authorizeRoles('admin'), updateRequest);
router.post('/requests/:id/retry-email', authorizeRoles('admin'), retryEmail);
export default router;
