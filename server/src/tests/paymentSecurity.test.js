import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import paymentRoutes from '../routes/paymentRoutes.js';
import errorHandler from '../middleware/error.js';
import User from '../models/User.js';
import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import { generateToken } from '../middleware/auth.js';

// Mount the router under test directly so this file does not depend on how the
// main application registers Phase 2 routers.
const app = express();
app.use(express.json());
app.use('/api/payments', paymentRoutes);
app.use('/api', (_req, res) => res.status(404).json({ success: false, message: 'Not found' }));
app.use(errorHandler);

const makeUser = (role, email) =>
  User.create({ name: `Payment ${role}`, email, password: 'PaymentPass1', role });

const tokenFor = (user) => generateToken(user._id, user.tokenVersion);

const makeOrder = (user, total = 10000) =>
  Order.create({
    user: user._id,
    customer: { name: 'Payment Buyer', email: 'payment.buyer@example.com', phone: '+250788111222' },
    shipping: { address: 'KG 1 Street', city: 'Kigali', country: 'Rwanda' },
    items: [{ product: '507f1f77bcf86cd799439011', name: 'Test Item', price: total - 2000, quantity: 1 }],
    pricing: { subtotal: total - 2000, shippingFee: 2000, discount: 0, total },
    paymentMethod: 'mobile-money',
  });

describe('payment security', () => {
  it('advertises an honest, unconfigured provider', async () => {
    const response = await request(app).get('/api/payments/config');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      config: {
        provider: 'flutterwave-ready',
        configured: false,
        manualVerificationRequired: true,
        methods: ['mobile-money', 'bank-transfer', 'cash-on-delivery'],
      },
    });
  });

  it('ignores client-supplied payment status and never charges automatically', async () => {
    const customer = await makeUser('customer', 'payment.customer@example.com');
    const order = await makeOrder(customer);

    const response = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${tokenFor(customer)}`)
      .send({
        orderId: String(order._id),
        method: 'mobile-money',
        amount: order.pricing.total,
        reference: 'TXN-ABC-123',
        status: 'verified',
        paymentStatus: 'paid',
        verifiedBy: customer._id,
      });

    expect(response.status).toBe(201);
    expect(response.body.payment.status).toBe('pending');
    expect(response.body.payment.reference).toBe('txn-abc-123');
    expect(response.body.payment.verifiedAt).toBe(null);

    const stored = await Payment.findById(response.body.payment._id);
    expect(stored.status).toBe('pending');
    expect((await Order.findById(order._id)).paymentStatus).toBe('pending');
    expect((await Order.findById(order._id)).status).toBe('Pending');
  });

  it('rejects a duplicate pending reference for the same customer', async () => {
    const customer = await makeUser('customer', 'payment.dupe@example.com');
    const order = await makeOrder(customer);
    const payload = {
      orderId: String(order._id),
      method: 'bank-transfer',
      amount: order.pricing.total,
      reference: 'DUP-REF-001',
    };

    const first = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${tokenFor(customer)}`)
      .send(payload);
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${tokenFor(customer)}`)
      .send(payload);
    expect(second.status).toBe(409);
    expect(await Payment.countDocuments()).toBe(1);
  });

  it('requires the exact order total on verification and refuses a second review', async () => {
    const customer = await makeUser('customer', 'payment.verify@example.com');
    const admin = await makeUser('admin', 'payment.admin@example.com');
    const order = await makeOrder(customer);
    const adminToken = tokenFor(admin);
    const customerToken = tokenFor(customer);

    expect(
      (await request(app).patch(`/api/payments/${'a'.repeat(24)}/verify`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'verified' })).status
    ).toBe(404);

    const wrong = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ orderId: String(order._id), method: 'mobile-money', amount: 9000 });
    expect(wrong.status).toBe(201);

    const mismatch = await request(app)
      .patch(`/api/payments/${wrong.body.payment._id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'verified' });
    expect(mismatch.status).toBe(400);
    expect((await Order.findById(order._id)).paymentStatus).toBe('pending');

    const correct = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ orderId: String(order._id), method: 'mobile-money', amount: order.pricing.total });
    expect(correct.status).toBe(201);

    const verified = await request(app)
      .patch(`/api/payments/${correct.body.payment._id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'verified', note: 'Confirmed manually' });
    expect(verified.status).toBe(200);
    expect(verified.body.payment.status).toBe('verified');
    expect(verified.body.order.paymentStatus).toBe('paid');

    const again = await request(app)
      .patch(`/api/payments/${correct.body.payment._id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'rejected' });
    expect(again.status).toBe(409);
    expect((await Order.findById(order._id)).paymentStatus).toBe('paid');
  });

  it('restricts verification to admins and payment reads to owner or admin', async () => {
    const customer = await makeUser('customer', 'payment.reader@example.com');
    const other = await makeUser('customer', 'payment.other@example.com');
    const admin = await makeUser('admin', 'payment.readadmin@example.com');
    const order = await makeOrder(customer);

    const submitted = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${tokenFor(customer)}`)
      .send({ orderId: String(order._id), method: 'cash-on-delivery', amount: order.pricing.total });
    const id = submitted.body.payment._id;

    expect((await request(app).get('/api/payments').set('Authorization', `Bearer ${tokenFor(customer)}`)).status).toBe(403);
    expect((await request(app).patch(`/api/payments/${id}/verify`).set('Authorization', `Bearer ${tokenFor(customer)}`).send({ status: 'verified' })).status).toBe(403);
    expect((await request(app).get(`/api/payments/${id}`).set('Authorization', `Bearer ${tokenFor(other)}`)).status).toBe(403);
    expect((await request(app).get(`/api/payments/${id}`).set('Authorization', `Bearer ${tokenFor(customer)}`)).status).toBe(200);
    expect((await request(app).get(`/api/payments/${id}`).set('Authorization', `Bearer ${tokenFor(admin)}`)).status).toBe(200);

    const rejected = await request(app)
      .patch(`/api/payments/${id}/verify`)
      .set('Authorization', `Bearer ${tokenFor(admin)}`)
      .send({ status: 'rejected', note: 'No transfer received' });
    expect(rejected.status).toBe(200);
    expect(rejected.body.order.paymentStatus).toBe('failed');
  });
});
