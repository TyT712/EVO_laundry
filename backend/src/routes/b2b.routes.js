import { Router } from 'express';
import {
  createB2BContract,
  getB2BContractDetail,
  listB2BContracts,
  listB2BRepresentatives,
  saveB2BRepresentative,
  updateB2BContract,
} from '../controllers/b2b.controller.js';
import {
  closeB2BStatement,
  createB2BOrder,
  exportB2BStatementCsv,
  getB2BStatementDetail,
  listB2BStatements,
  payB2BStatement,
  previewB2BStatement,
} from '../controllers/b2bBilling.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

// Hợp đồng B2B & chiết khấu chung TyLeChietKhau
router.get('/contracts', listB2BContracts);
router.post('/contracts', authorize('Chủ tiệm'), createB2BContract);
router.get('/contracts/:maHopDong', getB2BContractDetail);
router.patch('/contracts/:maHopDong', authorize('Chủ tiệm'), updateB2BContract);

// Lập đơn giặt lô B2B
router.post('/orders', createB2BOrder);

// Bảng kê công nợ định kỳ & tất toán 1 lần
router.get('/statements', listB2BStatements);
router.get('/statements/:maBangKe', getB2BStatementDetail);
router.get('/statements/:maBangKe/export-csv', exportB2BStatementCsv);
router.get('/contracts/:maHopDong/statements/preview', authorize('Chủ tiệm'), previewB2BStatement);
router.post('/contracts/:maHopDong/statements', authorize('Chủ tiệm'), closeB2BStatement);
router.post('/statements/:maBangKe/pay', payB2BStatement);

const representatives = '/contracts/:maHopDong/representatives';
const ownerOnly = authorize('Chủ tiệm');
router.route(representatives).get(ownerOnly, listB2BRepresentatives).post(ownerOnly, saveB2BRepresentative);
router.route(representatives + '/:maDaiDien')
  .get(ownerOnly, listB2BRepresentatives).patch(ownerOnly, saveB2BRepresentative).delete(ownerOnly, saveB2BRepresentative);

export default router;
