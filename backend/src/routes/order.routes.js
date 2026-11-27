import { Router } from 'express';
import {
  createOrder,
  getOrderDetail,
  listOrders,
  listOverdueOrders,
  payOrder,
  searchOrdersByPhone,
  updateOrderStatus,
  updateOrderWeight,
} from '../controllers/order.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

router.get('/', listOrders);
router.get('/search-phone', searchOrdersByPhone);
router.get('/overdue', listOverdueOrders);
router.get('/:maDonGiat', getOrderDetail);
router.post('/', createOrder);
router.patch('/:maDonGiat/weight', updateOrderWeight);
router.patch('/:maDonGiat/status', updateOrderStatus);
router.post('/:maDonGiat/pay', payOrder);

export default router;
