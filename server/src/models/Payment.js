import mongoose from 'mongoose';

/**
 * Customer-submitted payment instruction. No provider is charged by the API:
 * verification is always performed manually by an administrator.
 */
const paymentSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    method: {
      type: String,
      enum: ['mobile-money', 'bank-transfer', 'cash-on-delivery'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [0.01, 'Amount must be greater than zero'],
    },
    reference: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      maxlength: [80, 'Reference cannot exceed 80 characters'],
      set: (value) => String(value ?? '').trim().toLowerCase(),
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Note cannot exceed 500 characters'],
    },
    status: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
      index: true,
    },
    verifiedAt: { type: Date, default: null },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

// A customer cannot submit the same pending reference twice. Completed
// references are deliberately excluded so they can be reused legitimately.
paymentSchema.index(
  { user: 1, reference: 1 },
  { unique: true, partialFilterExpression: { status: 'pending', reference: { $ne: '' } } }
);

paymentSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Payment = mongoose.model('Payment', paymentSchema);
export default Payment;
