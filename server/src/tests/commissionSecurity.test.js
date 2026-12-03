import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import commissionRoutes from '../routes/commissionRoutes.js';
import errorHandler from '../middleware/error.js';
import User from '../models/User.js';
import CommissionPolicy from '../models/CommissionPolicy.js';
import { generateToken } from '../middleware/auth.js';

const app = express();
app.use(express.json());
app.use('/api/commissions', commissionRoutes);
app.use(errorHandler);

const makeUser = (role, email) => User.create({ name: `C ${role}`, email, password: 'CommissionPass1', role });
const tokenFor = (u) => generateToken(u._id, u.tokenVersion);

describe('commission policies', () => {
  it('requires admin and validates payload', async () => {
    const seller = await makeUser('seller', 'c-seller@example.com');
    const admin = await makeUser('admin', 'c-admin@example.com');
    const sellerToken = tokenFor(seller);
    const adminToken = tokenFor(admin);

    expect((await request(app).get('/api/commissions').set('Authorization', `Bearer ${sellerToken}`)).status).toBe(403);

    const bad = await request(app)
      .post('/api/commissions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ scope: 'seller', ratePercent: 10 });
    expect(bad.status).toBe(400);

    const ok = await request(app)
      .post('/api/commissions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ scope: 'platform', ratePercent: 5, active: true, notes: 'Default' });
    expect(ok.status).toBe(201);
    expect(ok.body.policy.scope).toBe('platform');
    expect(await CommissionPolicy.countDocuments()).toBe(1);
  });

  it('deactivates previous active platform policy', async () => {
    const admin = await makeUser('admin', 'c-admin2@example.com');
    const token = tokenFor(admin);
    const a = await request(app).post('/api/commissions').set('Authorization', `Bearer ${token}`).send({ scope: 'platform', ratePercent: 5, active: true });
    expect(a.status).toBe(201);
    const b = await request(app).post('/api/commissions').set('Authorization', `Bearer ${token}`).send({ scope: 'platform', ratePercent: 7, active: true });
    expect(b.status).toBe(201);
    const policies = await CommissionPolicy.find({ scope: 'platform' }).lean();
    expect(policies.filter((p) => p.active)).toHaveLength(1);
    expect(policies.find((p) => p.active).ratePercent).toBe(7);
  });
});
