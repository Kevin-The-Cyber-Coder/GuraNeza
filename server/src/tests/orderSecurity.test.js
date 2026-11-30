import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import { generateToken } from '../middleware/auth.js';

const createProduct = (overrides = {}) =>
  Product.create({
    name: 'Security Test Product',
    description: 'A product used by order security tests',
    price: 1000,
    stock: 10,
    category: 'Fashion',
    status: 'published',
    ...overrides,
  });

const checkoutBody = (items, overrides = {}) => ({
  items,
  customer: {
    name: 'Test Buyer',
    email: 'buyer@example.com',
    phone: '+250788123456',
  },
  shipping: {
    address: 'KG 123 Street',
    city: 'Kigali',
    district: 'Nyarugenge',
    country: 'Rwanda',
    notes: '',
  },
  paymentMethod: 'cash-on-delivery',
  ...overrides,
});

const createAdminToken = async () => {
  const admin = await User.create({
    name: 'Order Admin',
    email: 'orders.admin@example.com',
    password: 'AdminPass1',
    role: 'admin',
  });
  return generateToken(admin._id, admin.tokenVersion);
};

const setStatus = (orderId, status, token) =>
  request(app)
    .put(`/api/orders/${orderId}/status`)
    .set('Authorization', `Bearer ${token}`)
    .send({ status });

describe('order checkout security', () => {
  it('rejects unpublished products and ignores client-supplied prices', async () => {
    const published = await createProduct({ name: 'Published Item', price: 1500, stock: 10 });
    const draft = await createProduct({ name: 'Draft Item', status: 'draft' });

    const bad = await request(app)
      .post('/api/orders')
      .send(checkoutBody([{ product: draft._id, quantity: 1 }]));

    expect(bad.status).toBe(400);

    const good = await request(app)
      .post('/api/orders')
      .send(
        checkoutBody([
          { product: published._id, quantity: 2, price: 1 },
        ])
      );

    expect(good.status).toBe(201);
    expect(good.body.order.pricing.subtotal).toBe(3000);
    expect(good.body.order.pricing.total).toBe(5000);
    expect(good.body.order.items[0].price).toBe(1500);
    expect(good.body.order.orderNumber).toMatch(/^GN-\d{8}-\d{6}$/);

    const updated = await Product.findById(published._id);
    expect(updated.stock).toBe(8);
    expect(updated.sold).toBe(2);
  });

  it('rejects duplicate lines, out-of-range quantities and unbounded line counts', async () => {
    const product = await createProduct();

    const duplicate = await request(app)
      .post('/api/orders')
      .send(
        checkoutBody([
          { product: product._id, quantity: 1 },
          { product: product._id, quantity: 2 },
        ])
      );
    expect(duplicate.status).toBe(400);

    const tooMany = await request(app)
      .post('/api/orders')
      .send(checkoutBody([{ product: product._id, quantity: 51 }]));
    expect(tooMany.status).toBe(400);

    const zero = await request(app)
      .post('/api/orders')
      .send(checkoutBody([{ product: product._id, quantity: 0 }]));
    expect(zero.status).toBe(400);

    const lines = Array.from({ length: 21 }, () => ({ product: product._id, quantity: 1 }));
    const oversizedCart = await request(app)
      .post('/api/orders')
      .send(checkoutBody(lines));
    expect(oversizedCart.status).toBe(400);

    expect(await Order.countDocuments()).toBe(0);
    expect((await Product.findById(product._id)).stock).toBe(10);
  });

  it('links a valid token to the order and treats bad tokens as guests', async () => {
    const product = await createProduct();
    const customer = await User.create({
      name: 'Order Customer',
      email: 'orders.customer@example.com',
      password: 'CustomerPass1',
      role: 'customer',
    });

    const linked = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${generateToken(customer._id, customer.tokenVersion)}`)
      .send(checkoutBody([{ product: product._id, quantity: 1 }]));
    expect(linked.status).toBe(201);
    expect(String(linked.body.order.user)).toBe(String(customer._id));

    const anonymous = await request(app)
      .post('/api/orders')
      .set('Authorization', 'Bearer not-a-real-token')
      .send(checkoutBody([{ product: product._id, quantity: 1 }]));
    expect(anonymous.status).toBe(201);
    expect(anonymous.body.order.user).toBe(null);

    const revoked = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${generateToken(customer._id, customer.tokenVersion + 1)}`)
      .send(checkoutBody([{ product: product._id, quantity: 1 }]));
    expect(revoked.status).toBe(201);
    expect(revoked.body.order.user).toBe(null);
  });

  it('enforces the order status state machine and seller ownership', async () => {
    const token = await createAdminToken();
    const product = await createProduct();
    const created = await request(app)
      .post('/api/orders')
      .send(checkoutBody([{ product: product._id, quantity: 1 }]));
    const orderId = created.body.order._id;

    expect((await setStatus(orderId, 'Delivered', token)).status).toBe(409);
    expect((await setStatus(orderId, 'Processing', token)).status).toBe(200);
    expect((await setStatus(orderId, 'Delivered', token)).status).toBe(409);
    expect((await setStatus(orderId, 'Shipped', token)).status).toBe(200);
    expect((await setStatus(orderId, 'Delivered', token)).status).toBe(200);
    expect((await setStatus(orderId, 'Cancelled', token)).status).toBe(409);

    const seller = await User.create({
      name: 'Order Seller',
      email: 'orders.seller@example.com',
      password: 'SellerPass1',
      role: 'seller',
    });
    const otherSeller = await User.create({
      name: 'Other Seller',
      email: 'orders.other@example.com',
      password: 'SellerPass1',
      role: 'seller',
    });
    const sellerProduct = await createProduct({ name: 'Seller Item', seller: seller._id });
    const sellerOrder = await request(app)
      .post('/api/orders')
      .send(checkoutBody([{ product: sellerProduct._id, quantity: 1 }]));

    const denied = await setStatus(
      sellerOrder.body.order._id,
      'Processing',
      generateToken(otherSeller._id, otherSeller.tokenVersion)
    );
    expect(denied.status).toBe(403);

    const allowed = await setStatus(
      sellerOrder.body.order._id,
      'Processing',
      generateToken(seller._id, seller.tokenVersion)
    );
    expect(allowed.status).toBe(200);
  });

  it('never restocks twice when cancelling, deleting, or deleting a cancelled order', async () => {
    const token = await createAdminToken();
    const product = await createProduct();

    const created = await request(app)
      .post('/api/orders')
      .send(checkoutBody([{ product: product._id, quantity: 3 }]));
    const orderId = created.body.order._id;
    expect((await Product.findById(product._id)).stock).toBe(7);

    const cancelled = await setStatus(orderId, 'Cancelled', token);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.order.stockRestocked).toBe(true);
    expect((await Product.findById(product._id)).stock).toBe(10);
    expect((await Product.findById(product._id)).sold).toBe(0);

    expect((await setStatus(orderId, 'Cancelled', token)).status).toBe(409);
    expect((await Product.findById(product._id)).stock).toBe(10);
    expect((await Product.findById(product._id)).sold).toBe(0);

    const deleted = await request(app)
      .delete(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(deleted.status).toBe(200);
    expect((await Product.findById(product._id)).stock).toBe(10);
    expect((await Product.findById(product._id)).sold).toBe(0);

    const active = await request(app)
      .post('/api/orders')
      .send(checkoutBody([{ product: product._id, quantity: 2 }]));
    await request(app)
      .delete(`/api/orders/${active.body.order._id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect((await Product.findById(product._id)).stock).toBe(10);
    expect((await Product.findById(product._id)).sold).toBe(0);
  });

  it('returns only tracking-safe order data', async () => {
    const product = await createProduct();
    const created = await request(app)
      .post('/api/orders')
      .send(checkoutBody([{ product: product._id, quantity: 1 }]));
    const { orderNumber } = created.body.order;

    const tracked = await request(app)
      .post('/api/orders/track')
      .send({ orderNumber: orderNumber.toLowerCase(), email: 'BUYER@example.com' });

    expect(tracked.status).toBe(200);
    expect(tracked.body.order.orderNumber).toBe(orderNumber);
    expect(tracked.body.order.status).toBe('Pending');
    expect(tracked.body.order.timeline.length).toBeGreaterThan(0);
    expect(tracked.body.order.items[0]).toMatchObject({ name: 'Security Test Product', quantity: 1 });
    expect(tracked.body.order.shipping.city).toBe('Kigali');
    expect(tracked.body.order.customer).toBeUndefined();
    expect(tracked.body.order.shipping.address).toBeUndefined();
    expect(tracked.body.order.user).toBeUndefined();
  });
});
