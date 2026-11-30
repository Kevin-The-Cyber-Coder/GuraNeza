import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';
import AuditLog from '../models/AuditLog.js';
import NotificationPreference from '../models/NotificationPreference.js';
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

const auth = (session) => `Bearer ${session.token}`;

describe('notification preferences', () => {
  it('creates defaults on demand and keeps preferences isolated per user', async () => {
    const first = await makeUser('customer', 'prefs.first@example.com', 'First User');
    const second = await makeUser('customer', 'prefs.second@example.com', 'Second User');

    const initial = await request(app)
      .get('/api/notification-preferences')
      .set('Authorization', auth(first));
    expect(initial.status).toBe(200);
    expect(initial.body.preferences.channels).toMatchObject({ email: true, inApp: true });
    expect(initial.body.preferences.categories).toMatchObject({ orderUpdates: true });

    const updated = await request(app)
      .put('/api/notification-preferences')
      .set('Authorization', auth(first))
      .send({ channels: { email: false }, categories: { promotions: true } });
    expect(updated.status).toBe(200);
    expect(updated.body.preferences.channels.email).toBe(false);
    expect(updated.body.preferences.categories.promotions).toBe(true);

    const reread = await request(app)
      .get('/api/notification-preferences')
      .set('Authorization', auth(first));
    expect(reread.body.preferences.channels.email).toBe(false);

    const other = await request(app)
      .get('/api/notification-preferences')
      .set('Authorization', auth(second));
    expect(other.status).toBe(200);
    expect(other.body.preferences.channels.email).toBe(true);
    expect(other.body.preferences.categories.promotions).toBe(true);
    expect(String(other.body.preferences.user)).toBe(String(second.user._id));

    expect(await NotificationPreference.countDocuments()).toBe(2);
    const audit = await AuditLog.findOne({ action: 'notificationPreference.updated' });
    expect(audit).toBeTruthy();
    expect(String(audit.actor)).toBe(String(first.user._id));
  });

  it('allows every authenticated role and rejects guests and invalid values', async () => {
    const seller = await makeUser('seller', 'prefs.seller@example.com', 'Prefs Seller');
    const admin = await makeUser('admin', 'prefs.admin@example.com', 'Prefs Admin');

    expect((await request(app).get('/api/notification-preferences')).status).toBe(401);
    expect(
      (await request(app).get('/api/notification-preferences').set('Authorization', auth(seller)))
        .status
    ).toBe(200);
    expect(
      (await request(app).get('/api/notification-preferences').set('Authorization', auth(admin)))
        .status
    ).toBe(200);

    const invalid = await request(app)
      .put('/api/notification-preferences')
      .set('Authorization', auth(seller))
      .send({ channels: { email: 'no' } });
    expect(invalid.status).toBe(400);

    const empty = await request(app)
      .put('/api/notification-preferences')
      .set('Authorization', auth(seller))
      .send({});
    expect(empty.status).toBe(400);
  });
});
