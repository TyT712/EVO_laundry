import { Router } from 'express';
import { getCustomers, getLogisticsInventory, getOperations } from '../controllers/analytics.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm'));
router.get('/operations', getOperations);
router.get('/customers', getCustomers);
router.get('/logistics-inventory', getLogisticsInventory);

export default router;
