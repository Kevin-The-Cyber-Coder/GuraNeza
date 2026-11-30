import mongoose from 'mongoose';

export const ANNOUNCEMENT_AUDIENCES = ['all', 'customer', 'seller'];

const announcementSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 140,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 3000,
    },
    audience: {
      type: String,
      enum: ANNOUNCEMENT_AUDIENCES,
      default: 'all',
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    startsAt: {
      type: Date,
      default: null,
    },
    endsAt: {
      type: Date,
      default: null,
      validate: {
        validator: function (value) {
          return !value || !this.startsAt || value > this.startsAt;
        },
        message: 'endsAt must be after startsAt',
      },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

announcementSchema.index({ isActive: 1, audience: 1, startsAt: 1, endsAt: 1 });

const Announcement = mongoose.model('Announcement', announcementSchema);
export default Announcement;
