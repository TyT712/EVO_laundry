import { Router } from 'express';
import {
  applyPackageToOrder,
  applyVoucherToOrder,
  createPackage,
  createVoucher,
  getCustomerLoyaltyDetail,
  listCustomerReviews,
  listLoyaltyCustomers,
  listOnlineBookings,
  listPackages,
  listVouchers,
  processOnlineBooking,
  subscribeCustomerPackage,
  toggleVoucherStatus,
  topUpCustomerWallet,
} from '../controllers/loyalty.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

// Thành viên, Ví trả trước & Gói giặt tháng
router.get('/customers', listLoyaltyCustomers);
router.get('/customers/:maKhachHang', getCustomerLoyaltyDetail);
router.post('/customers/:maKhachHang/topup', topUpCustomerWallet);
router.post('/customers/:maKhachHang/subscribe', subscribeCustomerPackage);

// Áp dụng Gói tháng & Mã giảm giá lên đơn giặt
router.post('/orders/:maDonGiat/apply-package', applyPackageToOrder);
router.post('/orders/:maDonGiat/apply-voucher', applyVoucherToOrder);

// Danh mục gói tháng & khuyến mãi (Chủ tiệm tạo / đổi trạng thái)
router.get('/packages', listPackages);
router.post('/packages', authorize('Chủ tiệm'), createPackage);
router.get('/vouchers', listVouchers);
router.post('/vouchers', authorize('Chủ tiệm'), createVoucher);
router.patch('/vouchers/:maKhuyenMai/status', authorize('Chủ tiệm'), toggleVoucherStatus);

// Đặt lịch lấy đồ online từ Cổng Khách hàng & Đánh giá dịch vụ
router.get('/bookings', listOnlineBookings);
router.post('/bookings/:maDatLich/process', processOnlineBooking);
router.get('/reviews', listCustomerReviews);

export default router;
