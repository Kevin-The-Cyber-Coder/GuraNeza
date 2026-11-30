import mongoose from 'mongoose';

export const FAVORITE_KINDS = ['product', 'shop'];

const favoriteSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    kind: {
      type: String,
      enum: FAVORITE_KINDS,
      required: true,
    },
    // The favourited product or shop id, regardless of kind.
    target: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    shop: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shop',
      default: null,
    },
  },
  { timestamps: true }
);

// A user can favourite a given target only once. The kind is part of the key so
// a product and a shop with the same ObjectId never collide.
favoriteSchema.index({ user: 1, target: 1, kind: 1 }, { unique: true });
favoriteSchema.index({ user: 1, kind: 1, createdAt: -1 });

favoriteSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Favorite = mongoose.model('Favorite', favoriteSchema);
export default Favorite;
