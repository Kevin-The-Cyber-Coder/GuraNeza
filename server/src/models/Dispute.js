import mongoose from 'mongoose';

export const DISPUTE_STATUSES = ['open', 'under_review', 'resolved', 'rejected', 'closed'];

const disputeMessageSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorRole: { type: String, required: true },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const disputeSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    openedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    againstSeller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    reason: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, enum: DISPUTE_STATUSES, default: 'open', index: true },
    messages: { type: [disputeMessageSchema], default: [] },
    resolution: { type: String, trim: true, maxlength: 2000, default: '' },
  },
  { timestamps: true }
);

disputeSchema.set('toJSON', { transform: (_d, ret) => { delete ret.__v; return ret; } });

export default mongoose.model('Dispute', disputeSchema);
