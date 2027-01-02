import { Router } from 'express';
import {
  checkInAttendance,
  checkOutAttendance,
  createOperatingExpense,
  deleteOperatingExpense,
  getMonthlyPnL,
  listAttendance,
  listB2CTransfers,
  listOperatingExpenses,
  listPayroll,
  listSalaryConfigs,
  payMonthlySalary,
  updateSalaryConfig,
} from '../controllers/finance.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate);

// P&L & Chi phí vận hành (Chỉ Chủ tiệm)
router.get('/pnl', authorize('Chủ tiệm'), getMonthlyPnL);
router.get('/b2c-transfers', authorize('Chủ tiệm'), listB2CTransfers);
router.get('/expenses', authorize('Chủ tiệm'), listOperatingExpenses);
router.post('/expenses', authorize('Chủ tiệm'), createOperatingExpense);
router.delete('/expenses/:maChiPhi', authorize('Chủ tiệm'), deleteOperatingExpense);

// Chấm công 3 ca trên CALAMVIEC (Chủ tiệm xem toàn bộ; NV quầy phụ ca & Shipper chấm công Không giữ két và xem của mình)
router.get('/attendance', listAttendance);
router.post('/attendance/check-in', checkInAttendance);
router.post('/attendance/:maCaLamViec/check-out', checkOutAttendance);

// Cấu hình lương trên NHANVIEN & Bảng lương động vw_BangLuongThang + Chi trả lương sp_ChiTraLuongThang
router.get('/salary-configs', authorize('Chủ tiệm'), listSalaryConfigs);
router.put('/salary-configs/:maNhanVien', authorize('Chủ tiệm'), updateSalaryConfig);
router.get('/payroll', listPayroll);
router.post('/payroll/pay', authorize('Chủ tiệm'), payMonthlySalary);

export default router;
