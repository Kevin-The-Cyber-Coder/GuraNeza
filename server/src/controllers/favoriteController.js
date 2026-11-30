import Favorite from '../models/Favorite.js';
import Product from '../models/Product.js';
import Shop from '../models/Shop.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { recordAudit } from '../services/audit.js';

const TARGETS = {
  product: {
    model: Product,
    name: 'Product',
    ref: 'product',
    fields: 'name slug images price status',
    addStatuses: ['published'],
    unavailable: 'This product is not available',
  },
  shop: {
    model: Shop,
    name: 'Shop',
    ref: 'shop',
    fields: 'name slug logo status location',
    addStatuses: ['active', 'approved'],
    unavailable: 'This shop is not currently active',
  },
};

const assertTargetExists = async (kind, id, { forAdd = false } = {}) => {
  const config = TARGETS[kind];
  const target = await config.model.findById(id);
  if (!target) throw httpError(404, `${config.name} not found`);
  if (forAdd && !config.addStatuses.includes(target.status)) {
    throw httpError(400, config.unavailable);
  }
  return target;
};

const listFavorites = async (req, res, kind) => {
  const config = TARGETS[kind];
  const favorites = await Favorite.find({ user: req.user._id, kind })
    .sort({ createdAt: -1 })
    .populate(config.ref, config.fields)
    .lean();

  // Silently skip favourites whose target has since been deleted.
  res.json({ success: true, favorites: favorites.filter((favorite) => favorite[config.ref]) });
};

const addFavorite = async (req, res, kind, targetId) => {
  const config = TARGETS[kind];
  const query = { user: req.user._id, kind, target: targetId };
  let created = false;
  let favorite;

  try {
    const result = await Favorite.findOneAndUpdate(
      query,
      {
        $setOnInsert: {
          user: req.user._id,
          kind,
          target: targetId,
          product: kind === 'product' ? targetId : null,
          shop: kind === 'shop' ? targetId : null,
        },
      },
      { upsert: true, new: true, rawResult: true, setDefaultsOnInsert: true }
    );
    favorite = result.value;
    const leo = result.lastErrorObject || {};
    created = leo.updatedExisting === false || Boolean(leo.upserted);
  } catch (error) {
    if (error.code !== 11000) throw error;
    // Another request inserted the same favourite first: still an idempotent success.
    favorite = await Favorite.findOne(query);
  }

  if (created) {
    await recordAudit({
      req,
      action: `favorite.${kind}.added`,
      entityType: config.name,
      entityId: targetId,
      metadata: { kind, targetId: String(targetId) },
    });
  }

  res.json({
    success: true,
    message: created
      ? `${config.name} added to favorites`
      : `${config.name} is already in favorites`,
    isFavorite: true,
    favorite,
  });
};

const removeFavorite = async (req, res, kind, targetId) => {
  const config = TARGETS[kind];
  const removed = await Favorite.findOneAndDelete({ user: req.user._id, kind, target: targetId });

  if (removed) {
    await recordAudit({
      req,
      action: `favorite.${kind}.removed`,
      entityType: config.name,
      entityId: targetId,
      metadata: { kind, targetId: String(targetId) },
    });
  }

  res.json({
    success: true,
    message: removed
      ? `${config.name} removed from favorites`
      : `${config.name} was not in favorites`,
    isFavorite: false,
  });
};

export const getFavoriteProducts = asyncHandler(async (req, res) =>
  listFavorites(req, res, 'product')
);

export const addFavoriteProduct = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  await assertTargetExists('product', productId, { forAdd: true });
  await addFavorite(req, res, 'product', productId);
});

export const removeFavoriteProduct = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  await assertTargetExists('product', productId);
  await removeFavorite(req, res, 'product', productId);
});

export const getFavoriteShops = asyncHandler(async (req, res) => listFavorites(req, res, 'shop'));

export const addFavoriteShop = asyncHandler(async (req, res) => {
  const { shopId } = req.params;
  await assertTargetExists('shop', shopId, { forAdd: true });
  await addFavorite(req, res, 'shop', shopId);
});

export const removeFavoriteShop = asyncHandler(async (req, res) => {
  const { shopId } = req.params;
  await assertTargetExists('shop', shopId);
  await removeFavorite(req, res, 'shop', shopId);
});
