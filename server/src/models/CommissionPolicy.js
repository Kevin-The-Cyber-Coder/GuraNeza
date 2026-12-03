import mongoose from 'mongoose';

const commissionPolicySchema = new mongoose.Schema(
  {
    scope: { type: String, enum: ['platform', 'seller'], required: true, index: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    ratePercent: { type: Number, required: true, min: 0, max: 100 },
    active: { type: Boolean, default: true, index: true },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

commissionPolicySchema.index({ scope: 1, seller: 1, active: 1 });
commissionPolicySchema.set('toJSON', { transform: (_d, ret) => { delete ret.__v; return ret; } });

export default mongoose.model('CommissionPolicy', commissionPolicySchema);
