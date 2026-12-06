import { Router } from 'express';
import { getMe, login } from '../controllers/auth.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

const router = Router();

// R12: Giới hạn số lần đăng nhập sai theo IP + tên đăng nhập (20 lần / 15 phút)
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = Number(process.env.LOGIN_RATE_LIMIT_MAX || 20);
const loginFailureBuckets = new Map();

function loginRateLimit(req, res, next) {
  const now = Date.now();
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const username = String(req.body?.tenDangNhap ?? req.body?.TenDangNhap ?? '')
    .trim()
    .toLowerCase();
  const key = `${ip}::${username || '*'}`;

  const bucket = loginFailureBuckets.get(key);
  if (bucket && bucket.resetAt <= now) {
    loginFailureBuckets.delete(key);
  }

  const current = loginFailureBuckets.get(key);
  if (current && current.count >= LOGIN_MAX_FAILURES) {
    const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    return res.status(429).json({
      success: false,
      code: 'TOO_MANY_LOGIN_ATTEMPTS',
      message: `Bạn đã thử đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ${Math.ceil(retryAfterSec / 60)} phút.`,
    });
  }

  req.recordLoginFailure = () => {
    const t = Date.now();
    const existing = loginFailureBuckets.get(key);
    if (!existing || existing.resetAt <= t) {
      loginFailureBuckets.set(key, { count: 1, resetAt: t + LOGIN_WINDOW_MS });
    } else {
      existing.count += 1;
    }
    if (loginFailureBuckets.size > 1000) {
      for (const [k, v] of loginFailureBuckets.entries()) {
        if (v.resetAt <= t) loginFailureBuckets.delete(k);
      }
    }
  };

  req.clearLoginFailures = () => {
    loginFailureBuckets.delete(key);
  };

  return next();
}

router.post('/login', loginRateLimit, login);
router.get('/me', authenticate, getMe);

export default router;
