import { Router } from 'express';
import {
  getCurrentShifts,
  listShiftCatalog,
  listShifts,
} from '../controllers/shift.controller.js';
import {
  closeShift,
  getCashDrawer,
  openShift,
  reconcileShift,
  reopenShift,
  updateCashDrawer,
} from '../controllers/shiftDrawer.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

router.get('/catalog', listShiftCatalog);
router.get('/cash-drawer', authorize('Chủ tiệm'), getCashDrawer);
router.post('/cash-drawer', authorize('Chủ tiệm'), updateCashDrawer);
router.get('/', listShifts);
router.get('/current', getCurrentShifts);
router.post('/open', openShift);
router.post('/:maCaLamViec/close', closeShift);
router.post('/:maCaLamViec/reconcile', authorize('Chủ tiệm'), reconcileShift);
router.post('/:maCaLamViec/reopen', authorize('Chủ tiệm'), reopenShift);

export default router;
