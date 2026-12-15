// Sliding-window in-memory rate limiter (zero external dependencies) for public /api/portal/* routes
export function createRateLimiter({ windowMs = 60_000, max = 30, message } = {}) {
  const buckets = new Map();
  let lastCleanup = Date.now();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    if (now - lastCleanup > windowMs * 2) {
      for (const [key, timestamps] of buckets.entries()) {
        const fresh = timestamps.filter((t) => now - t < windowMs);
        if (fresh.length === 0) buckets.delete(key);
        else buckets.set(key, fresh);
      }
      lastCleanup = now;
    }

    const ip =
      String(req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || 'unknown')
        .split(',')[0]
        .trim();
    const existing = buckets.get(ip) || [];
    const fresh = existing.filter((t) => now - t < windowMs);

    if (fresh.length >= max) {
      return res.status(429).json({
        success: false,
        code: 'RATE_LIMITED',
        message: message || 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
      });
    }

    fresh.push(now);
    buckets.set(ip, fresh);
    return next();
  };
}
