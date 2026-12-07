import { Router } from 'express';
import { verifyToken, authorizeRoles } from '../middleware/authMiddleware.js';
import {
  getDemandForecast,
  getPriceInsights,
  getWeatherContext,
} from '../controllers/insightsController.js';

// YieldMatrix AI Market Insights · Read-only Gateway Routes (Yasindu Janapriya)
const router = Router();

router.get('/demand-forecast', verifyToken, authorizeRoles('farmer', 'buyer', 'admin'), getDemandForecast);
router.get('/price-insights', verifyToken, authorizeRoles('farmer', 'buyer', 'admin'), getPriceInsights);
router.get('/weather-context', verifyToken, authorizeRoles('farmer', 'buyer', 'admin'), getWeatherContext);

export default router;
