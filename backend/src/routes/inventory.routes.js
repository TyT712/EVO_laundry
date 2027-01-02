import { Router } from 'express';
import {
  approveImport,
  cancelImport,
  createImport,
  createMaterial,
  createSupplier,
  listDuplicateImports,
  listImports,
  listInventoryLedger,
  listMaterials,
  listMaterialUsage,
  listSuppliers,
  recordMaterialUsage,
} from '../controllers/inventory.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

router.get('/materials', listMaterials);
router.post('/materials', authorize('Chủ tiệm'), createMaterial);
router.get('/usage', listMaterialUsage);
router.get('/ledger', authorize('Chủ tiệm'), listInventoryLedger);
router.post('/usage', recordMaterialUsage);
router.get('/suppliers', listSuppliers);
router.post('/suppliers', createSupplier);
router.get('/imports', listImports);
router.get('/imports/duplicates', authorize('Chủ tiệm'), listDuplicateImports);
router.post('/imports', createImport);
router.post('/imports/:maPhieuNhap/approve', authorize('Chủ tiệm'), approveImport);
router.post('/imports/:maPhieuNhap/cancel', authorize('Chủ tiệm'), cancelImport);

export default router;
