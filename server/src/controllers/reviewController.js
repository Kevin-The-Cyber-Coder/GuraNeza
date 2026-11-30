import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Review from '../models/Review.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { recordAudit } from '../services/audit.js';
import { recalculateProductRating } from '../services/reviewStats.js';
import { withTransaction } from '../utils/transaction.js';
import { hasRole, ROLES } from '../config/rbac.js';

const withSession = (query, session) => (session ? query.session(session) : query);

const summaryFromReviews = (reviews) => {
  const count = reviews.length;
  const average = count
    ? Math.round((reviews.reduce((sum, review) => sum + review.rating, 0) / count) * 10) / 10
    : 0;
  return { average, count };
};

const isAdmin = (user) => hasRole(user, ROLES.SUPER_ADMIN);

// @desc    Approved reviews and rating summary for a published product
// @route   GET /api/reviews/product/:productId
// @access  Public
export const getProductReviews = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const product = await Product.findOne({ _id: productId, status: 'published' })
    .select('_id')
    .lean();
  if (!product) throw httpError(404, 'Product not found');

  const reviews = await Review.find({ product: productId, status: 'approved' })
    .sort({ createdAt: -1 })
    .populate('user', 'name avatar')
    .lean();

  res.json({ success: true, reviews, summary: summaryFromReviews(reviews) });
});

// @desc    Create a review for a delivered purchase
// @route   POST /api/reviews
// @access  Customer
export const createReview = asyncHandler(async (req, res) => {
  const { product: productId, rating, title, comment } = req.body;
  let review;

  try {
    review = await withTransaction(async (session) => {
      const product = await withSession(
        Product.findOne({ _id: productId, status: 'published' }).select('_id seller'),
        session
      );
      if (!product) throw httpError(404, 'Product not found');

      const order = await withSession(
        Order.findOne({
          user: req.user._id,
          status: 'Delivered',
          'items.product': productId,
        }).select('_id'),
        session
      );
      if (!order) {
        throw httpError(403, 'You can only review products from a delivered order of yours');
      }

      if (await withSession(Review.exists({ user: req.user._id, product: productId }), session)) {
        throw httpError(409, 'You have already reviewed this product');
      }

      const created = await Review.create(
        [
          {
            product: productId,
            user: req.user._id,
            order: order._id,
            rating,
            title: title || '',
            comment,
            status: 'pending',
          },
        ],
        session ? { session } : {}
      );

      await recalculateProductRating(productId, session);
      return created[0];
    });
  } catch (error) {
    if (error.code === 11000) throw httpError(409, 'You have already reviewed this product');
    throw error;
  }

  await recordAudit({
    req,
    action: 'review.created',
    entityType: 'Review',
    entityId: review._id,
    metadata: { productId: review.product, rating: review.rating, status: review.status },
  });

  res.status(201).json({
    success: true,
    message: 'Thank you! Your review was submitted for moderation.',
    review,
  });
});

// @desc    Reviews written by the signed-in customer
// @route   GET /api/reviews/mine
// @access  Customer
export const getMyReviews = asyncHandler(async (req, res) => {
  const reviews = await Review.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .populate('product', 'name slug images status')
    .lean();

  res.json({ success: true, reviews });
});

// @desc    Edit your own review (moderation restarts)
// @route   PUT /api/reviews/:id
// @access  Owner only
export const updateReview = asyncHandler(async (req, res) => {
  const { rating, title, comment } = req.body;

  const review = await withTransaction(async (session) => {
    const existing = await withSession(Review.findById(req.params.id), session);
    if (!existing) throw httpError(404, 'Review not found');
    if (String(existing.user) !== String(req.user._id)) {
      throw httpError(403, 'You are not allowed to edit this review');
    }

    if (rating !== undefined) existing.rating = rating;
    if (title !== undefined) existing.title = title;
    if (comment !== undefined) existing.comment = comment;
    existing.status = 'pending';
    // A seller reply belongs to the original text; clear it until re-approved.
    existing.reply = null;

    await existing.save({ session });
    await recalculateProductRating(existing.product, session);
    return existing;
  });

  await recordAudit({
    req,
    action: 'review.updated',
    entityType: 'Review',
    entityId: review._id,
    metadata: { productId: review.product, status: review.status },
  });

  res.json({ success: true, message: 'Review updated and submitted for moderation', review });
});

// @desc    Delete a review and refresh product rating stats
// @route   DELETE /api/reviews/:id
// @access  Owner or admin
export const deleteReview = asyncHandler(async (req, res) => {
  const removed = await withTransaction(async (session) => {
    const review = await withSession(Review.findById(req.params.id), session);
    if (!review) throw httpError(404, 'Review not found');
    if (String(review.user) !== String(req.user._id) && !isAdmin(req.user)) {
      throw httpError(403, 'You are not allowed to delete this review');
    }

    const productId = review.product;
    await review.deleteOne({ session });
    await recalculateProductRating(productId, session);
    return { review, productId };
  });

  await recordAudit({
    req,
    action: 'review.deleted',
    entityType: 'Review',
    entityId: removed.review._id,
    metadata: { productId: removed.productId },
  });

  res.json({ success: true, message: 'Review deleted successfully' });
});

// @desc    List/filter all reviews for moderation
// @route   GET /api/reviews
// @access  Admin
export const getAllReviews = asyncHandler(async (req, res) => {
  const { status, product, page, limit } = req.query;
  const query = {};
  if (status) query.status = status;
  if (product) query.product = product;

  const [reviews, total] = await Promise.all([
    Review.find(query)
      .sort({ createdAt: -1 })
      .populate('user', 'name email')
      .populate('product', 'name slug status')
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Review.countDocuments(query),
  ]);

  res.json({ success: true, reviews, total, page, pages: Math.ceil(total / limit) });
});

// @desc    Approve, reject or hide a review
// @route   PATCH /api/reviews/:id/moderate
// @access  Admin
export const moderateReview = asyncHandler(async (req, res) => {
  const { status } = req.body;

  const review = await withTransaction(async (session) => {
    const existing = await withSession(Review.findById(req.params.id), session);
    if (!existing) throw httpError(404, 'Review not found');

    const previousStatus = existing.status;
    existing.status = status;
    await existing.save({ session });
    // Keep the product's public rating in sync with approval changes.
    await recalculateProductRating(existing.product, session);
    return { existing, previousStatus };
  });

  await recordAudit({
    req,
    action: 'review.moderated',
    entityType: 'Review',
    entityId: review.existing._id,
    metadata: {
      productId: review.existing.product,
      from: review.previousStatus,
      to: review.existing.status,
    },
  });

  res.json({
    success: true,
    message: 'Review status updated successfully',
    review: review.existing,
  });
});

// @desc    Reply to a review of your own product
// @route   POST /api/reviews/:id/reply
// @access  Owning seller or admin
export const replyToReview = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) throw httpError(404, 'Review not found');

  const product = await Product.findById(review.product).select('seller name');
  if (!product) throw httpError(404, 'Product not found');
  if (!isAdmin(req.user) && String(product.seller) !== String(req.user._id)) {
    throw httpError(403, 'You can only reply to reviews of your own products');
  }

  review.reply = { text: req.body.text, by: req.user._id, createdAt: new Date() };
  await review.save();

  await recordAudit({
    req,
    action: 'review.replied',
    entityType: 'Review',
    entityId: review._id,
    metadata: { productId: review.product },
  });

  res.json({ success: true, message: 'Reply added successfully', review });
});
