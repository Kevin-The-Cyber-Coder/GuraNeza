import mongoose from 'mongoose';

export const DEFAULT_NOTIFICATION_PREFERENCES = Object.freeze({
  channels: { email: true, inApp: true },
  categories: {
    orderUpdates: true,
    promotions: true,
    sellerUpdates: true,
    security: true,
  },
});

const notificationPreferenceSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    channels: {
      email: { type: Boolean, default: DEFAULT_NOTIFICATION_PREFERENCES.channels.email },
      inApp: { type: Boolean, default: DEFAULT_NOTIFICATION_PREFERENCES.channels.inApp },
    },
    categories: {
      orderUpdates: {
        type: Boolean,
        default: DEFAULT_NOTIFICATION_PREFERENCES.categories.orderUpdates,
      },
      promotions: {
        type: Boolean,
        default: DEFAULT_NOTIFICATION_PREFERENCES.categories.promotions,
      },
      sellerUpdates: {
        type: Boolean,
        default: DEFAULT_NOTIFICATION_PREFERENCES.categories.sellerUpdates,
      },
      security: { type: Boolean, default: DEFAULT_NOTIFICATION_PREFERENCES.categories.security },
    },
  },
  { timestamps: true }
);

notificationPreferenceSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const NotificationPreference = mongoose.model(
  'NotificationPreference',
  notificationPreferenceSchema
);
export default NotificationPreference;
