import {
  cancelCustomerBooking, exportPortalB2BStatementCsv, getBookingAssist, getCustomerPortalMe, getPortalB2BStatement, listCustomerAddresses,
  listPublicSecondhand, requestPortalDelivery, requireCustomerProfile, saveCustomerAddress, updateCustomerProfile,
} from '../controllers/portalAccount.controller.js';
import { Router } from 'express';
import {
  createOnlineBooking,
  listPublicFlashPromos,
  listPublicPromos,
  listPublicReviews,
  listPublicServices,
  requestStorageExtensionPublic,
  submitOrderReview,
  trackOrderByToken,
  validatePublicPromo,
} from '../controllers/portal.controller.js';
import {
  requestCustomerOtp,
  verifyCustomerOtp,
} from '../controllers/portalAuth.controller.js';
import { authenticateCustomer } from '../middlewares/auth.middleware.js';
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

// Bảng giá niêm yết & Mã khuyến mãi công khai
router.get('/services', lookupLimiter, listPublicServices);
router.get('/reviews', lookupLimiter, listPublicReviews);
router.get('/flash-promos', lookupLimiter, listPublicFlashPromos);
router.get('/promos', lookupLimiter, listPublicPromos);
router.post('/promos/validate', lookupLimiter, validatePublicPromo);

// Tra cứu công khai theo QR token MaTraCuu (ẩn PII), gửi đánh giá & yêu cầu gia hạn lưu kho
router.get('/track/:maTraCuu', lookupLimiter, trackOrderByToken);
router.post('/track/:maTraCuu/review', writeLimiter, submitOrderReview);
router.post('/track/:maTraCuu/extend-storage', writeLimiter, requestStorageExtensionPublic);

// Xác thực OTP khách hàng & xem hồ sơ điểm tích lũy + lịch sử đơn (anti-IDOR từ JWT)
router.post('/otp/request', otpLimiter, requestCustomerOtp);
router.post('/otp/verify', otpLimiter, verifyCustomerOtp);
router.get('/me', authenticateCustomer, getCustomerPortalMe);

// Đặt lịch lấy đồ tận nhà online
router.post('/bookings', writeLimiter, createOnlineBooking);

router.get('/2hand', lookupLimiter, listPublicSecondhand);
router.post('/track/:maTraCuu/request-delivery', writeLimiter, requestPortalDelivery);
router.get('/me/b2b/statements/:maBangKe', authenticateCustomer, getPortalB2BStatement);
router.get('/me/b2b/statements/:maBangKe/export-csv', authenticateCustomer, exportPortalB2BStatementCsv);
const profile = [authenticateCustomer, requireCustomerProfile];
router.get('/me/booking-assist', ...profile, getBookingAssist);
router.patch('/me/profile', ...profile, updateCustomerProfile);
router.route('/me/addresses').get(...profile, listCustomerAddresses).post(...profile, saveCustomerAddress);
router.route('/me/addresses/:maDiaChi').patch(...profile, saveCustomerAddress).delete(...profile, saveCustomerAddress);
router.post('/me/bookings/:maDatLich/cancel', ...profile, cancelCustomerBooking);

export default router;
