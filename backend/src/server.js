import zlib from 'node:zlib';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { closePool, warmUpPool } from './config/db.js';
import { getCorsOrigins, getJwtSecret } from './config/env.js';
import { loadDailyReports, loadDashboard } from './controllers/admin.controller.js';
import { healthCheck } from './controllers/auth.controller.js';
import { loadMonthlyPnL } from './controllers/finance.controller.js';
import { errorHandler } from './middlewares/error.middleware.js';
import adminRoutes from './routes/admin.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import authRoutes from './routes/auth.routes.js';
import b2bRoutes from './routes/b2b.routes.js';
import customerRoutes from './routes/customer.routes.js';
import deliveryRoutes from './routes/delivery.routes.js';
import financeRoutes from './routes/finance.routes.js';
import incidentRoutes from './routes/incident.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import loyaltyRoutes from './routes/loyalty.routes.js';
import orderRoutes from './routes/order.routes.js';
import overdueRoutes from './routes/overdue.routes.js';
import portalRoutes from './routes/portal.routes.js';
import serviceRoutes from './routes/service.routes.js';
import shiftRoutes from './routes/shift.routes.js';
import { invalidatePortalCache } from './services/portalCache.service.js';
import { invalidateReadCache } from './services/readCache.service.js';
import { storeDateJsonReplacer } from './utils/helpers.js';

dotenv.config();

// R05: Fail-fast khi khởi động nếu thiếu khóa ký JWT_SECRET hợp lệ
getJwtSecret();

const app = express();

// R11: Chuẩn hóa toàn bộ trường Date trả từ SQL Server sang ISO-8601 +07:00 (giờ TP. Huế)
app.set('json replacer', storeDateJsonReplacer);

// R12: Chỉ bật trust proxy khi triển khai sau reverse proxy đáng tin cậy (VD: TRUST_PROXY=1 hoặc loopback)
const rawTrustProxy = String(process.env.TRUST_PROXY || '').trim();
if (rawTrustProxy) {
  const numHops = Number(rawTrustProxy);
  app.set(
    'trust proxy',
    rawTrustProxy === 'true'
      ? true
      : rawTrustProxy === 'false'
      ? false
      : Number.isInteger(numHops) && numHops >= 0
      ? numHops
      : rawTrustProxy
  );
}

// R12: Cấu hình CORS theo danh sách origin cho phép — fail-fast nếu dùng wildcard '*' cùng credentials: true
const rawCorsOrigins = getCorsOrigins();
if (rawCorsOrigins.includes('*')) {
  throw new Error(
    'Cấu hình CORS_ORIGINS không được chứa wildcard "*" khi credentials: true. Vui lòng liệt kê rõ danh sách origin được phép.'
  );
}
const hasExplicitCors = Boolean(String(process.env.CORS_ORIGINS || '').trim());
const allowedOrigins = new Set(rawCorsOrigins);
const LOCAL_DEV_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin) || (!hasExplicitCors && LOCAL_DEV_ORIGIN_RE.test(origin))) {
        return callback(null, true);
      }
      const err = new Error('Origin không được phép truy cập API.');
      err.status = 403;
      err.code = 'CORS_ORIGIN_DENIED';
      return callback(err);
    },
    credentials: true,
    maxAge: 86400,
  })
);
app.use(express.json({ limit: '2mb' }));

function acceptsGzip(headerVal) {
  const raw = String(headerVal || '').trim();
  if (!raw) return false;
  if (!/\bgzip\b/i.test(raw)) return false;
  if (/\bgzip\s*;\s*q\s*=\s*0(?:\.0+)?\b/i.test(raw)) return false;
  return true;
}

// R12: Nén bất đồng bộ zlib.gzip cho JSON >= 1KB, giữ nguyên các giá trị header Vary khác (VD: Origin)
app.use((req, res, next) => {
  res.vary('Accept-Encoding');
  if (!acceptsGzip(req.headers['accept-encoding'])) {
    return next();
  }

  const origJson = res.json.bind(res);
  res.json = (body) => {
    const jsonStr = JSON.stringify(body, storeDateJsonReplacer);
    if (!jsonStr || Buffer.byteLength(jsonStr, 'utf8') < 1024) {
      return origJson(body);
    }

    zlib.gzip(Buffer.from(jsonStr, 'utf8'), { level: 6 }, (err, compressed) => {
      if (res.headersSent) return;
      if (err) {
        return origJson(body);
      }
      res.type('application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', compressed.length);
      res.end(compressed);
    });
    return res;
  };
  return next();
});

// Xóa cache quản trị và cổng khách hàng sau khi ghi thành công (bỏ qua các route đăng nhập/OTP/validate không ghi dữ liệu nghiệp vụ).
const NON_MUTATION_POST_RE = /^\/api\/(auth\/login|portal\/otp\/(request|verify)|portal\/promos\/validate)$/i;
app.use((req, res, next) => {
  if (
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
    !NON_MUTATION_POST_RE.test(req.path)
  ) {
    res.on('finish', () => {
      if (res.statusCode < 400) {
        // The admin helpers use the same read cache.
        invalidateReadCache();
        invalidatePortalCache();
      }
    });
  }
  next();
});

app.get('/api/health', healthCheck);
app.use('/api/auth', authRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/deliveries', deliveryRoutes);
app.use('/api/shifts', shiftRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/overdue', overdueRoutes);
app.use('/api/loyalty', loyaltyRoutes);
app.use('/api/b2b', b2bRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/portal', portalRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/analytics', analyticsRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    code: 'ROUTE_NOT_FOUND',
    message: `Không tìm thấy đường dẫn ${req.method} ${req.originalUrl}.`,
  });
});

app.use(errorHandler);

const PORT = Number(process.env.PORT || 5000);

function warmReadCache() {
  void Promise.allSettled([loadDashboard(), loadDailyReports(), loadMonthlyPnL()]);
}

const server = app.listen(PORT, () => {
  console.log(`EVO Laundry Backend API listening on http://localhost:${PORT}`);
  warmUpPool();
  if (process.env.NODE_ENV !== 'test') {
    setTimeout(warmReadCache, 1_500).unref();
  }
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(async () => {
      await closePool().catch(() => {});
      process.exit(0);
    });
  });
}

export default app;
