import mongoose from 'mongoose';

export const PROMOTION_TYPES = ['percentage', 'fixed'];
export const PROMOTION_SCOPES = ['platform', 'seller'];

/** Coupon definition. Codes are canonicalised to upper case on every write. */
const promotionSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Promotion code is required'],
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
      set: (value) => String(value ?? '').trim().toUpperCase(),
    },
    type: {
      type: String,
      enum: PROMOTION_TYPES,
      required: true,
    },
    value: {
      type: Number,
      required: true,
      min: [0.01, 'Promotion value must be positive'],
    },
    scope: {
      type: String,
      enum: PROMOTION_SCOPES,
      required: true,
      default: 'platform',
      index: true,
    },
    sellerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    productIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'Product',
      default: [],
    },
    minSubtotal: {
      type: Number,
      default: 0,
      min: [0, 'Minimum subtotal cannot be negative'],
    },
    maxUses: {
      type: Number,
      required: true,
      default: 100,
      min: [1, 'maxUses must be at least 1'],
      max: [10000, 'maxUses cannot exceed 10000'],
    },
    usedCount: {
      type: Number,
      default: 0,
      min: [0, 'usedCount cannot be negative'],
    },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
  },
  { timestamps: true }
);

promotionSchema.index({ status: 1, startsAt: 1, endsAt: 1 });

promotionSchema.pre('validate', function (next) {
  if (this.startsAt && this.endsAt && this.endsAt <= this.startsAt) {
    this.invalidate('endsAt', 'End date must be after the start date');
  }
  if (this.scope === 'platform') this.sellerId = null;
  next();
});

promotionSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Promotion = mongoose.model('Promotion', promotionSchema);
export default Promotion;
