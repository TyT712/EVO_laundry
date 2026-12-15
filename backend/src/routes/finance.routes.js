import { Router } from 'express';
import {
  calculatePayroll,
  checkInAttendance,
  checkOutAttendance,
  createOperatingExpense,
  deleteOperatingExpense,
  getMonthlyPnL,
  listAttendance,
  listOperatingExpenses,
  listPayroll,
  listSalaryConfigs,
  updateAndApprovePayroll,
  upsertSalaryConfig,
} from '../controllers/finance.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate);

// P&L & Chi phí vận hành (chỉ Chủ tiệm)
router.get('/pnl', authorize('Chủ tiệm'), getMonthlyPnL);
router.get('/expenses', authorize('Chủ tiệm'), listOperatingExpenses);
router.post('/expenses', authorize('Chủ tiệm'), createOperatingExpense);
router.delete('/expenses/:maChiPhi', authorize('Chủ tiệm'), deleteOperatingExpense);

// Chấm công 3 ca (tất cả 3 vai trò tự chấm công vào/ra ca; Chủ tiệm xem toàn bộ)
router.get('/attendance', listAttendance);
router.post('/attendance/check-in', checkInAttendance);
router.post('/attendance/:maChamCong/check-out', checkOutAttendance);

// Cấu hình lương & Bảng lương tháng (Chủ tiệm quản lý; nhân viên xem phiếu lương đã duyệt của chính mình)
router.get('/salary-configs', authorize('Chủ tiệm'), listSalaryConfigs);
router.put('/salary-configs/:maNhanVien', authorize('Chủ tiệm'), upsertSalaryConfig);
router.get('/payroll', listPayroll);
router.post('/payroll/calculate', authorize('Chủ tiệm'), calculatePayroll);
router.patch('/payroll/:maBangLuong', authorize('Chủ tiệm'), updateAndApprovePayroll);

export default router;
