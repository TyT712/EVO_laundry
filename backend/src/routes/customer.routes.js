import { Router } from 'express';
import {
  createCustomer,
  getCustomerOrders,
  listCustomers,
  updateCustomer,
} from '../controllers/customer.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

router.get('/', listCustomers);
router.get('/:maKhachHang/orders', getCustomerOrders);
router.post('/', createCustomer);
router.put('/:maKhachHang', updateCustomer);

export default router;
