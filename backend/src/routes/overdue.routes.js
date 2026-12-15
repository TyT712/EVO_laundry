import { Router } from 'express';
import {
  createDisposalBatch,
  extendStorage,
  getOverdueOrderHistory,
  listClearanceItems,
  listDisposalBatches,
  listOverdueV2,
  recordOverdueContact,
  reviewDisposalBatch,
  sellClearanceItem,
} from '../controllers/overdue.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

// Danh sách đồ tồn quá hạn v2 (kèm phí lưu kho, gia hạn & tiến độ 3 lần liên hệ)
router.get('/', listOverdueV2);

// Đợt xử lý đồ tồn quá 1 năm (4 đầu ra: 2hand / Tái chế / Từ thiện / Tiêu hủy)
router.get('/batches', listDisposalBatches);
router.post('/batches', authorize('Chủ tiệm'), createDisposalBatch);
router.patch('/batches/:maDotXuLy', authorize('Chủ tiệm'), reviewDisposalBatch);

// Kệ Thanh lý 2hand & bán thanh lý (gắn vào ca mở, tự đối trừ phí đơn cũ)
router.get('/clearance', listClearanceItems);
router.post('/clearance/:maSanPhamTL/sell', sellClearanceItem);

// Hồ sơ chi tiết, nhật ký 3 lần liên hệ & gia hạn lưu kho theo đơn
router.get('/:maDonGiat/history', getOverdueOrderHistory);
router.post('/:maDonGiat/contacts', recordOverdueContact);
router.post('/:maDonGiat/extensions', extendStorage);

export default router;
