import SupportTicket, { CLOSED_TICKET_STATUSES } from '../models/SupportTicket.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { hasRole, normalizeRole, ROLES } from '../config/rbac.js';
import { recordAudit } from '../services/audit.js';

const isAdmin = (user) => hasRole(user, ROLES.SUPER_ADMIN);

/** Loads a ticket and enforces owner-or-admin access before any mutation. */
const loadAccessibleTicket = async (id, user) => {
  const ticket = await SupportTicket.findById(id);
  if (!ticket) throw httpError(404, 'Support ticket not found');

  if (!isAdmin(user) && String(ticket.createdBy) !== String(user?._id)) {
    throw httpError(403, 'You are not allowed to access this support ticket');
  }
  return ticket;
};

// @desc    Create a support ticket (customer or seller)
// @route   POST /api/support/tickets
// @access  Customer / Seller
export const createTicket = asyncHandler(async (req, res) => {
  const { subject, category, priority, message } = req.body;

  const ticket = await SupportTicket.create({
    subject,
    category,
    priority,
    message,
    status: 'open',
    createdBy: req.user._id,
  });

  await recordAudit({
    req,
    action: 'support_ticket.created',
    entityType: 'SupportTicket',
    entityId: ticket._id,
    metadata: { subject, category, priority, status: ticket.status },
  });

  res.status(201).json({
    success: true,
    message: 'Support ticket created',
    ticket,
  });
});

// @desc    List the signed-in customer's/seller's own tickets
// @route   GET /api/support/tickets/mine
// @access  Customer / Seller
export const getMyTickets = asyncHandler(async (req, res) => {
  const tickets = await SupportTicket.find({ createdBy: req.user._id })
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, tickets, count: tickets.length });
});

// @desc    Get one ticket (owner or admin)
// @route   GET /api/support/tickets/:id
// @access  Owner / Admin
export const getTicketById = asyncHandler(async (req, res) => {
  const ticket = await loadAccessibleTicket(req.params.id, req.user);
  res.json({ success: true, ticket });
});

// @desc    Append a reply to an open ticket
// @route   POST /api/support/tickets/:id/messages
// @access  Owner / Admin
export const addTicketMessage = asyncHandler(async (req, res) => {
  const ticket = await loadAccessibleTicket(req.params.id, req.user);

  if (CLOSED_TICKET_STATUSES.includes(ticket.status)) {
    throw httpError(400, `This ticket is ${ticket.status} and no longer accepts replies`);
  }

  ticket.messages.push({
    author: req.user._id,
    authorRole: req.userRole || normalizeRole(req.user.role),
    message: req.body.message,
  });
  await ticket.save();

  await recordAudit({
    req,
    action: 'support_ticket.replied',
    entityType: 'SupportTicket',
    entityId: ticket._id,
    metadata: { status: ticket.status, messageCount: ticket.messages.length },
  });

  res.json({ success: true, message: 'Reply added', ticket });
});

// @desc    Change a ticket's status
// @route   PATCH /api/support/tickets/:id/status
// @access  Admin
export const updateTicketStatus = asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) throw httpError(404, 'Support ticket not found');

  const previousStatus = ticket.status;
  ticket.status = req.body.status;
  await ticket.save();

  await recordAudit({
    req,
    action: 'support_ticket.status_changed',
    entityType: 'SupportTicket',
    entityId: ticket._id,
    metadata: { from: previousStatus, to: ticket.status },
  });

  res.json({ success: true, message: 'Ticket status updated', ticket });
});

// @desc    List all tickets with filters and pagination
// @route   GET /api/support/tickets
// @access  Admin
export const getTickets = asyncHandler(async (req, res) => {
  const { status, category, page, limit } = req.query;
  const filter = {};
  if (status !== 'all') filter.status = status;
  if (category !== 'all') filter.category = category;

  const skip = (page - 1) * limit;
  const [tickets, total] = await Promise.all([
    SupportTicket.find(filter)
      .populate('createdBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    SupportTicket.countDocuments(filter),
  ]);

  res.json({ success: true, tickets, total, page, pages: Math.ceil(total / limit) });
});
