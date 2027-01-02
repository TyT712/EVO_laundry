import { Router } from 'express';
import {
  createStaff,
  getActionAlerts,
  getAuditLogs,
  getDailyReports,
  getDashboard,
  listStaff,
  updateStaffStatus,
} from '../controllers/admin.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm'));

router.get('/dashboard', getDashboard);
router.get('/action-alerts', getActionAlerts);
router.get('/reports/daily', getDailyReports);
router.get('/audit-logs', getAuditLogs);
router.get('/staff', listStaff);
router.post('/staff', createStaff);
router.patch('/staff/:maNhanVien/status', updateStaffStatus);

export default router;
