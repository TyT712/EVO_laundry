import { Router } from 'express';
import {
  authenticateCustomer,
  createOnlineBooking,
  getCustomerPortalMe,
  listPublicClearance,
  listPublicPackagesAndPromos,
  requestCustomerOtp,
  submitOrderReview,
  trackOrderByToken,
  verifyCustomerOtp,
} from '../controllers/portal.controller.js';
import { createRateLimiter } from '../middlewares/rateLimit.middleware.js';

const router = Router();

const lookupLimiter = createRateLimiter({ windowMs: 60_000, max: 60 });
const otpLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 15,
  message: 'Bạn yêu cầu OTP quá nhanh. Vui lòng thử lại sau 1 phút.',
});
const writeLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 20,
  message: 'Quá nhiều yêu cầu gửi lên. Vui lòng đợi một lát.',
});

// Tra cứu công khai theo QR token MaTraCuu (ẩn PII)
router.get('/track/:maTraCuu', lookupLimiter, trackOrderByToken);
router.post('/track/:maTraCuu/review', writeLimiter, submitOrderReview);

// Xác thực OTP khách hàng & xem hồ sơ cá nhân (anti-IDOR từ JWT)
router.post('/otp/request', otpLimiter, requestCustomerOtp);
router.post('/otp/verify', otpLimiter, verifyCustomerOtp);
router.get('/me', authenticateCustomer, getCustomerPortalMe);

// Đặt lịch lấy đồ online & duyệt Góc 2hand / Gói tháng / Voucher công khai
router.post('/bookings', writeLimiter, createOnlineBooking);
router.get('/clearance', lookupLimiter, listPublicClearance);
router.get('/packages-promos', lookupLimiter, listPublicPackagesAndPromos);

export default router;
