import mongoose from 'mongoose';

export const DELIVERY_STATUSES = ['pending', 'assigned', 'in_transit', 'delivered', 'failed'];

const deliveryEventSchema = new mongoose.Schema(
  {
    status: { type: String, enum: DELIVERY_STATUSES, required: true },
    note: { type: String, default: '' },
    date: { type: Date, default: Date.now },
  },
  { _id: true }
);

/** One delivery record per order, handled by our own riders. */
const deliverySchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      unique: true,
      index: true,
    },
    rider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Rider',
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: DELIVERY_STATUSES,
      default: 'pending',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
    },
    history: {
      type: [deliveryEventSchema],
      default: () => [{ status: 'pending', note: 'Delivery record created', date: new Date() }],
    },
    deliveredAt: { type: Date, default: null },
  },
  { timestamps: true }
);

deliverySchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Delivery = mongoose.model('Delivery', deliverySchema);
export default Delivery;
