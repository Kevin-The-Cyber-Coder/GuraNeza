import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import disputeRoutes from '../routes/disputeRoutes.js';
import errorHandler from '../middleware/error.js';
import User from '../models/User.js';
import Order from '../models/Order.js';
import { generateToken } from '../middleware/auth.js';

const app = express();
app.use(express.json());
app.use('/api/disputes', disputeRoutes);
app.use(errorHandler);

const makeUser = (role, email) => User.create({ name: `D ${role}`, email, password: 'DisputePass1', role });
const tokenFor = (u) => generateToken(u._id, u.tokenVersion);

const makeOrder = (buyer) =>
  Order.create({
    user: buyer._id,
    customer: { name: 'Buyer', email: buyer.email, phone: '+250788000001' },
    shipping: { address: 'KG', city: 'Kigali', country: 'Rwanda' },
    items: [{ product: '507f1f77bcf86cd799439011', name: 'Item', price: 1000, quantity: 1 }],
    pricing: { subtotal: 1000, shippingFee: 0, discount: 0, total: 1000 },
  });

describe('disputes', () => {
  it('allows owner to open dispute and admin to update status; blocks others', async () => {
    const buyer = await makeUser('customer', 'd-buyer@example.com');
    const other = await makeUser('customer', 'd-other@example.com');
    const admin = await makeUser('admin', 'd-admin@example.com');
    const order = await makeOrder(buyer);

    const forbidden = await request(app)
      .post('/api/disputes')
      .set('Authorization', `Bearer ${tokenFor(other)}`)
      .send({ orderId: String(order._id), reason: 'Damaged', description: 'Item arrived broken' });
    expect(forbidden.status).toBe(403);

    const created = await request(app)
      .post('/api/disputes')
      .set('Authorization', `Bearer ${tokenFor(buyer)}`)
      .send({ orderId: String(order._id), reason: 'Damaged', description: 'Item arrived broken on delivery' });
    expect(created.status).toBe(201);
    expect(created.body.dispute.status).toBe('open');

    const mine = await request(app).get('/api/disputes/mine').set('Authorization', `Bearer ${tokenFor(buyer)}`);
    expect(mine.status).toBe(200);
    expect(mine.body.disputes).toHaveLength(1);

    const otherMine = await request(app).get('/api/disputes/mine').set('Authorization', `Bearer ${tokenFor(other)}`);
    expect(otherMine.body.disputes).toHaveLength(0);

    const status = await request(app)
      .patch(`/api/disputes/${created.body.dispute._id}/status`)
      .set('Authorization', `Bearer ${tokenFor(admin)}`)
      .send({ status: 'under_review' });
    expect(status.status).toBe(200);
    expect(status.body.dispute.status).toBe('under_review');
  });
});
