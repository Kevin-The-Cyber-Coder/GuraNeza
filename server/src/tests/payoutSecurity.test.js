import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import payoutRoutes from '../routes/payoutRoutes.js';
import commissionRoutes from '../routes/commissionRoutes.js';
import errorHandler from '../middleware/error.js';
import User from '../models/User.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import { generateToken } from '../middleware/auth.js';

const app = express();
app.use(express.json());
app.use('/api/payouts', payoutRoutes);
app.use('/api/commissions', commissionRoutes);
app.use(errorHandler);

const makeUser = (role, email) => User.create({ name: `P ${role}`, email, password: 'PayoutPass1', role });
const tokenFor = (u) => generateToken(u._id, u.tokenVersion);

const makeDeliveredOrder = async (seller, buyer, gross) => {
  const product = await Product.create({ name: 'Payout Item', description: 'd', price: gross, stock: 10, category: 'Other', seller: seller._id, status: 'published' });
  return Order.create({
    user: buyer._id,
    customer: { name: 'Buyer', email: buyer.email, phone: '+250788000000' },
    shipping: { address: 'KG', city: 'Kigali', country: 'Rwanda' },
    items: [{ product: product._id, name: 'Payout Item', price: gross, quantity: 1 }],
    pricing: { subtotal: gross, shippingFee: 0, discount: 0, total: gross },
    status: 'Delivered',
    paymentStatus: 'paid',
  });
};

describe('payouts and earnings', () => {
  it('computes seller earnings from delivered orders and enforces balance', async () => {
    const admin = await makeUser('admin', 'pay-admin@example.com');
    const seller = await makeUser('seller', 'pay-seller@example.com');
    const buyer = await makeUser('customer', 'pay-buyer@example.com');
    await makeDeliveredOrder(seller, buyer, 10000);

    await request(app).post('/api/commissions').set('Authorization', `Bearer ${tokenFor(admin)}`).send({ scope: 'platform', ratePercent: 10, active: true });

    const earnings = await request(app).get('/api/payouts/earnings/me').set('Authorization', `Bearer ${tokenFor(seller)}`);
    expect(earnings.status).toBe(200);
    expect(earnings.body.earnings.gross).toBe(10000);
    expect(earnings.body.earnings.commission).toBe(1000);
    expect(earnings.body.earnings.available).toBe(9000);

    const tooMuch = await request(app).post('/api/payouts').set('Authorization', `Bearer ${tokenFor(seller)}`).send({ amount: 9001 });
    expect(tooMuch.status).toBe(400);

    const reqPayout = await request(app).post('/api/payouts').set('Authorization', `Bearer ${tokenFor(seller)}`).send({ amount: 5000, note: 'Please pay' });
    expect(reqPayout.status).toBe(201);
    expect(reqPayout.body.payout.status).toBe('pending');

    const adminList = await request(app).get('/api/payouts').set('Authorization', `Bearer ${tokenFor(admin)}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.payouts).toHaveLength(1);

    const approved = await request(app)
      .patch(`/api/payouts/${reqPayout.body.payout._id}/status`)
      .set('Authorization', `Bearer ${tokenFor(admin)}`)
      .send({ status: 'approved' });
    expect(approved.status).toBe(200);
    expect(approved.body.payout.status).toBe('approved');
  });
});
