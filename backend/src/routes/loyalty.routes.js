import { Router } from 'express';
import {
  applyVoucherToOrder,
  createVoucher,
  getCustomerPointsDetail,
  listCustomerPoints,
  listCustomerReviews,
  listOnlineBookings,
  listVouchers,
  processOnlineBooking,
  toggleVoucherStatus,
} from '../controllers/loyalty.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/rbac.middleware.js';

const router = Router();

router.use(authenticate, authorize('Chủ tiệm', 'Nhân viên tại quầy'));

// Hồ sơ điểm tích lũy khách hàng B2C (đọc trực tiếp KHACHHANG, không còn hạng/ví/gói tháng)
router.get('/customers', listCustomerPoints);
router.get('/customers/:maKhachHang', getCustomerPointsDetail);

// Áp dụng hoặc gỡ (maCode: null) mã giảm giá cho đơn B2C
router.post('/orders/:maDonGiat/apply-voucher', applyVoucherToOrder);

// Danh mục mã khuyến mãi (Chủ tiệm tạo / đổi trạng thái)
router.get('/vouchers', listVouchers);
router.post('/vouchers', authorize('Chủ tiệm'), createVoucher);
router.patch('/vouchers/:maKhuyenMai/status', authorize('Chủ tiệm'), toggleVoucherStatus);

// Đặt lịch lấy đồ online từ Cổng Khách hàng & Đánh giá dịch vụ
router.get('/bookings', listOnlineBookings);
router.post('/bookings/:maDatLich/process', processOnlineBooking);
router.get('/reviews', listCustomerReviews);

export default router;
