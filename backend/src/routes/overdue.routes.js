import { Router } from 'express';
import {
  checkSecondhandPii,
  clearOverdueOrder,
  sellClearance,
  withdrawClearance,
  extendStorage,
  getOverdueOrderHistory,
  listClearances,
  listOverdueOrders,
  payStorageExtension,
  recordOverdueContact,
} from '../controllers/overdue.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

// Danh sách đồ tồn quá hạn 3 lớp (6 mốc, phí lưu kho, tiến độ 3 ngày liên hệ trong NHATKYTHAOTAC, đủ điều kiện thanh lý)
router.get('/', listOverdueOrders);

// Sổ biên bản xử lý đồ tồn quá 1 năm (THANHLYDOTON)
router.get('/clearances', listClearances);
router.post('/clearances/:maThanhLy/sell', sellClearance);
router.post('/2hand/pii-check', authorize('Chủ tiệm'), checkSecondhandPii);
router.patch('/clearances/:maThanhLy/withdraw', authorize('Chủ tiệm'), withdrawClearance);

// Xác nhận thu tiền phiếu gia hạn lưu kho gửi từ Portal (Chờ thanh toán -> Đã thanh toán)
router.patch('/extensions/:maGiaHan/pay', payStorageExtension);

// Hồ sơ chi tiết, ghi nhận liên hệ 3 ngày, gia hạn lưu kho & chốt xử lý thanh lý 1 bước (Chủ tiệm)
router.get('/:maDonGiat/history', getOverdueOrderHistory);
router.post('/:maDonGiat/contacts', recordOverdueContact);
router.post('/:maDonGiat/extensions', extendStorage);
router.post('/:maDonGiat/clear', authorize('Chủ tiệm'), clearOverdueOrder);

export default router;
