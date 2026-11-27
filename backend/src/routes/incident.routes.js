import { Router } from 'express';
import {
  createIncident,
  listIncidents,
  updateIncident,
} from '../controllers/incident.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

router.get('/', listIncidents);
router.post('/', createIncident);
router.patch('/:maSuCo', authorize('Chủ tiệm'), updateIncident);

export default router;
