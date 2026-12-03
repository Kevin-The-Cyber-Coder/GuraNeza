import { Router } from 'express';
import {
  getActivePromotions,
  listPromotions,
  createPromotion,
  updatePromotion,
  deletePromotion,
  validatePromo,
} from '../controllers/promotionController.js';
import { protect, customerOnly, authorize } from '../middleware/auth.js';
import { ROLES } from '../config/rbac.js';
import { validate } from '../middleware/validate.js';
import {
  createPromotionSchema,
  updatePromotionSchema,
  validatePromoSchema,
  activePromotionsSchema,
  listPromotionsSchema,
  promotionIdSchema,
} from '../validators/promotion.js';

const router = Router();

// Public
router.get('/active', validate(activePromotionsSchema, 'query'), getActivePromotions);

// Admin / seller management
router.get(
  '/',
  protect,
  authorize(ROLES.SUPER_ADMIN, ROLES.SELLER),
  validate(listPromotionsSchema, 'query'),
  listPromotions
);
router.post(
  '/',
  protect,
  authorize(ROLES.SUPER_ADMIN, ROLES.SELLER),
  validate(createPromotionSchema),
  createPromotion
);
router.put(
  '/:id',
  protect,
  authorize(ROLES.SUPER_ADMIN, ROLES.SELLER),
  validate(promotionIdSchema, 'params'),
  validate(updatePromotionSchema),
  updatePromotion
);
router.delete(
  '/:id',
  protect,
  authorize(ROLES.SUPER_ADMIN, ROLES.SELLER),
  validate(promotionIdSchema, 'params'),
  deletePromotion
);

// Customer validation (never redeems)
router.post('/validate', protect, customerOnly, validate(validatePromoSchema), validatePromo);

export default router;
