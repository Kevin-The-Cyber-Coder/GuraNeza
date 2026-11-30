import request from 'supertest';
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';
import AuditLog from '../models/AuditLog.js';
import env from '../config/env.js';
import { generateToken } from '../middleware/auth.js';

const CUSTOMER = {
  name: 'Security Customer',
  email: 'security.customer@example.com',
  password: 'Passw0rd',
};

const APPLICATION = {
  fullName: 'Applicant',
  phone: '+250788000000',
  businessName: 'Applicant Crafts',
  businessLocation: 'Kigali',
  businessDescription: 'A business description that is long enough to pass validation.',
  businessCategory: 'Fashion',
  reason: 'I want to sell products on GuraNeza marketplace and grow my business.',
};

// Insert directly so genuinely legacy role strings survive the model's normalization hook.
const insertLegacyUser = async (email, role) => {
  await User.collection.insertOne({
    name: `Existing ${role}`,
    email,
    password: 'legacy-hash',
    role,
    isActive: true,
    accountStatus: 'active',
    tokenVersion: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
};

describe('token version security', () => {
  it('rejects legacy JWTs that have no version claim', async () => {
    const user = await User.create(CUSTOMER);
    const legacyToken = jwt.sign({ id: String(user._id) }, env.JWT_SECRET, { expiresIn: '1h' });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${legacyToken}`);

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  it('rejects a token whose version does not match the user', async () => {
    const user = await User.create(CUSTOMER);
    const token = generateToken(user._id, user.tokenVersion + 1);

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_REVOKED');
  });

  it('increments tokenVersion when a password changes and treats pending as inactive', async () => {
    const user = await User.create({ ...CUSTOMER, accountStatus: 'active' });
    const originalVersion = user.tokenVersion;

    user.password = 'NewPassw0rd';
    await user.save();

    const afterPassword = await User.findById(user._id);
    expect(afterPassword.tokenVersion).toBe(originalVersion + 1);

    afterPassword.accountStatus = 'pending';
    await afterPassword.save();
    expect(afterPassword.isActive).toBe(false);
  });
});

describe('login and audit behavior', () => {
  it('records failed and successful sign-in attempts', async () => {
    const registration = await request(app).post('/api/auth/register').send(CUSTOMER);
    expect(registration.status).toBe(201);
    const userId = registration.body.user.id;

    const failed = await request(app)
      .post('/api/auth/login')
      .send({ email: CUSTOMER.email, password: 'WrongPass1' });
    expect(failed.status).toBe(401);

    const failureAudit = await AuditLog.findOne({ action: 'auth.login', outcome: 'failure' });
    expect(failureAudit).toBeTruthy();
    expect(failureAudit.metadata.email).toBe(CUSTOMER.email);

    const success = await request(app)
      .post('/api/auth/login')
      .send({ email: CUSTOMER.email, password: CUSTOMER.password });
    expect(success.status).toBe(200);

    const successAudit = await AuditLog.findOne({
      action: 'auth.login',
      outcome: 'success',
      actor: userId,
    });
    expect(successAudit).toBeTruthy();
  });

  it('does not activate an inactive seller during login', async () => {
    const seller = await User.create({
      name: 'Pending Seller',
      email: 'pending.security.seller@example.com',
      password: 'Passw0rd',
      role: 'SELLER',
      isActive: false,
      accountStatus: 'pending',
      mustChangePassword: true,
    });

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: seller.email, password: 'Passw0rd' });

    expect(login.status).toBe(403);
    expect(login.body.message).toMatch(/not active/i);
    expect(login.body.message).not.toMatch(/temporary credential/i);

    const unchanged = await User.findById(seller._id);
    expect(unchanged.isActive).toBe(false);
    expect(unchanged.accountStatus).toBe('pending');
    expect(unchanged.mustChangePassword).toBe(true);
  });

  it('blocks existing sellers and administrators from reapplying', async () => {
    const roles = ['SELLER', 'seller', 'admin', 'SUPER_ADMIN'];

    for (const [index, role] of roles.entries()) {
      const email = `existing.${index}@example.com`;
      if (role === 'SELLER') {
        await User.create({ name: 'Existing seller', email, password: 'Passw0rd', role });
      } else {
        await insertLegacyUser(email, role);
      }

      const res = await request(app)
        .post('/api/seller-applications')
        .send({ ...APPLICATION, email });

      expect(res.status).toBe(409);
    }
  });
});
