import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';
import Contact from '../models/Contact.js';
import AuditLog from '../models/AuditLog.js';
import { generateToken } from '../middleware/auth.js';

const validContact = {
  name: 'Jane Visitor',
  email: 'Jane.Visitor@example.com',
  phone: '+250788111222',
  subject: 'Delivery question',
  message: 'Can you deliver to Kicukiro tomorrow?',
};

const createAdminToken = async () => {
  const admin = await User.create({
    name: 'Contact Admin',
    email: 'contacts.admin@example.com',
    password: 'AdminPass1',
    role: 'admin',
  });
  return generateToken(admin._id, admin.tokenVersion);
};

describe('contact validation', () => {
  it('rejects missing fields and invalid email addresses', async () => {
    const missing = await request(app).post('/api/contacts').send({ name: 'A', email: 'x' });
    expect(missing.status).toBe(400);

    const badEmail = await request(app)
      .post('/api/contacts')
      .send({ ...validContact, email: 'not-an-email' });
    expect(badEmail.status).toBe(400);

    const shortMessage = await request(app)
      .post('/api/contacts')
      .send({ ...validContact, message: 'hi' });
    expect(shortMessage.status).toBe(400);

    expect(await Contact.countDocuments()).toBe(0);
  });

  it('accepts a valid message and normalises the email', async () => {
    const res = await request(app).post('/api/contacts').send(validContact);

    expect(res.status).toBe(201);
    expect(res.body.contact.email).toBe('jane.visitor@example.com');
    expect(res.body.contact.status).toBe('New');
    expect(res.body.contact.subject).toBe('Delivery question');
  });

  it('validates admin status updates and never calls trim() on a non-string reply', async () => {
    const token = await createAdminToken();
    const contact = await Contact.create(validContact);

    const invalidStatus = await request(app)
      .put(`/api/contacts/${contact._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Archived' });
    expect(invalidStatus.status).toBe(400);

    const numericReply = await request(app)
      .put(`/api/contacts/${contact._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reply: 12345 });
    expect(numericReply.status).toBe(200);
    expect(numericReply.body.contact.reply).toBe('12345');
    expect(numericReply.body.contact.status).toBe('Replied');

    const nullReply = await request(app)
      .put(`/api/contacts/${contact._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reply: null });
    expect(nullReply.status).toBe(200);
    expect(nullReply.body.contact.reply).toBe('');

    const closed = await request(app)
      .put(`/api/contacts/${contact._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Closed' });
    expect(closed.status).toBe(200);
    expect(closed.body.contact.status).toBe('Closed');
  });

  it('records audit entries for create, reply and delete', async () => {
    const token = await createAdminToken();
    const created = await request(app).post('/api/contacts').send(validContact);
    const contactId = created.body.contact._id;

    await request(app)
      .put(`/api/contacts/${contactId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reply: 'Thanks for reaching out!' })
      .expect(200);

    await request(app)
      .delete(`/api/contacts/${contactId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const actions = await AuditLog.find({ entityType: 'Contact' }).distinct('action');
    expect(actions).toEqual(expect.arrayContaining(['contact.created', 'contact.replied', 'contact.deleted']));
  });
});
