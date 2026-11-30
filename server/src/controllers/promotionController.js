import Promotion from '../models/Promotion.js';
import Shop from '../models/Shop.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { hasRole, ROLES } from '../config/rbac.js';
import { recordAudit } from '../services/audit.js';
import { validatePromoCode } from '../services/promotions.js';

const isDuplicateCode = (error) =>
  error?.code === 11000 &&
  Boolean(error.keyPattern?.code || String(error.message || '').includes('code'));

const assertProductsExist = async (productIds = []) => {
  if (productIds.length === 0) return;
  const uniqueIds = [...new Set(productIds.map(String))];
  const count = await Product.countDocuments({ _id: { $in: uniqueIds } });
  if (count !== uniqueIds.length) throw httpError(400, 'One of the selected products does not exist');
};

const resolveSeller = async (sellerId) => {
  const seller = await User.findById(sellerId).select('role name');
  if (!seller || !hasRole(seller, ROLES.SELLER)) {
    throw httpError(400, 'A valid seller is required for a seller promotion');
  }
  return seller;
};

// @desc    Publicly usable promotions, in date and with uses remaining
// @route   GET /api/promotions/active
// @access  Public
export const getActivePromotions = asyncHandler(async (req, res) => {
  const now = new Date();
  const query = {
    status: 'active',
    startsAt: { $lte: now },
    endsAt: { $gte: now },
    $expr: { $lt: ['$usedCount', '$maxUses'] },
  };

  const sellerIds = [];
  if (req.query.seller) sellerIds.push(req.query.seller);
  if (req.query.shop) {
    const shop =
      (await Shop.findById(req.query.shop).select('owner').lean()) ||
      (await Shop.findOne({ slug: req.query.shop }).select('owner').lean());
    if (shop?.owner) sellerIds.push(String(shop.owner));
  }

  if (sellerIds.length > 0) {
    const unique = [...new Set(sellerIds.map(String))];
    const clauses = [{ scope: 'seller', sellerId: { $in: unique } }];
    const products = await Product.find({ seller: { $in: unique } }).select('_id').lean();
    if (products.length > 0) {
      clauses.push({ scope: 'seller', productIds: { $in: products.map((p) => p._id) } });
    }
    query.$or = [{ scope: 'platform' }, ...clauses];
  }

  const promotions = await Promotion.find(query).sort({ createdAt: -1 }).lean();
  res.json({ success: true, promotions, count: promotions.length });
});

// @desc    Admin sees all promotions, sellers see only their own
// @route   GET /api/promotions
// @access  Admin or Seller
export const listPromotions = asyncHandler(async (req, res) => {
  const filter = {};
  if (!hasRole(req.user, ROLES.SUPER_ADMIN)) {
    filter.sellerId = req.user._id;
  }
  if (req.query.status) filter.status = req.query.status;
  if (req.query.scope) filter.scope = req.query.scope;

  const promotions = await Promotion.find(filter).sort({ createdAt: -1 }).lean();
  res.json({ success: true, promotions, count: promotions.length });
});

// @desc    Create a promotion
// @route   POST /api/promotions
// @access  Admin or Seller (seller-scoped only)
export const createPromotion = asyncHandler(async (req, res) => {
  const isAdmin = hasRole(req.user, ROLES.SUPER_ADMIN);
  if (!isAdmin && req.body.scope && req.body.scope !== 'seller') {
    throw httpError(403, 'Sellers can only create seller promotions');
  }
  if (
    !isAdmin &&
    req.body.sellerId &&
    String(req.body.sellerId) !== String(req.user._id)
  ) {
    throw httpError(403, 'Sellers can only create promotions for their own shop');
  }

  const scope = isAdmin ? req.body.scope || 'platform' : 'seller';
  const sellerId = scope === 'platform' ? null : isAdmin ? req.body.sellerId : req.user._id;
  if (scope === 'seller' && !sellerId) {
    throw httpError(400, 'A seller is required for a seller promotion');
  }
  if (sellerId) await resolveSeller(sellerId);
  await assertProductsExist(req.body.productIds || []);

  let promotion;
  try {
    promotion = await Promotion.create({
      code: req.body.code,
      type: req.body.type,
      value: req.body.value,
      scope,
      sellerId,
      productIds: req.body.productIds || [],
      minSubtotal: req.body.minSubtotal ?? 0,
      maxUses: req.body.maxUses ?? 100,
      usedCount: 0,
      startsAt: req.body.startsAt,
      endsAt: req.body.endsAt,
      status: req.body.status || 'active',
    });
  } catch (error) {
    if (isDuplicateCode(error)) throw httpError(409, 'That promotion code is already in use');
    throw error;
  }

  await recordAudit({
    req,
    action: 'promotion.created',
    entityType: 'Promotion',
    entityId: promotion._id,
    metadata: { code: promotion.code, scope: promotion.scope, sellerId: promotion.sellerId },
  });

  res.status(201).json({ success: true, message: 'Promotion created', promotion });
});

// @desc    Update a promotion owned by the seller, or any promotion as admin
// @route   PUT /api/promotions/:id
// @access  Promotion owner or Admin
export const updatePromotion = asyncHandler(async (req, res) => {
  const promotion = await Promotion.findById(req.params.id);
  if (!promotion) throw httpError(404, 'Promotion not found');

  const isAdmin = hasRole(req.user, ROLES.SUPER_ADMIN);
  const isOwner =
    promotion.scope === 'seller' &&
    promotion.sellerId &&
    String(promotion.sellerId) === String(req.user._id);
  if (!isAdmin && !isOwner) {
    throw httpError(403, 'You do not have permission to manage this promotion');
  }

  if (!isAdmin) {
    if (req.body.scope && req.body.scope !== 'seller') {
      throw httpError(403, 'Sellers cannot change a promotion to platform scope');
    }
    if (req.body.sellerId && String(req.body.sellerId) !== String(req.user._id)) {
      throw httpError(403, 'Sellers cannot transfer a promotion to another shop');
    }
  }

  const before = { code: promotion.code, scope: promotion.scope, status: promotion.status };
  for (const field of [
    'code',
    'type',
    'value',
    'minSubtotal',
    'maxUses',
    'startsAt',
    'endsAt',
    'status',
  ]) {
    if (Object.prototype.hasOwnProperty.call(req.body, field)) promotion[field] = req.body[field];
  }
  if (Object.prototype.hasOwnProperty.call(req.body, 'productIds')) {
    await assertProductsExist(req.body.productIds);
    promotion.productIds = req.body.productIds;
  }

  if (isAdmin) {
    const nextScope = req.body.scope || promotion.scope;
    if (nextScope === 'platform') {
      promotion.scope = 'platform';
      promotion.sellerId = null;
    } else {
      promotion.scope = 'seller';
      if (Object.prototype.hasOwnProperty.call(req.body, 'sellerId') || !promotion.sellerId) {
        if (!req.body.sellerId) throw httpError(400, 'A seller is required for a seller promotion');
        await resolveSeller(req.body.sellerId);
        promotion.sellerId = req.body.sellerId;
      }
    }
  } else {
    promotion.scope = 'seller';
    promotion.sellerId = req.user._id;
  }

  if (promotion.endsAt <= promotion.startsAt) {
    throw httpError(400, 'End date must be after the start date');
  }
  // usedCount is never accepted from a request; the usage counter stays authoritative.
  try {
    await promotion.save();
  } catch (error) {
    if (isDuplicateCode(error)) throw httpError(409, 'That promotion code is already in use');
    throw error;
  }

  await recordAudit({
    req,
    action: 'promotion.updated',
    entityType: 'Promotion',
    entityId: promotion._id,
    metadata: { before, after: { code: promotion.code, status: promotion.status } },
  });

  res.json({ success: true, message: 'Promotion updated', promotion });
});

// @desc    Delete a promotion owned by the seller, or any promotion as admin
// @route   DELETE /api/promotions/:id
// @access  Promotion owner or Admin
export const deletePromotion = asyncHandler(async (req, res) => {
  const promotion = await Promotion.findById(req.params.id);
  if (!promotion) throw httpError(404, 'Promotion not found');

  const isAdmin = hasRole(req.user, ROLES.SUPER_ADMIN);
  const isOwner =
    promotion.scope === 'seller' &&
    promotion.sellerId &&
    String(promotion.sellerId) === String(req.user._id);
  if (!isAdmin && !isOwner) {
    throw httpError(403, 'You do not have permission to manage this promotion');
  }

  await Promotion.deleteOne({ _id: promotion._id });

  await recordAudit({
    req,
    action: 'promotion.deleted',
    entityType: 'Promotion',
    entityId: promotion._id,
    metadata: { code: promotion.code, scope: promotion.scope },
  });

  res.json({ success: true, message: 'Promotion deleted' });
});

// @desc    Validate a code for a supplied cart without redeeming it
// @route   POST /api/promotions/validate
// @access  Customer
export const validatePromo = asyncHandler(async (req, res) => {
  try {
    const { promotion, discount, total } = await validatePromoCode({
      code: req.body.code,
      subtotal: req.body.subtotal,
      items: req.body.items,
      session: null,
    });

    await recordAudit({
      req,
      action: 'promotion.validated',
      entityType: 'Promotion',
      entityId: promotion._id,
      metadata: { code: promotion.code, discount, subtotal: req.body.subtotal },
    });

    res.json({
      success: true,
      message: 'Promotion is valid for the supplied cart',
      promotion,
      discount,
      total,
    });
  } catch (error) {
    await recordAudit({
      req,
      action: 'promotion.validate_failed',
      entityType: 'Promotion',
      metadata: { code: req.body.code, reason: error.message },
      outcome: 'failure',
    });
    throw error;
  }
});
