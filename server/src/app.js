import express from 'express';
import cors from 'cors';
import path from 'node:path';

import env, { isProd } from './config/env.js';
import authRoutes from './routes/authRoutes.js';
import productRoutes from './routes/productRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import contactRoutes from './routes/contactRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import sellerApplicationRoutes from './routes/sellerApplicationRoutes.js';
import sellerInvitationRoutes from './routes/sellerInvitationRoutes.js';
import shopRoutes from './routes/shopRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import favoriteRoutes from './routes/favoriteRoutes.js';
import addressRoutes from './routes/addressRoutes.js';
import notificationPreferenceRoutes from './routes/notificationPreferenceRoutes.js';
import supportTicketRoutes from './routes/supportTicketRoutes.js';
import announcementRoutes from './routes/announcementRoutes.js';
import subscriptionRoutes from './routes/subscriptionRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import deliveryRoutes from './routes/deliveryRoutes.js';
import promotionRoutes from './routes/promotionRoutes.js';
import commissionRoutes from './routes/commissionRoutes.js';
import payoutRoutes from './routes/payoutRoutes.js';
import disputeRoutes from './routes/disputeRoutes.js';
import advertisementRoutes from './routes/advertisementRoutes.js';
import errorHandler from './middleware/error.js';
import { apiLimiter, securityHeaders } from './middleware/security.js';

const app = express();

// Render runs the API behind a proxy; this lets Express report the real scheme/host.
app.set('trust proxy', 1);

const defaultOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];
const configuredOrigins = env.CLIENT_URL.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
if (env.APP_URL) configuredOrigins.push(env.APP_URL);
const isLocalOrigin = (origin) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
// Production only trusts explicitly configured origins: no wildcards, no
// "any localhost port" rule, and no Origin-less requests.
const allowedOrigins = [
  ...new Set([
    ...(isProd ? [] : defaultOrigins),
    ...configuredOrigins.filter((origin) => origin !== '*'),
  ]),
];
const corsDenied = () =>
  Object.assign(new Error('Origin is not allowed by CORS'), {
    statusCode: 403,
    status: 403,
  });

// Middleware
app.use(securityHeaders);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        return isProd ? callback(corsDenied()) : callback(null, true);
      }
      if (allowedOrigins.includes(origin) || (!isProd && isLocalOrigin(origin))) {
        return callback(null, true);
      }
      return callback(corsDenied());
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));
app.use('/api', apiLimiter);

// API health check
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    name: 'GuraNeza API',
    version: '1.0.0',
    location: 'Kigali, Rwanda',
    time: new Date().toISOString(),
  });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/seller-applications', sellerApplicationRoutes);
app.use('/api/seller-invitations', sellerInvitationRoutes);
app.use('/api/shops', shopRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/addresses', addressRoutes);
app.use('/api/notification-preferences', notificationPreferenceRoutes);
app.use('/api/support/tickets', supportTicketRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/delivery', deliveryRoutes);
app.use('/api/promotions', promotionRoutes);
app.use('/api/commissions', commissionRoutes);
app.use('/api/payouts', payoutRoutes);
app.use('/api/disputes', disputeRoutes);
app.use('/api/advertisements', advertisementRoutes);
app.use('/api/admin', adminRoutes);

// 404 handler
app.use('/api', (_req, res) => {
  res.status(404).json({ success: false, message: 'API endpoint not found' });
});

// Serve built frontend in production if present
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '../../client/dist');
app.use(express.static(clientDist));
app.get('*', (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) res.status(404).json({ success: false, message: 'Resource not found' });
  });
});

app.use(errorHandler);

export default app;
