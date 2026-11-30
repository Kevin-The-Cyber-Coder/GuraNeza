import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import promotionRoutes from '../routes/promotionRoutes.js';
import errorHandler from '../middleware/error.js';
import User from '../models/User.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Promotion from '../models/Promotion.js';
import CouponRedemption from '../models/CouponRedemption.js';
import { generateToken } from '../middleware/auth.js';
import { validatePromoCode, redeemPromoCode } from '../services/promotions.js';

const app = express();
app.use(express.json());
app.use('/api/promotions', promotionRoutes);
app.use('/api', (_req, res) => res.status(404).json({ success: false, message: 'Not found' }));
app.use(errorHandler);

const makeUser = (role, email) =>
  User.create({ name: `Promotion ${role}`, email, password: 'PromotionPass1', role });
const tokenFor = (user) => generateToken(user._id, user.tokenVersion);
const makeProduct = (seller) =>
  Product.create({
    name: 'Promotion Test Item',
    description: 'Used by promotion security tests',
    price: 10000,
    stock: 5,
    category: 'Fashion',
    status: 'published',
    seller: seller || null,
  });
const dates = () => ({
  startsAt: new Date(Date.now() - 60_000).toISOString(),
  endsAt: new Date(Date.now() + 86_400_000).toISOString(),
});

const makePromo = (overrides = {}) =>
  Promotion.create({
    code: 'BASE10',
    type: 'percentage',
    value: 10,
    scope: 'platform',
    sellerId: null,
    minSubtotal: 0,
    maxUses: 10,
    usedCount: 0,
    status: 'active',
    ...dates(),
    ...overrides,
  });

const makeOrder = (user) =>
  Order.create({
    user: user._id,
    customer: { name: 'Promo Buyer', email: 'promo.buyer@example.com', phone: '+250788333444' },
    shipping: { address: 'KG 3 Street', city: 'Kigali', country: 'Rwanda' },
    items: [{ product: '507f1f77bcf86cd799439033', name: 'Promo Item', price: 10000, quantity: 1 }],
    pricing: { subtotal: 10000, shippingFee: 2000, discount: 0, total: 12000 },
    paymentMethod: 'mobile-money',
  });

describe('promotion security', () => {
  it('keeps seller promotions scoped to their owner and rejects usedCount injection', async () => {
    const seller = await makeUser('seller', 'promo.seller@example.com');
    const otherSeller = await makeUser('seller', 'promo.other@example.com');
    const admin = await makeUser('admin', 'promo.admin@example.com');
    const own = await makePromo({
      code: 'OWN10',
      scope: 'seller',
      sellerId: seller._id,
    });

    const created = await request(app)
      .post('/api/promotions')
      .set('Authorization', `Bearer ${tokenFor(seller)}`)
      .send({
        code: 'SELLER5',
        type: 'fixed',
        value: 500,
        scope: 'seller',
        sellerId: String(seller._id),
        usedCount: 999,
        maxUses: 5,
        ...dates(),
      });
    expect(created.status).toBe(201);
    expect(created.body.promotion.sellerId).toBe(String(seller._id));
    expect(created.body.promotion.usedCount).toBe(0);

    const escalated = await request(app)
      .post('/api/promotions')
      .set('Authorization', `Bearer ${tokenFor(seller)}`)
      .send({ code: 'ESCALATE', type: 'fixed', value: 500, scope: 'platform', ...dates() });
    expect(escalated.status).toBe(403);

    const denied = await request(app)
      .put(`/api/promotions/${own._id}`)
      .set('Authorization', `Bearer ${tokenFor(otherSeller)}`)
      .send({ value: 25 });
    expect(denied.status).toBe(403);
    expect((await Promotion.findById(own._id)).value).toBe(10);

    const ownerUpdate = await request(app)
      .put(`/api/promotions/${own._id}`)
      .set('Authorization', `Bearer ${tokenFor(seller)}`)
      .send({ value: 25, scope: 'platform' });
    expect(ownerUpdate.status).toBe(403);

    const adminUpdate = await request(app)
      .put(`/api/promotions/${own._id}`)
      .set('Authorization', `Bearer ${tokenFor(admin)}`)
      .send({ value: 25 });
    expect(adminUpdate.status).toBe(200);
    expect((await Promotion.findById(own._id)).value).toBe(25);

    const sellerList = await request(app)
      .get('/api/promotions')
      .set('Authorization', `Bearer ${tokenFor(seller)}`);
    expect(sellerList.status).toBe(200);
    expect(sellerList.body.promotions.every((p) => p.sellerId === String(seller._id))).toBe(true);

    const adminList = await request(app)
      .get('/api/promotions')
      .set('Authorization', `Bearer ${tokenFor(admin)}`);
    expect(adminList.body.promotions).toHaveLength(2);
  });

  it('computes discounts safely and rejects inactive or exhausted codes', async () => {
    const customer = await makeUser('customer', 'promo.customer@example.com');
    const product = await makeProduct(null);
    const order = await makeOrder(customer);
    const active = await makePromo({
      code: 'SAVE10',
      productIds: [product._id],
      maxUses: 1,
    });
    const items = [{ product: product._id, price: 10000, quantity: 1 }];

    const checked = await validatePromoCode({
      code: 'save10',
      subtotal: 10000,
      items,
      session: null,
    });
    expect(checked.discount).toBe(1000);
    expect(checked.total).toBe(9000);

    const endpoint = await request(app)
      .post('/api/promotions/validate')
      .set('Authorization', `Bearer ${tokenFor(customer)}`)
      .send({ code: 'SAVE10', items, subtotal: 10000 });
    expect(endpoint.status).toBe(200);
    expect(endpoint.body.discount).toBe(1000);
    expect(endpoint.body.total).toBe(9000);

    await expect(
      validatePromoCode({ code: 'SAVE10', subtotal: 500, items, session: null })
    ).rejects.toMatchObject({ statusCode: 400 });

    const redeemed = await redeemPromoCode({
      promotion: active,
      user: customer._id,
      order: order._id,
      discount: checked.discount,
      session: null,
    });
    expect(redeemed.promotion.usedCount).toBe(1);
    expect(await CouponRedemption.countDocuments()).toBe(1);

    await expect(
      redeemPromoCode({
        promotion: active,
        user: customer._id,
        order: order._id,
        discount: 1000,
        session: null,
      })
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(
      validatePromoCode({ code: 'SAVE10', subtotal: 10000, items, session: null })
    ).rejects.toMatchObject({ statusCode: 409 });

    const inactive = await makePromo({ code: 'OFF10', status: 'inactive' });
    expect(inactive.status).toBe('inactive');
    await expect(
      validatePromoCode({ code: 'OFF10', subtotal: 10000, items, session: null })
    ).rejects.toMatchObject({ statusCode: 400 });

    const capped = await makePromo({ code: 'BIG500', type: 'fixed', value: 5000 });
    expect(capped.type).toBe('fixed');
    const cappedResult = await validatePromoCode({
      code: 'BIG500',
      subtotal: 500,
      items,
      session: null,
    });
    expect(cappedResult.discount).toBe(500);
    expect(cappedResult.total).toBe(0);

    const expired = await makePromo({
      code: 'OLD10',
      startsAt: new Date(Date.now() - 172_800_000),
      endsAt: new Date(Date.now() - 86_400_000),
    });
    await expect(
      validatePromoCode({ code: 'OLD10', subtotal: 10000, items, session: null })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('publishes only in-date promotions with uses remaining', async () => {
    const seller = await makeUser('seller', 'promo.shopowner@example.com');
    const product = await makeProduct(seller);
    const active = await makePromo({ code: 'LIVE10' });
    await makePromo({ code: 'HIDDEN10', status: 'inactive' });
    await makePromo({ code: 'USED10', maxUses: 1, usedCount: 1 });
    await makePromo({
      code: 'SHOP10',
      scope: 'seller',
      sellerId: seller._id,
      productIds: [product._id],
    });

    const all = await request(app).get('/api/promotions/active');
    expect(all.status).toBe(200);
    const codes = all.body.promotions.map((promotion) => promotion.code);
    expect(codes).toContain(active.code);
    expect(codes).toContain('SHOP10');
    expect(codes).not.toContain('HIDDEN10');
    expect(codes).not.toContain('USED10');

    const filtered = await request(app).get('/api/promotions/active').query({ seller: String(seller._id) });
    expect(filtered.status).toBe(200);
    expect(filtered.body.promotions.map((p) => p.code)).toContain('SHOP10');
    expect(filtered.body.promotions.map((p) => p.code)).toContain('LIVE10');
  });
});
