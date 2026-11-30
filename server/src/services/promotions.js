import mongoose from 'mongoose';
import Promotion from '../models/Promotion.js';
import CouponRedemption from '../models/CouponRedemption.js';
import Product from '../models/Product.js';
import { httpError } from '../middleware/error.js';

const withSession = (query, session) => (session ? query.session(session) : query);

/** Monetary amounts are whole Rwandan francs. */
const toMoney = (value) => Math.round(Number(value) || 0);

const isDuplicateKey = (error) => error?.code === 11000;

/**
 * Checks a promotion against a cart without changing any state.
 * Safe to call from the validation endpoint or from checkout before charging
 * anything. Throws httpError with client-safe messages only.
 *
 * @returns {Promise<{ promotion: object, discount: number, total: number }>}
 */
export const validatePromoCode = async ({ code, subtotal, items = [], session = null } = {}) => {
  const normalized = String(code ?? '')
    .trim()
    .toUpperCase();
  if (!normalized) throw httpError(400, 'Please provide a promotion code');

  const promotion = await withSession(Promotion.findOne({ code: normalized }), session).lean();
  if (!promotion) throw httpError(404, 'Promotion code not found');
  if (promotion.status !== 'active') throw httpError(400, 'This promotion is not active');

  const now = new Date();
  if (promotion.startsAt && now < new Date(promotion.startsAt)) {
    throw httpError(400, 'This promotion is not available yet');
  }
  if (promotion.endsAt && now > new Date(promotion.endsAt)) {
    throw httpError(400, 'This promotion has expired');
  }
  if (Number(promotion.usedCount) >= Number(promotion.maxUses)) {
    throw httpError(409, 'This promotion has reached its usage limit');
  }

  const amount = Number(subtotal);
  if (!Number.isFinite(amount) || amount < 0) throw httpError(400, 'Invalid cart subtotal');
  if (amount < Number(promotion.minSubtotal || 0)) {
    throw httpError(400, `This promotion requires a minimum subtotal of ${promotion.minSubtotal}`);
  }

  const cart = Array.isArray(items) ? items : [];
  if (cart.length === 0) throw httpError(400, 'Add an item before applying a promotion');

  const cartIds = [...new Set(cart.map((item) => String(item.product || item._id || item)))];
  const restrictedIds = (promotion.productIds || []).map(String);
  if (restrictedIds.length > 0 && !cartIds.some((id) => restrictedIds.includes(id))) {
    throw httpError(400, 'This promotion does not apply to items in your cart');
  }

  // Seller promotions may only discount that seller's own products.
  const sellerId = promotion.sellerId ? String(promotion.sellerId) : null;
  if (promotion.scope === 'seller' && sellerId) {
    const products = await withSession(
      Product.find({ _id: { $in: cartIds } }).select('_id seller'),
      session
    ).lean();
    const owned = new Set(
      products.filter((product) => String(product.seller || '') === sellerId).map((product) => String(product._id))
    );
    if (!cartIds.some((id) => owned.has(id))) {
      throw httpError(400, 'This promotion does not apply to items in your cart');
    }
  }

  const rawDiscount =
    promotion.type === 'percentage' ? (amount * Number(promotion.value)) / 100 : Number(promotion.value);
  const discount = Math.min(toMoney(rawDiscount), toMoney(amount));
  const total = Math.max(0, toMoney(amount) - discount);

  return { promotion, discount, total };
};

/**
 * Atomically claims one use of a promotion and records the redemption.
 * Intended to be called inside checkout's transaction, before the order is
 * committed, so a failed checkout cannot consume a coupon.
 *
 * @returns {Promise<{ promotion: object, redemption: object }>}
 */
export const redeemPromoCode = async ({ promotion, user, order, discount, session = null } = {}) => {
  const promoId = promotion?._id || promotion;
  if (!mongoose.isValidObjectId(String(promoId || ''))) {
    throw httpError(400, 'Invalid promotion');
  }
  if (!user || !order) throw httpError(400, 'A user and order are required to redeem a promotion');

  const now = new Date();
  let claimed;
  try {
    claimed = await withSession(
      Promotion.findOneAndUpdate(
        {
          _id: promoId,
          status: 'active',
          startsAt: { $lte: now },
          endsAt: { $gte: now },
          $expr: { $lt: ['$usedCount', '$maxUses'] },
        },
        { $inc: { usedCount: 1 } },
        { new: true }
      ),
      session
    ).lean();
  } catch (error) {
    if (isDuplicateKey(error)) throw httpError(409, 'This promotion could not be redeemed');
    throw error;
  }

  if (!claimed) throw httpError(409, 'This promotion is no longer available');

  let redemption;
  try {
    const created = await CouponRedemption.create(
      [{ promotion: promoId, user, order, discount: Math.max(0, toMoney(discount)) }],
      session ? { session } : {}
    );
    redemption = created[0];
  } catch (error) {
    // Standalone MongoDB has no transaction, so undo the usage increment if
    // the redemption record could not be written after the increment.
    if (!session) {
      await Promotion.updateOne(
        { _id: promoId, usedCount: { $gt: 0 } },
        { $inc: { usedCount: -1 } }
      );
    }
    if (isDuplicateKey(error)) {
      throw httpError(409, 'This promotion has already been redeemed for this order');
    }
    throw error;
  }

  return { promotion: claimed, redemption };
};

export default { validatePromoCode, redeemPromoCode };
