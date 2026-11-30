import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import deliveryRoutes from '../routes/deliveryRoutes.js';
import errorHandler from '../middleware/error.js';
import User from '../models/User.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Rider from '../models/Rider.js';
import Delivery from '../models/Delivery.js';
import { generateToken } from '../middleware/auth.js';

const app = express();
app.use(express.json());
app.use('/api/delivery', deliveryRoutes);
app.use('/api', (_req, res) => res.status(404).json({ success: false, message: 'Not found' }));
app.use(errorHandler);

const makeUser = (role, email) =>
  User.create({ name: `Delivery ${role}`, email, password: 'DeliveryPass1', role });
const tokenFor = (user) => generateToken(user._id, user.tokenVersion);

const makeOrder = (user, status = 'Pending') =>
  Order.create({
    user: user._id,
    customer: { name: 'Delivery Buyer', email: 'delivery.buyer@example.com', phone: '+250788222333' },
    shipping: { address: 'KG 2 Street', city: 'Kigali', country: 'Rwanda' },
    items: [{ product: '507f1f77bcf86cd799439022', name: 'Delivery Item', price: 5000, quantity: 1 }],
    pricing: { subtotal: 5000, shippingFee: 2000, discount: 0, total: 7000 },
    paymentMethod: 'cash-on-delivery',
    status,
  });

const patchDelivery = (id, token, body) =>
  request(app)
    .patch(`/api/delivery/${id}`)
    .set('Authorization', `Bearer ${token}`)
    .send(body);

describe('delivery security', () => {
  it('advertises own-rider delivery with no third-party configuration', async () => {
    const response = await request(app).get('/api/delivery/config');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      config: { mode: 'own-riders', thirdPartyConfigured: false },
    });
  });

  it('restricts rider CRUD to admins and creates no user account', async () => {
    const admin = await makeUser('admin', 'delivery.admin@example.com');
    const customer = await makeUser('customer', 'delivery.customer@example.com');
    const adminToken = tokenFor(admin);
    const customerToken = tokenFor(customer);

    expect((await request(app).get('/api/delivery/riders').set('Authorization', `Bearer ${customerToken}`)).status).toBe(403);
    expect(
      (await request(app).post('/api/delivery/riders').set('Authorization', `Bearer ${customerToken}`).send({ name: 'Nope', phone: '+250788000000' })).status
    ).toBe(403);

    const created = await request(app)
      .post('/api/delivery/riders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Rider One', phone: '+250788111111', notes: 'Kigali routes' });
    expect(created.status).toBe(201);
    expect(created.body.rider.status).toBe('active');

    const listed = await request(app).get('/api/delivery/riders').set('Authorization', `Bearer ${adminToken}`);
    expect(listed.status).toBe(200);
    expect(listed.body.riders).toHaveLength(1);

    const updated = await request(app)
      .put(`/api/delivery/riders/${created.body.rider._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'inactive', notes: 'On leave' });
    expect(updated.status).toBe(200);
    expect(updated.body.rider.status).toBe('inactive');
    expect((await Rider.findById(created.body.rider._id)).status).toBe('inactive');

    const removed = await request(app)
      .delete(`/api/delivery/riders/${created.body.rider._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(removed.status).toBe(200);
    expect(await Rider.countDocuments()).toBe(0);
  });

  it('enforces delivery transitions and only updates a shippable order', async () => {
    const admin = await makeUser('admin', 'delivery.admin2@example.com');
    const buyer = await makeUser('customer', 'delivery.buyer2@example.com');
    const token = tokenFor(admin);
    const shipped = await makeOrder(buyer, 'Shipped');
    const pendingOrder = await makeOrder(buyer, 'Pending');

    const created = await request(app)
      .post('/api/delivery')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId: String(shipped._id), status: 'pending', notes: 'Awaiting assignment' });
    expect(created.status).toBe(201);
    const id = created.body.delivery._id;

    expect((await patchDelivery(id, token, { status: 'delivered' })).status).toBe(409);
    expect((await patchDelivery(id, token, { status: 'assigned' })).status).toBe(200);
    expect((await patchDelivery(id, token, { status: 'delivered' })).status).toBe(409);
    expect((await patchDelivery(id, token, { status: 'in_transit' })).status).toBe(200);
    expect((await patchDelivery(id, token, { status: 'pending' })).status).toBe(409);

    const delivered = await patchDelivery(id, token, { status: 'delivered', notes: 'Handed over' });
    expect(delivered.status).toBe(200);
    expect(delivered.body.orderStatusUpdated).toBe(true);
    expect((await Order.findById(shipped._id)).status).toBe('Delivered');
    expect((await Delivery.findById(id)).status).toBe('delivered');
    expect((await patchDelivery(id, token, { status: 'failed' })).status).toBe(409);

    const other = await request(app)
      .post('/api/delivery')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId: String(pendingOrder._id), status: 'pending' });
    expect(other.status).toBe(201);

    const premature = await request(app)
      .patch(`/api/delivery/${other.body.delivery._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'in_transit' });
    expect(premature.status).toBe(200);
    const prematureDelivery = await request(app)
      .patch(`/api/delivery/${other.body.delivery._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'delivered' });
    expect(prematureDelivery.status).toBe(200);
    expect(prematureDelivery.body.orderStatusUpdated).toBe(false);
    expect((await Order.findById(pendingOrder._id)).status).toBe('Pending');
  });

  it('allows order owners and sellers with items to track a delivery', async () => {
    const admin = await makeUser('admin', 'delivery.admin3@example.com');
    const buyer = await makeUser('customer', 'delivery.buyer3@example.com');
    const seller = await makeUser('seller', 'delivery.seller3@example.com');
    const otherSeller = await makeUser('seller', 'delivery.other3@example.com');
    const product = await Product.create({
      name: 'Seller Delivery Item',
      description: 'Used by delivery security tests',
      price: 5000,
      stock: 5,
      category: 'Fashion',
      status: 'published',
      seller: seller._id,
    });

    const order = await makeOrder(buyer, 'Shipped');
    order.items[0].product = product._id;
    await order.save();

    const created = await request(app)
      .post('/api/delivery')
      .set('Authorization', `Bearer ${tokenFor(admin)}`)
      .send({ orderId: String(order._id), status: 'pending' });
    expect(created.status).toBe(201);

    const url = `/api/delivery/order/${order._id}`;
    expect((await request(app).get(url).set('Authorization', `Bearer ${tokenFor(buyer)}`)).status).toBe(200);
    expect((await request(app).get(url).set('Authorization', `Bearer ${tokenFor(seller)}`)).status).toBe(200);
    expect((await request(app).get(url).set('Authorization', `Bearer ${tokenFor(otherSeller)}`)).status).toBe(403);
  });
});
