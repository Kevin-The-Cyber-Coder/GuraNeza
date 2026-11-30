import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';
import { generateToken } from '../middleware/auth.js';

const APPLICATION = {
  fullName: 'Temp Seller',
  email: 'tempseller@example.com',
  phone: '+250788000000',
  businessName: 'Temp Seller Crafts',
  businessLocation: 'Kigali',
  businessDescription: 'A business description that is long enough to pass validation.',
  businessCategory: 'Fashion',
  reason: 'I want to sell products on GuraNeza marketplace and grow my business.',
};

const CUSTOMER = {
  name: 'Token Customer',
  email: 'token.customer@example.com',
  password: 'Passw0rd',
};

const createAdminToken = async () => {
  const admin = await User.create({
    name: 'Admin',
    email: 'admin-temp@example.com',
    password: 'AdminPass1',
    role: 'admin',
    isActive: true,
  });
  return generateToken(admin._id, admin.tokenVersion);
};

const approveApplication = async () => {
  const token = await createAdminToken();
  const submitted = await request(app).post('/api/seller-applications').send(APPLICATION);
  expect(submitted.status).toBe(201);

  return request(app)
    .patch(`/api/seller-applications/${submitted.body.application.id}/approve`)
    .set('Authorization', `Bearer ${token}`);
};

const activationToken = (approval) => new URL(approval.body.activationUrl).searchParams.get('token');

describe('seller onboarding without temporary credentials', () => {
  it('never returns password fields or credential messages on approval', async () => {
    const approval = await approveApplication();

    expect(approval.status).toBe(200);
    expect(approval.body).not.toHaveProperty('temporaryPassword');
    expect(approval.body).not.toHaveProperty('temporaryCredentials');
    expect(JSON.stringify(approval.body)).not.toMatch(/temporaryPassword|temporaryCredentials/);
    expect(approval.body.message).not.toMatch(/credential/i);
    expect(approval.body.activationUrl).toContain('/seller/activate?token=');
  });

  it('keeps a brand-new seller inactive and unable to log in', async () => {
    const approval = await approveApplication();
    expect(approval.status).toBe(200);

    const seller = await User.findOne({ email: APPLICATION.email }).select('+password');
    expect(seller.isActive).toBe(false);
    expect(await seller.matchPassword('GuessPass1')).toBe(false);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: APPLICATION.email, password: 'GuessPass1' });
    expect(login.status).toBe(401);
  });

  it('does not reset an existing password on approval and still blocks login', async () => {
    await request(app).post('/api/auth/register').send({ ...CUSTOMER, email: APPLICATION.email, password: 'Customer1' });
    const before = await User.findOne({ email: APPLICATION.email }).select('+password');

    const approval = await approveApplication();
    expect(approval.status).toBe(200);

    const after = await User.findOne({ email: APPLICATION.email }).select('+password');
    expect(after.password).toBe(before.password);
    expect(after.isActive).toBe(false);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: APPLICATION.email, password: 'Customer1' });
    expect(login.status).toBe(403);
    expect(login.body.message).toMatch(/not active/i);
    expect(login.body.message).not.toMatch(/temporary credential/i);
    expect(after.isActive).toBe(false);
  });

  it('sets a chosen password and activates the account through the activation link', async () => {
    const approval = await approveApplication();
    const token = activationToken(approval);

    const activated = await request(app)
      .post('/api/seller-invitations/activate')
      .send({ token, password: 'NewPass1', confirmPassword: 'NewPass1' });
    expect(activated.status).toBe(200);
    expect(activated.body.user.isActive).toBe(true);
    expect(activated.body.token).toBeTruthy();

    const seller = await User.findOne({ email: APPLICATION.email }).select('+password');
    expect(seller.isActive).toBe(true);
    expect(await seller.matchPassword('NewPass1')).toBe(true);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: APPLICATION.email, password: 'NewPass1' });
    expect(login.status).toBe(200);
    expect(login.body.user.isActive).toBe(true);
  });

  it('invalidates the token on logout', async () => {
    const registration = await request(app).post('/api/auth/register').send(CUSTOMER);
    const token = registration.body.token;
    const headers = { Authorization: `Bearer ${token}` };

    expect((await request(app).get('/api/auth/me').set(headers)).status).toBe(200);

    const logout = await request(app).post('/api/auth/logout').set(headers);
    expect(logout.status).toBe(200);
    expect(logout.body.success).toBe(true);

    const afterLogout = await request(app).get('/api/auth/me').set(headers);
    expect(afterLogout.status).toBe(401);
    expect(afterLogout.body.code).toBe('TOKEN_REVOKED');

    expect((await request(app).post('/api/auth/logout').set(headers)).status).toBe(401);
  });

  it('allows logout while a password change is still required', async () => {
    const user = await User.create({
      name: 'Pending Password',
      email: 'pending.password@example.com',
      password: 'Passw0rd',
      mustChangePassword: true,
    });
    const headers = { Authorization: `Bearer ${generateToken(user._id, user.tokenVersion)}` };

    expect((await request(app).get('/api/auth/me').set(headers)).status).toBe(200);
    expect((await request(app).post('/api/auth/logout').set(headers)).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(headers)).status).toBe(401);
  });

  it('invalidates older tokens when the password changes', async () => {
    const registration = await request(app).post('/api/auth/register').send(CUSTOMER);
    const oldToken = registration.body.token;
    const headers = { Authorization: `Bearer ${oldToken}` };

    const updated = await request(app)
      .put('/api/auth/profile')
      .set(headers)
      .send({ currentPassword: CUSTOMER.password, password: 'NewPassw0rd' });
    expect(updated.status).toBe(200);

    const oldTokenResult = await request(app).get('/api/auth/me').set(headers);
    expect(oldTokenResult.status).toBe(401);
    expect(oldTokenResult.body.code).toBe('TOKEN_REVOKED');

    const oldPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: CUSTOMER.email, password: CUSTOMER.password });
    expect(oldPassword.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: CUSTOMER.email, password: 'NewPassw0rd' });
    expect(newLogin.status).toBe(200);
    expect(
      (await request(app).get('/api/auth/me').set({ Authorization: `Bearer ${newLogin.body.token}` })).status
    ).toBe(200);
  });
});
