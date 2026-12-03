import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import adRoutes from '../routes/advertisementRoutes.js';
import errorHandler from '../middleware/error.js';
import User from '../models/User.js';
import Advertisement from '../models/Advertisement.js';
import { generateToken } from '../middleware/auth.js';

const app = express();
app.use(express.json());
app.use('/api/advertisements', adRoutes);
app.use(errorHandler);

const makeUser = (role, email) => User.create({ name: `A ${role}`, email, password: 'AdvertPass1', role });
const tokenFor = (u) => generateToken(u._id, u.tokenVersion);

describe('advertisements', () => {
  it('exposes only live ads publicly and restricts writes to admin', async () => {
    const admin = await makeUser('admin', 'ad-admin@example.com');
    const seller = await makeUser('seller', 'ad-seller@example.com');
    await Advertisement.create({ title: 'Live', active: true, createdBy: admin._id });
    await Advertisement.create({ title: 'Inactive', active: false, createdBy: admin._id });
    await Advertisement.create({ title: 'Future', active: true, startsAt: new Date(Date.now() + 86400000), createdBy: admin._id });

    const pub = await request(app).get('/api/advertisements');
    expect(pub.status).toBe(200);
    expect(pub.body.advertisements).toHaveLength(1);
    expect(pub.body.advertisements[0].title).toBe('Live');

    const forbidden = await request(app).post('/api/advertisements').set('Authorization', `Bearer ${tokenFor(seller)}`).send({ title: 'Nope' });
    expect(forbidden.status).toBe(403);

    const created = await request(app)
      .post('/api/advertisements')
      .set('Authorization', `Bearer ${tokenFor(admin)}`)
      .send({ title: 'Banner', placement: 'home_banner', active: true });
    expect(created.status).toBe(201);
    expect(created.body.advertisement.title).toBe('Banner');
  });
});
