import { Router } from 'express';
import {
  createService,
  listServices,
  listServiceGroups,
  updateServicePrice,
  updateServiceStatus,
} from '../controllers/service.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate);

// R06: Chặn Nhân viên giao hàng truy cập danh mục bảng giá dịch vụ nội bộ
router.get('/', authorize('Chủ tiệm', 'Nhân viên tại quầy'), listServices);
router.get('/groups', authorize('Chủ tiệm', 'Nhân viên tại quầy'), listServiceGroups);
router.post('/', authorize('Chủ tiệm'), createService);
router.put('/:maDichVu/price', authorize('Chủ tiệm'), updateServicePrice);
router.patch('/:maDichVu/status', authorize('Chủ tiệm'), updateServiceStatus);

export default router;
