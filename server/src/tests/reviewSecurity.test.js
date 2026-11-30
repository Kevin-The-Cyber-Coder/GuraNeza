import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';
import Shop from '../models/Shop.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import Review from '../models/Review.js';
import AuditLog from '../models/AuditLog.js';
import { generateToken } from '../middleware/auth.js';

const makeUser = async (role, email, name) => {
  const user = await User.create({
    name,
    email,
    password: 'Passw0rd!',
    role,
    isActive: true,
    accountStatus: 'active',
  });
  return { user, token: generateToken(user._id, user.tokenVersion) };
};

const makeSeller = async (email, name = 'Review Seller') => {
  const seller = await makeUser('seller', email, name);
  const shop = await Shop.create({
    owner: seller.user._id,
    name: `${name} Shop`,
    slug: `${name.toLowerCase().replace(/\s+/g, '-')}-${seller.user._id}`,
    status: 'active',
  });
  return { ...seller, shop };
};

const makeProduct = (seller, overrides = {}) =>
  Product.create({
    name: `Review Product ${seller.user._id}`,
    description: 'A product used by the review security tests',
    price: 1500,
    stock: 10,
    category: 'Fashion',
    seller: seller.user._id,
    shop: seller.shop._id,
    status: 'published',
    ...overrides,
  });

const makeDeliveredOrder = (customer, product, status = 'Delivered') =>
  Order.create({
    user: customer.user._id,
    customer: {
      name: customer.user.name,
      email: customer.user.email,
      phone: '+250788000000',
    },
    shipping: { address: 'KG 123 Street', city: 'Kigali', district: 'Nyarugenge' },
    items: [{ product: product._id, name: product.name, price: product.price, quantity: 1 }],
    pricing: { subtotal: product.price, total: product.price },
    paymentMethod: 'cash-on-delivery',
    status,
  });

const reviewBody = (product) => ({
  product: String(product._id),
  rating: 5,
  title: 'Excellent quality',
  comment: 'Arrived on time and the quality is excellent.',
});

describe('review security and moderation', () => {
  it('rejects guests and non-customers', async () => {
    const seller = await makeSeller('review.guest.seller@example.com');
    const product = await makeProduct(seller);

    const guest = await request(app).post('/api/reviews').send(reviewBody(product));
    expect(guest.status).toBe(401);

    const sellerAttempt = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${seller.token}`)
      .send(reviewBody(product));
    expect(sellerAttempt.status).toBe(403);
    expect(await Review.countDocuments()).toBe(0);
  });

  it('rejects a customer who has not received a delivered order with that product', async () => {
    const seller = await makeSeller('review.unverified.seller@example.com');
    const product = await makeProduct(seller);
    const customer = await makeUser(
      'customer',
      'review.unverified@example.com',
      'Unverified Buyer'
    );
    await makeDeliveredOrder(customer, product, 'Pending');

    const res = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer.token}`)
      .send(reviewBody(product));

    expect(res.status).toBe(403);
    expect(await Review.countDocuments()).toBe(0);
  });

  it('accepts a delivered purchase but hides the pending review until approval', async () => {
    const seller = await makeSeller('review.verified.seller@example.com');
    const product = await makeProduct(seller);
    const customer = await makeUser('customer', 'review.verified@example.com', 'Verified Buyer');
    await makeDeliveredOrder(customer, product);
    const admin = await makeUser('admin', 'review.verified.admin@example.com', 'Review Admin');

    const created = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer.token}`)
      .send(reviewBody(product));
    expect(created.status).toBe(201);
    expect(created.body.review.status).toBe('pending');

    const hidden = await request(app).get(`/api/reviews/product/${product._id}`);
    expect(hidden.status).toBe(200);
    expect(hidden.body.reviews).toHaveLength(0);
    expect(hidden.body.summary).toEqual({ average: 0, count: 0 });
    expect((await Product.findById(product._id)).rating).toBe(0);

    const moderationList = await request(app)
      .get('/api/reviews')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(moderationList.status).toBe(200);
    expect(moderationList.body.total).toBe(1);
    expect(moderationList.body.reviews[0].status).toBe('pending');

    const moderated = await request(app)
      .patch(`/api/reviews/${created.body.review._id}/moderate`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'approved' });
    expect(moderated.status).toBe(200);
    expect(moderated.body.review.status).toBe('approved');

    const visible = await request(app).get(`/api/reviews/product/${product._id}`);
    expect(visible.body.reviews).toHaveLength(1);
    expect(visible.body.summary).toEqual({ average: 5, count: 1 });
    expect((await Product.findById(product._id)).rating).toBe(5);
    expect((await Product.findById(product._id)).numReviews).toBe(1);
    expect(
      await AuditLog.findOne({ action: 'review.moderated', entityId: created.body.review._id })
    ).toBeTruthy();
  });

  it('allows only one review per customer and product', async () => {
    const seller = await makeSeller('review.duplicate.seller@example.com');
    const product = await makeProduct(seller);
    const customer = await makeUser('customer', 'review.duplicate@example.com', 'Repeat Buyer');
    await makeDeliveredOrder(customer, product);

    const first = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer.token}`)
      .send(reviewBody(product));
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ ...reviewBody(product), rating: 4 });
    expect(second.status).toBe(409);
    expect(await Review.countDocuments()).toBe(1);
  });

  it("prevents a seller from replying to another seller's product review", async () => {
    const owner = await makeSeller('review.reply.owner@example.com', 'Owner');
    const other = await makeSeller('review.reply.other@example.com', 'Other');
    const customer = await makeUser('customer', 'review.reply.customer@example.com', 'Reply Buyer');
    const admin = await makeUser('admin', 'review.reply.admin@example.com', 'Reply Admin');
    const product = await makeProduct(owner);
    await makeDeliveredOrder(customer, product);

    const created = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer.token}`)
      .send(reviewBody(product));
    const reviewId = created.body.review._id;
    expect(created.status).toBe(201);

    const denied = await request(app)
      .post(`/api/reviews/${reviewId}/reply`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ text: 'Thanks for shopping elsewhere' });
    expect(denied.status).toBe(403);

    const allowed = await request(app)
      .post(`/api/reviews/${reviewId}/reply`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ text: 'Thank you for your feedback!' });
    expect(allowed.status).toBe(200);
    expect(allowed.body.review.reply.text).toBe('Thank you for your feedback!');

    const adminReply = await request(app)
      .post(`/api/reviews/${reviewId}/reply`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ text: 'Admin follow-up on this review' });
    expect(adminReply.status).toBe(200);
    expect(await AuditLog.countDocuments({ action: 'review.replied', entityId: reviewId })).toBe(2);
  });
});
