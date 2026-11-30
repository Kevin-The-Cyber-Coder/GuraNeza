import mongoose from 'mongoose';

/** Internal delivery rider. A rider has no user account and cannot log in. */
const riderSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Rider name is required'],
      trim: true,
      minlength: [2, 'Name is too short'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    phone: {
      type: String,
      required: [true, 'Rider phone is required'],
      trim: true,
      match: [/^[+\d][\d\s()-]{5,29}$/, 'Please enter a valid phone number'],
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Notes cannot exceed 500 characters'],
    },
  },
  { timestamps: true }
);

riderSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Rider = mongoose.model('Rider', riderSchema);
export default Rider;
