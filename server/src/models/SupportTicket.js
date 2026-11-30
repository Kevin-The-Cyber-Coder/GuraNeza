import mongoose from 'mongoose';

export const TICKET_CATEGORIES = ['order', 'product', 'shop', 'account', 'other'];
export const TICKET_PRIORITIES = ['low', 'normal', 'high'];
export const TICKET_STATUSES = ['open', 'pending', 'resolved', 'closed'];
export const CLOSED_TICKET_STATUSES = ['resolved', 'closed'];

const ticketMessageSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Canonical role at the time the message was written (customer/seller/admin).
    authorRole: {
      type: String,
      enum: ['CUSTOMER', 'SELLER', 'SUPER_ADMIN'],
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 2000,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const supportTicketSchema = new mongoose.Schema(
  {
    subject: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 120,
    },
    category: {
      type: String,
      required: true,
      enum: TICKET_CATEGORIES,
    },
    priority: {
      type: String,
      enum: TICKET_PRIORITIES,
      default: 'normal',
    },
    // The customer/seller's original question. Replies live in `messages`.
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 2000,
    },
    status: {
      type: String,
      enum: TICKET_STATUSES,
      default: 'open',
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    messages: {
      type: [ticketMessageSchema],
      default: () => [],
    },
  },
  { timestamps: true }
);

supportTicketSchema.index({ createdBy: 1, createdAt: -1 });
supportTicketSchema.index({ status: 1, category: 1 });

const SupportTicket = mongoose.model('SupportTicket', supportTicketSchema);
export default SupportTicket;
