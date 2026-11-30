import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';
import Address from '../models/Address.js';
import AuditLog from '../models/AuditLog.js';
import { generateToken } from '../middleware/auth.js';

const makeCustomer = async (email, name) => {
  const user = await User.create({
    name,
    email,
    password: 'Passw0rd!',
    role: 'customer',
    isActive: true,
    accountStatus: 'active',
  });
  return { user, token: generateToken(user._id, user.tokenVersion) };
};

const auth = (session) => `Bearer ${session.token}`;

const addressBody = (overrides = {}) => ({
  label: 'Home',
  fullName: 'Sample Buyer',
  phone: '+250788123456',
  addressLine1: 'KG 123 Street',
  city: 'Kigali',
  ...overrides,
});

describe('customer addresses', () => {
  it('keeps exactly one default address when creating and updating', async () => {
    const customer = await makeCustomer('addresses.default@example.com', 'Default Buyer');

    const first = await request(app)
      .post('/api/addresses')
      .set('Authorization', auth(customer))
      .send(addressBody({ label: 'Home', isDefault: true }));
    expect(first.status).toBe(201);
    expect(first.body.address.isDefault).toBe(true);

    const second = await request(app)
      .post('/api/addresses')
      .set('Authorization', auth(customer))
      .send(addressBody({ label: 'Work', isDefault: true, addressLine1: 'KN 45 Avenue' }));
    expect(second.status).toBe(201);

    const afterCreate = await request(app)
      .get('/api/addresses')
      .set('Authorization', auth(customer));
    expect(afterCreate.body.addresses).toHaveLength(2);
    expect(afterCreate.body.addresses.filter((address) => address.isDefault)).toHaveLength(1);
    expect(afterCreate.body.addresses.find((address) => address.isDefault).label).toBe('Work');

    const updated = await request(app)
      .put(`/api/addresses/${first.body.address._id}`)
      .set('Authorization', auth(customer))
      .send({ isDefault: true });
    expect(updated.status).toBe(200);

    const afterUpdate = await request(app)
      .get('/api/addresses')
      .set('Authorization', auth(customer));
    const defaults = afterUpdate.body.addresses.filter((address) => address.isDefault);
    expect(defaults).toHaveLength(1);
    expect(defaults[0]._id).toBe(first.body.address._id);
    expect(await AuditLog.countDocuments({ action: 'address.created' })).toBe(2);
    expect(await AuditLog.countDocuments({ action: 'address.updated' })).toBe(1);
  });

  it("limits a customer to 10 addresses and hides other customers' addresses", async () => {
    const customer = await makeCustomer('addresses.limit@example.com', 'Limited Buyer');
    const other = await makeCustomer('addresses.other@example.com', 'Other Buyer');

    for (let index = 0; index < 10; index += 1) {
      const res = await request(app)
        .post('/api/addresses')
        .set('Authorization', auth(customer))
        .send(addressBody({ addressLine1: `Street number ${index}` }));
      expect(res.status).toBe(201);
    }

    const eleventh = await request(app)
      .post('/api/addresses')
      .set('Authorization', auth(customer))
      .send(addressBody());
    expect(eleventh.status).toBe(400);
    expect(await Address.countDocuments({ user: customer.user._id })).toBe(10);

    const first = await Address.findOne({ user: customer.user._id });
    expect(
      (
        await request(app)
          .put(`/api/addresses/${first._id}`)
          .set('Authorization', auth(other))
          .send({ city: 'Butare' })
      ).status
    ).toBe(404);
    expect(
      (await request(app).delete(`/api/addresses/${first._id}`).set('Authorization', auth(other)))
        .status
    ).toBe(404);

    const own = await request(app).get('/api/addresses').set('Authorization', auth(customer));
    expect(own.body.addresses).toHaveLength(10);
  });

  it('validates input and defaults the country to Rwanda', async () => {
    const customer = await makeCustomer('addresses.validation@example.com', 'Validated Buyer');

    const invalid = await request(app)
      .post('/api/addresses')
      .set('Authorization', auth(customer))
      .send({ ...addressBody(), fullName: '' });
    expect(invalid.status).toBe(400);

    const valid = await request(app)
      .post('/api/addresses')
      .set('Authorization', auth(customer))
      .send(addressBody());
    expect(valid.status).toBe(201);
    expect(valid.body.address.country).toBe('Rwanda');
    expect(valid.body.address.isDefault).toBe(false);

    expect((await request(app).get('/api/addresses')).status).toBe(401);
  });
});
