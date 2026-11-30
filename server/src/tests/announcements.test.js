import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import announcementRoutes from '../routes/announcementRoutes.js';
import errorHandler from '../middleware/error.js';
import User from '../models/User.js';
import Announcement from '../models/Announcement.js';
import AuditLog from '../models/AuditLog.js';
import { generateToken } from '../middleware/auth.js';

const app = express();
app.use(express.json());
app.use('/api/announcements', announcementRoutes);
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

const seed = (overrides = {}) =>
  Announcement.create({
    title: 'Platform notice',
    body: 'This is a sufficiently long announcement body.',
    audience: 'all',
    isActive: true,
    ...overrides,
  });

describe('announcement visibility', () => {
  it('hides inactive, expired and not-yet-started announcements', async () => {
    await seed({ title: 'Everyone notice' });
    await seed({ title: 'Seller notice', audience: 'seller' });
    await seed({ title: 'Customer notice', audience: 'customer' });
    await seed({ title: 'Draft notice', isActive: false });
    await seed({ title: 'Expired notice', endsAt: new Date(Date.now() - 86_400_000) });
    await seed({ title: 'Future notice', startsAt: new Date(Date.now() + 86_400_000) });

    const res = await request(app).get('/api/announcements');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const titles = res.body.announcements.map((item) => item.title);
    expect(titles).toHaveLength(3);
    expect(titles).toContain('Everyone notice');
    expect(titles).not.toContain('Draft notice');
    expect(titles).not.toContain('Expired notice');
    expect(titles).not.toContain('Future notice');
  });

  it('filters by audience while always including announcements for everyone', async () => {
    await seed({ title: 'For everyone' });
    await seed({ title: 'For sellers', audience: 'seller' });
    await seed({ title: 'For customers', audience: 'customer' });

    const sellers = await request(app).get('/api/announcements?audience=seller');
    expect(sellers.status).toBe(200);
    const sellerTitles = sellers.body.announcements.map((item) => item.title);
    expect(sellerTitles).toContain('For everyone');
    expect(sellerTitles).toContain('For sellers');
    expect(sellerTitles).not.toContain('For customers');

    const customers = await request(app).get('/api/announcements?audience=customer');
    expect(customers.body.announcements.map((item) => item.title)).toEqual(
      expect.arrayContaining(['For everyone', 'For customers'])
    );
    expect(customers.body.announcements.map((item) => item.title)).not.toContain('For sellers');
  });

  it('returns 404 for a public request for a hidden announcement but lists it for admins', async () => {
    const admin = await makeUser('Announcement Admin', 'admin');
    const customer = await makeUser('Announcement Customer', 'CUSTOMER');
    const hidden = await seed({ title: 'Hidden notice', isActive: false });

    const publicRead = await request(app).get(`/api/announcements/${hidden._id}`);
    expect(publicRead.status).toBe(404);

    const denied = await request(app)
      .get('/api/announcements/admin')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(denied.status).toBe(403);

    const adminList = await request(app)
      .get('/api/announcements/admin')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.announcements).toHaveLength(1);
  });
});

describe('announcement admin operations', () => {
  it('restricts create/update/delete to admins and audits changes', async () => {
    const admin = await makeUser('Notice Admin', 'admin');
    const seller = await makeUser('Notice Seller', 'SELLER');

    const payload = {
      title: 'New marketplace feature',
      body: 'We have launched a new feature for all sellers and customers.',
      audience: 'seller',
      isActive: true,
    };

    const denied = await request(app)
      .post('/api/announcements')
      .set('Authorization', `Bearer ${seller.token}`)
      .send(payload);
    expect(denied.status).toBe(403);

    const created = await request(app)
      .post('/api/announcements')
      .set('Authorization', `Bearer ${admin.token}`)
      .send(payload);
    expect(created.status).toBe(201);
    const id = created.body.announcement._id;

    const updated = await request(app)
      .put(`/api/announcements/${id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ isActive: false });
    expect(updated.status).toBe(200);
    expect(updated.body.announcement.isActive).toBe(false);

    const hiddenAgain = await request(app).get(`/api/announcements/${id}`);
    expect(hiddenAgain.status).toBe(404);

    const deleted = await request(app)
      .delete(`/api/announcements/${id}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(deleted.status).toBe(200);
    expect(await Announcement.findById(id)).toBeNull();

    const actions = await AuditLog.find({ action: { $in: ['announcement.created', 'announcement.updated', 'announcement.deleted'] } })
      .select('action')
      .lean();
    expect(actions.map((entry) => entry.action)).toEqual(
      expect.arrayContaining(['announcement.created', 'announcement.updated', 'announcement.deleted'])
    );
  });

  it('rejects an end date that is not after the start date', async () => {
    const admin = await makeUser('Date Admin', 'admin');
    const res = await request(app)
      .post('/api/announcements')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        title: 'Bad date range',
        body: 'The end date is earlier than the start date here.',
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        endsAt: new Date(Date.now()).toISOString(),
      });
    expect(res.status).toBe(400);
  });
});
