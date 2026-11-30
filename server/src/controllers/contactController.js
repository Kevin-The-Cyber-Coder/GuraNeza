import Contact from '../models/Contact.js';
import { asyncHandler } from '../middleware/error.js';
import { recordAudit } from '../services/audit.js';

// @desc    Submit a contact message from the website
// @route   POST /api/contacts
// @access  Public
export const createContact = asyncHandler(async (req, res) => {
  const { name, email, phone, subject, message } = req.body;

  const contact = await Contact.create({
    name,
    email,
    phone,
    subject,
    message,
  });

  await recordAudit({
    req,
    action: 'contact.created',
    entityType: 'Contact',
    entityId: contact._id,
    metadata: { subject: contact.subject, status: contact.status },
  });

  res.status(201).json({
    success: true,
    message: 'Thank you for reaching out! Our team will get back to you shortly.',
    contact,
  });
});

// @desc    List all contact messages (admin)
// @route   GET /api/contacts
// @access  Admin
export const getContacts = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status && req.query.status !== 'All') filter.status = req.query.status;
  const contacts = await Contact.find(filter).sort({ createdAt: -1 }).lean();
  res.json({ success: true, contacts, count: contacts.length });
});

// @desc    Get one contact message
// @route   GET /api/contacts/:id
// @access  Admin
export const getContactById = asyncHandler(async (req, res) => {
  const contact = await Contact.findById(req.params.id);
  if (!contact) return res.status(404).json({ success: false, message: 'Message not found' });
  if (contact.status === 'New') {
    contact.status = 'Read';
    await contact.save();
  }
  res.json({ success: true, contact });
});

// @desc    Mark a contact message as read / replied / closed and optionally send a reply note
// @route   PUT /api/contacts/:id
// @access  Admin
export const updateContact = asyncHandler(async (req, res) => {
  const { status, reply } = req.body;
  const contact = await Contact.findById(req.params.id);
  if (!contact) return res.status(404).json({ success: false, message: 'Message not found' });

  if (status) contact.status = status;
  if (reply !== undefined) {
    // Validators coerce this to a string; keep the controller defensive.
    const replyText = typeof reply === 'string' ? reply.trim() : String(reply ?? '').trim();
    contact.reply = replyText;
    if (replyText && contact.status !== 'Closed') contact.status = 'Replied';
    contact.repliedAt = new Date();
  }
  await contact.save();

  if (reply !== undefined) {
    await recordAudit({
      req,
      action: 'contact.replied',
      entityType: 'Contact',
      entityId: contact._id,
      metadata: { status: contact.status, hasReply: Boolean(contact.reply) },
    });
  }

  res.json({ success: true, message: 'Message updated', contact });
});

// @desc    Delete a contact message
// @route   DELETE /api/contacts/:id
// @access  Admin
export const deleteContact = asyncHandler(async (req, res) => {
  const contact = await Contact.findByIdAndDelete(req.params.id);
  if (!contact) return res.status(404).json({ success: false, message: 'Message not found' });

  await recordAudit({
    req,
    action: 'contact.deleted',
    entityType: 'Contact',
    entityId: contact._id,
    metadata: { status: contact.status },
  });

  res.json({ success: true, message: 'Message deleted' });
});
