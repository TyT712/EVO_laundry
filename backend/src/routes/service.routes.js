import { Router } from 'express';
import {
  createService,
  listServices,
  updateServicePrice,
  updateServiceStatus,
} from '../controllers/service.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', listServices);
router.post('/', authorize('Chủ tiệm'), createService);
router.put('/:maDichVu/price', authorize('Chủ tiệm'), updateServicePrice);
router.patch('/:maDichVu/status', authorize('Chủ tiệm'), updateServiceStatus);

export default router;
