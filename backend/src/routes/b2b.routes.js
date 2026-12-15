import { Router } from 'express';
import {
  closeB2BStatement,
  configureB2BPrices,
  createB2BContract,
  createB2BOrder,
  getB2BContractDetail,
  getB2BStatementDetail,
  listB2BContracts,
  listB2BStatements,
  payB2BStatement,
  updateB2BContract,
} from '../controllers/b2b.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

// Hợp đồng B2B & công nợ
router.get('/contracts', listB2BContracts);
router.post('/contracts', authorize('Chủ tiệm'), createB2BContract);
router.get('/contracts/:maHopDong', getB2BContractDetail);
router.patch('/contracts/:maHopDong', authorize('Chủ tiệm'), updateB2BContract);
router.put('/contracts/:maHopDong/prices', authorize('Chủ tiệm'), configureB2BPrices);

// Đơn giặt lô B2B (Chủ tiệm & Nhân viên tại quầy)
router.post('/orders', createB2BOrder);

// Bảng kê công nợ định kỳ & thu tiền công nợ
router.get('/statements', listB2BStatements);
router.get('/statements/:maBangKe', getB2BStatementDetail);
router.post('/contracts/:maHopDong/statements', authorize('Chủ tiệm'), closeB2BStatement);
router.post('/statements/:maBangKe/pay', payB2BStatement);

export default router;
