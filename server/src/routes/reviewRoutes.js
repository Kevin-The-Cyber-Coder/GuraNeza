import { Router } from 'express';
import {
  getProductReviews,
  createReview,
  getMyReviews,
  updateReview,
  deleteReview,
  getAllReviews,
  moderateReview,
  replyToReview,
} from '../controllers/reviewController.js';
import { protect, customerOnly, adminOnly, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../config/rbac.js';
import {
  createReviewSchema,
  updateReviewSchema,
  moderateReviewSchema,
  reviewReplySchema,
  listReviewsSchema,
  reviewIdParamSchema,
  reviewProductParamSchema,
} from '../validators/review.js';

const router = Router();

// Public / customer
router.get('/product/:productId', validate(reviewProductParamSchema, 'params'), getProductReviews);
router.get('/mine', protect, customerOnly, getMyReviews);
router.post('/', protect, customerOnly, validate(createReviewSchema), createReview);

// Moderation
router.get('/', protect, adminOnly, validate(listReviewsSchema, 'query'), getAllReviews);
router.patch(
  '/:id/moderate',
  protect,
  adminOnly,
  validate(reviewIdParamSchema, 'params'),
  validate(moderateReviewSchema),
  moderateReview
);

// Owner / seller actions
router.put(
  '/:id',
  protect,
  validate(reviewIdParamSchema, 'params'),
  validate(updateReviewSchema),
  updateReview
);
router.delete('/:id', protect, validate(reviewIdParamSchema, 'params'), deleteReview);
router.post(
  '/:id/reply',
  protect,
  authorize(ROLES.SUPER_ADMIN, 'admin', ROLES.SELLER, 'seller'),
  validate(reviewIdParamSchema, 'params'),
  validate(reviewReplySchema),
  replyToReview
);

export default router;
