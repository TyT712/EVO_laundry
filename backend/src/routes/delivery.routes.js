import { Router } from 'express';
import {
  createDelivery,
  listDeliveries,
  listShippers,
  settleDeliveryCod,
  updateDeliveryStatus,
} from '../controllers/delivery.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize('Chủ tiệm', 'Nhân viên tại quầy', 'Nhân viên giao hàng'),
  listDeliveries
);
router.get('/shippers', authorize('Chủ tiệm', 'Nhân viên tại quầy'), listShippers);
router.post('/', authorize('Chủ tiệm', 'Nhân viên tại quầy'), createDelivery);
router.patch(
  '/:maYeuCau/status',
  authorize('Chủ tiệm', 'Nhân viên tại quầy', 'Nhân viên giao hàng'),
  updateDeliveryStatus
);
router.post(
  '/:maYeuCau/settle-cod',
  authorize('Chủ tiệm', 'Nhân viên tại quầy'),
  settleDeliveryCod
);

export default router;
