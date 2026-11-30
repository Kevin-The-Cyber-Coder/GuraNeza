import mongoose from 'mongoose';

export const SUBSCRIPTION_STATUSES = [
  'pending_activation',
  'active',
  'suspended',
  'cancelled',
  'expired',
];

/**
 * A seller's subscription request. Requests stay pending_activation until an
 * admin confirms payment out of band; this service has no payment provider.
 */
const sellerSubscriptionSchema = new mongoose.Schema(
  {
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    plan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SubscriptionPlan',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: SUBSCRIPTION_STATUSES,
      default: 'pending_activation',
      index: true,
    },
    activatedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

sellerSubscriptionSchema.index({ seller: 1, createdAt: -1 });

const SellerSubscription = mongoose.model('SellerSubscription', sellerSubscriptionSchema);
export default SellerSubscription;
