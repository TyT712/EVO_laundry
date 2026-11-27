import { Router } from 'express';
import { listCustomers } from '../controllers/admin.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

router.get('/', listCustomers);

export default router;
