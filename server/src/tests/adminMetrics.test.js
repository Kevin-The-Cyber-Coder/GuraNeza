import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';
import { generateToken } from '../middleware/auth.js';
import { notifyAdmins } from '../services/notifications.js';

const makeUser = (email, role, overrides = {}) =>
  User.create({ name: `User ${email}`, email, password: 'Passw0rd', role, ...overrides });

// Insert directly so genuinely legacy role strings survive the model's normalization hook.
const insertLegacyUser = async (email, role, isActive = true) => {
  const result = await User.collection.insertOne({
    name: `Legacy ${email}`,
    email,
    password: 'legacy-hash',
    role,
    isActive,
    accountStatus: isActive ? 'active' : 'disabled',
    tokenVersion: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return result.insertedId;
};

describe('admin role normalization', () => {
  it('notifies canonical and legacy administrators only', async () => {
    const canonical = await makeUser('canonical.admin@example.com', 'SUPER_ADMIN');
    const legacyAdmin = await insertLegacyUser('legacy.admin@example.com', 'admin');
    const legacySuperAdmin = await insertLegacyUser('legacy.super@example.com', 'super_admin');
    const customer = await makeUser('notify.customer@example.com', 'CUSTOMER');
    const inactive = await insertLegacyUser('inactive.admin@example.com', 'admin', false);

    const created = await notifyAdmins({
      type: 'test.notification',
      title: 'Test notification',
      message: 'A test message',
    });

    const recipients = created.map((notification) => String(notification.recipient));
    expect(recipients).toContain(String(canonical._id));
    expect(recipients).toContain(String(legacyAdmin));
    expect(recipients).toContain(String(legacySuperAdmin));
    expect(recipients).not.toContain(String(customer._id));
    expect(recipients).not.toContain(String(inactive));
  });

  it('counts canonical and legacy customer roles in dashboard stats', async () => {
    const admin = await makeUser('metrics.admin@example.com', 'SUPER_ADMIN');
    await makeUser('customer.canonical@example.com', 'CUSTOMER');
    await insertLegacyUser('customer.legacy@example.com', 'customer');
    await insertLegacyUser('customer.user@example.com', 'user');
    await makeUser('metrics.seller@example.com', 'SELLER');

    const res = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${generateToken(admin._id, admin.tokenVersion)}`);

    expect(res.status).toBe(200);
    expect(res.body.stats.customers).toBe(3);
  });
});
