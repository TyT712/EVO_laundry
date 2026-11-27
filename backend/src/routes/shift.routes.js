import { Router } from 'express';
import {
  closeShift,
  getCurrentShifts,
  listShiftCatalog,
  listShifts,
  openShift,
  reconcileShift,
} from '../controllers/shift.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

router.get('/catalog', listShiftCatalog);
router.get('/', listShifts);
router.get('/current', getCurrentShifts);
router.post('/open', openShift);
router.post('/:maCaLamViec/close', closeShift);
router.post('/:maCaLamViec/reconcile', authorize('Chủ tiệm'), reconcileShift);

export default router;
