import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import supportTicketRoutes from '../routes/supportTicketRoutes.js';
import errorHandler from '../middleware/error.js';
import User from '../models/User.js';
import SupportTicket from '../models/SupportTicket.js';
import { generateToken } from '../middleware/auth.js';

const app = express();
app.use(express.json());
app.use('/api/support/tickets', supportTicketRoutes);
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

const ticketPayload = (overrides = {}) => ({
  subject: 'Damaged item received',
  category: 'product',
  priority: 'normal',
  message: 'The item arrived damaged and cannot be used at all.',
  ...overrides,
});

const createTicket = async (token, overrides = {}) => {
  const res = await request(app)
    .post('/api/support/tickets')
    .set('Authorization', `Bearer ${token}`)
    .send(ticketPayload(overrides));
  expect(res.status).toBe(201);
  return res.body.ticket;
};

describe('support ticket ownership', () => {
  it('creates an open ticket for the signed-in customer and limits reads to owner/admin', async () => {
    const customer = await makeUser('Ticket Customer', 'CUSTOMER');
    const other = await makeUser('Other Customer', 'CUSTOMER');
    const admin = await makeUser('Ticket Admin', 'admin');

    const ticket = await createTicket(customer.token);
    expect(ticket.status).toBe('open');
    expect(ticket.messages).toHaveLength(0);
    expect(String(ticket.createdBy)).toBe(String(customer.user._id));

    const mine = await request(app)
      .get('/api/support/tickets/mine')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(mine.status).toBe(200);
    expect(mine.body.tickets).toHaveLength(1);

    const otherMine = await request(app)
      .get('/api/support/tickets/mine')
      .set('Authorization', `Bearer ${other.token}`);
    expect(otherMine.body.tickets).toHaveLength(0);

    const denied = await request(app)
      .get(`/api/support/tickets/${ticket._id}`)
      .set('Authorization', `Bearer ${other.token}`);
    expect(denied.status).toBe(403);

    const allowed = await request(app)
      .get(`/api/support/tickets/${ticket._id}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.ticket._id).toBe(ticket._id);
  });

  it('allows owner/admin replies but rejects replies once resolved, and keeps status admin-only', async () => {
    const customer = await makeUser('Reply Customer', 'CUSTOMER');
    const other = await makeUser('Reply Intruder', 'CUSTOMER');
    const seller = await makeUser('Reply Seller', 'SELLER');
    const admin = await makeUser('Reply Admin', 'admin');
    const ticket = await createTicket(customer.token);

    const denied = await request(app)
      .post(`/api/support/tickets/${ticket._id}/messages`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ message: 'Let me help with that' });
    expect(denied.status).toBe(403);

    const adminReply = await request(app)
      .post(`/api/support/tickets/${ticket._id}/messages`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ message: 'We are looking into this now.' });
    expect(adminReply.status).toBe(200);
    expect(adminReply.body.ticket.messages).toHaveLength(1);
    expect(adminReply.body.ticket.messages[0].authorRole).toBe('SUPER_ADMIN');

    const ownerReply = await request(app)
      .post(`/api/support/tickets/${ticket._id}/messages`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ message: 'Thank you for the update.' });
    expect(ownerReply.status).toBe(200);
    expect(ownerReply.body.ticket.messages).toHaveLength(2);
    expect(ownerReply.body.ticket.messages[1].authorRole).toBe('CUSTOMER');

    const sellerStatus = await request(app)
      .patch(`/api/support/tickets/${ticket._id}/status`)
      .set('Authorization', `Bearer ${seller.token}`)
      .send({ status: 'resolved' });
    expect(sellerStatus.status).toBe(403);

    const resolved = await request(app)
      .patch(`/api/support/tickets/${ticket._id}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'resolved' });
    expect(resolved.status).toBe(200);
    expect(resolved.body.ticket.status).toBe('resolved');

    const lateReply = await request(app)
      .post(`/api/support/tickets/${ticket._id}/messages`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ message: 'One more question' });
    expect(lateReply.status).toBe(400);
    expect((await SupportTicket.findById(ticket._id)).messages).toHaveLength(2);
  });

  it('lets admins filter and paginate tickets, and rejects invalid filter values', async () => {
    const customer = await makeUser('Filter Customer', 'CUSTOMER');
    const admin = await makeUser('Filter Admin', 'admin');
    await createTicket(customer.token, { category: 'order', subject: 'Missing delivery' });
    const second = await createTicket(customer.token, { category: 'shop', subject: 'Shop question' });

    await request(app)
      .patch(`/api/support/tickets/${second._id}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'pending' });

    const filtered = await request(app)
      .get('/api/support/tickets?status=pending&category=shop&page=1&limit=1')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.tickets).toHaveLength(1);
    expect(filtered.body.tickets[0].subject).toBe('Shop question');

    const invalid = await request(app)
      .get('/api/support/tickets?status=unknown')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(invalid.status).toBe(400);
  });
});
