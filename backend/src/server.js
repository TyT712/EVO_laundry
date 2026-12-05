import zlib from 'node:zlib';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { warmUpPool } from './config/db.js';
import { invalidateAdminCache } from './controllers/admin.controller.js';
import { healthCheck } from './controllers/auth.controller.js';
import { errorHandler } from './middlewares/error.middleware.js';
import adminRoutes from './routes/admin.routes.js';
import authRoutes from './routes/auth.routes.js';
import customerRoutes from './routes/customer.routes.js';
import deliveryRoutes from './routes/delivery.routes.js';
import incidentRoutes from './routes/incident.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import orderRoutes from './routes/order.routes.js';
import serviceRoutes from './routes/service.routes.js';
import shiftRoutes from './routes/shift.routes.js';

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Nén gzip cho phản hồi JSON >= 1KB nhằm giảm băng thông payload báo cáo
app.use((req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!acceptEncoding.includes('gzip')) {
    return next();
  }

  const origJson = res.json.bind(res);
  res.json = (body) => {
    const jsonStr = JSON.stringify(body);
    if (!jsonStr || Buffer.byteLength(jsonStr, 'utf8') < 1024) {
      return origJson(body);
    }

    const compressed = zlib.gzipSync(jsonStr, { level: 6 });
    res.setHeader('Vary', 'Accept-Encoding');
    res.type('application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Length', compressed.length);
    return res.end(compressed);
  };
  return next();
});

// Tự động xóa cache thống kê quản trị ngay khi có thao tác ghi thành công
app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    res.on('finish', () => {
      if (res.statusCode < 400) {
        invalidateAdminCache();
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
app.use('/api/customers', customerRoutes);
app.use('/api/admin', adminRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Không tìm thấy đường dẫn ${req.method} ${req.originalUrl}.`,
  });
});

app.use(errorHandler);

const PORT = Number(process.env.PORT || 5000);

app.listen(PORT, () => {
  console.log(`EVO Laundry Backend API listening on http://localhost:${PORT}`);
  warmUpPool();
});

export default app;
