import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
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
});

export default app;
