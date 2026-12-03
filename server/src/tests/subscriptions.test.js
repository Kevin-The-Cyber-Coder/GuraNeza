import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import subscriptionRoutes from '../routes/subscriptionRoutes.js';
import errorHandler from '../middleware/error.js';
import User from '../models/User.js';
import SubscriptionPlan from '../models/SubscriptionPlan.js';
import SellerSubscription from '../models/SellerSubscription.js';
import { generateToken } from '../middleware/auth.js';

const app = express();
app.use(express.json());
app.use('/api/subscriptions', subscriptionRoutes);
app.use(errorHandler);

const makeUser = async (name, role) => {
  const user = await User.create({
    name,
    email: `${name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
    password: 'Passw0rd',
    role,
    isActive: true,
  });
  return { user, token: generateToken(user._id) };
};

const planPayload = (overrides = {}) => ({
  name: 'Starter plan',
  code: 'starter plan',
  description: 'A plan for new sellers getting started.',
  price: 15000,
  billingCycle: 'monthly',
  features: ['List up to 20 products', 'Basic analytics'],
  isActive: true,
  ...overrides,
});

const createPlan = async (token, overrides = {}) => {
  const res = await request(app)
    .post('/api/subscriptions/plans')
    .set('Authorization', `Bearer ${token}`)
    .send(planPayload(overrides));
  expect(res.status).toBe(201);
  return res.body.plan;
};

describe('subscription plans', () => {
  it('reports an empty public list honestly and restricts plan writes to admins', async () => {
    const admin = await makeUser('Plan Admin', 'admin');
    const seller = await makeUser('Plan Seller', 'SELLER');

    const empty = await request(app).get('/api/subscriptions/plans');
    expect(empty.status).toBe(200);
    expect(empty.body.plans).toEqual([]);

    const denied = await request(app)
      .post('/api/subscriptions/plans')
      .set('Authorization', `Bearer ${seller.token}`)
      .send(planPayload());
    expect(denied.status).toBe(403);

    const plan = await createPlan(admin.token);
    expect(plan.code).toBe('STARTER-PLAN');

    const duplicate = await request(app)
      .post('/api/subscriptions/plans')
      .set('Authorization', `Bearer ${admin.token}`)
      .send(planPayload({ code: 'starter-plan' }));
    expect(duplicate.status).toBe(409);

    await createPlan(admin.token, { name: 'Hidden plan', code: 'HIDDEN', isActive: false });
    const publicPlans = await request(app).get('/api/subscriptions/plans');
    expect(publicPlans.body.plans).toHaveLength(1);
    expect(publicPlans.body.plans[0].code).toBe('STARTER-PLAN');

    const allPlans = await request(app)
      .get('/api/subscriptions/plans/admin')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(allPlans.status).toBe(200);
    expect(allPlans.body.plans).toHaveLength(2);
  });

  it('allows admin plan updates/deletes only', async () => {
    const admin = await makeUser('Plan Editor', 'admin');
    const seller = await makeUser('Plan Viewer', 'SELLER');
    const plan = await createPlan(admin.token);

    const denied = await request(app)
      .put(`/api/subscriptions/plans/${plan._id}`)
      .set('Authorization', `Bearer ${seller.token}`)
      .send({ price: 1000 });
    expect(denied.status).toBe(403);

    const updated = await request(app)
      .put(`/api/subscriptions/plans/${plan._id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ price: 20000 });
    expect(updated.status).toBe(200);
    expect(updated.body.plan.price).toBe(20000);

    const deleteDenied = await request(app)
      .delete(`/api/subscriptions/plans/${plan._id}`)
      .set('Authorization', `Bearer ${seller.token}`);
    expect(deleteDenied.status).toBe(403);

    const deleted = await request(app)
      .delete(`/api/subscriptions/plans/${plan._id}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(deleted.status).toBe(200);
    expect(await SubscriptionPlan.findById(plan._id)).toBeNull();
  });
});

describe('seller subscriptions', () => {
  it('starts pending_activation, cannot be self-activated, and only admins can approve', async () => {
    const admin = await makeUser('Sub Admin', 'admin');
    const seller = await makeUser('Sub Seller', 'SELLER');
    const plan = await createPlan(admin.token);

    const none = await request(app)
      .get('/api/subscriptions/mine')
      .set('Authorization', `Bearer ${seller.token}`);
    expect(none.status).toBe(200);
    expect(none.body.subscription).toBeNull();

    const customerToken = generateToken((await makeUser('Sub Customer', 'CUSTOMER')).user._id);
    const customerDenied = await request(app)
      .post('/api/subscriptions/subscribe')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ planId: plan._id });
    expect(customerDenied.status).toBe(403);

    const requested = await request(app)
      .post('/api/subscriptions/subscribe')
      .set('Authorization', `Bearer ${seller.token}`)
      .send({ planId: plan._id });
    expect(requested.status).toBe(201);
    expect(requested.body.subscription.status).toBe('pending_activation');
    const stored = await SellerSubscription.findById(requested.body.subscription._id);
    expect(stored.status).toBe('pending_activation');
    expect(stored.activatedAt).toBeNull();
    expect(stored.toObject()).not.toHaveProperty('isPaid');

    const mine = await request(app)
      .get('/api/subscriptions/mine')
      .set('Authorization', `Bearer ${seller.token}`);
    expect(mine.status).toBe(200);
    expect(mine.body.subscription.status).toBe('pending_activation');
    expect(mine.body.subscription.plan.code).toBe('STARTER-PLAN');

    const selfActivate = await request(app)
      .patch(`/api/subscriptions/${stored._id}/status`)
      .set('Authorization', `Bearer ${seller.token}`)
      .send({ status: 'active' });
    expect(selfActivate.status).toBe(403);
    expect((await SellerSubscription.findById(stored._id)).status).toBe('pending_activation');

    const approved = await request(app)
      .patch(`/api/subscriptions/${stored._id}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'active' });
    expect(approved.status).toBe(200);
    expect(approved.body.subscription.status).toBe('active');
    expect(approved.body.subscription.activatedAt).toBeTruthy();

    const all = await request(app)
      .get('/api/subscriptions')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(all.status).toBe(200);
    expect(all.body.subscriptions).toHaveLength(1);
    expect(all.body.subscriptions[0].seller.email).toBe('sub.seller@example.com');
    expect(all.body.subscriptions[0].plan.code).toBe('STARTER-PLAN');
  });

  it('rejects a subscription request without a valid plan', async () => {
    const seller = await makeUser('Bad Plan Seller', 'SELLER');
    const missing = await request(app)
      .post('/api/subscriptions/subscribe')
      .set('Authorization', `Bearer ${seller.token}`)
      .send({});
    expect(missing.status).toBe(400);

    const unknown = await request(app)
      .post('/api/subscriptions/subscribe')
      .set('Authorization', `Bearer ${seller.token}`)
      .send({ planId: '000000000000000000000000' });
    expect(unknown.status).toBe(404);
  });
});
