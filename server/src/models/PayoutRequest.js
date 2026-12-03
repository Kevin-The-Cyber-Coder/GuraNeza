import mongoose from 'mongoose';

export const PAYOUT_STATUSES = ['pending', 'approved', 'rejected', 'paid'];

const payoutRequestSchema = new mongoose.Schema(
  {
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, default: 'RWF' },
    status: { type: String, enum: PAYOUT_STATUSES, default: 'pending', index: true },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    adminNote: { type: String, trim: true, maxlength: 500, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

payoutRequestSchema.set('toJSON', { transform: (_d, ret) => { delete ret.__v; return ret; } });

export default mongoose.model('PayoutRequest', payoutRequestSchema);
