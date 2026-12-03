import { Router } from 'express';
import {
  getPlans,
  getAdminPlans,
  createPlan,
  updatePlan,
  deletePlan,
  getMySubscription,
  subscribe,
  updateSubscriptionStatus,
  getSubscriptions,
} from '../controllers/subscriptionController.js';
import { protect, adminOnly, sellerOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createPlanSchema,
  updatePlanSchema,
  subscribeSchema,
  subscriptionStatusSchema,
  planIdParamSchema,
  subscriptionIdParamSchema,
} from '../validators/subscription.js';

const router = Router();

router.get('/plans', getPlans);
router.get('/plans/admin', protect, adminOnly, getAdminPlans);
router.post('/plans', protect, adminOnly, validate(createPlanSchema), createPlan);
router.put(
  '/plans/:id',
  protect,
  adminOnly,
  validate(planIdParamSchema, 'params'),
  validate(updatePlanSchema),
  updatePlan
);
router.delete('/plans/:id', protect, adminOnly, validate(planIdParamSchema, 'params'), deletePlan);

router.get('/mine', protect, sellerOnly, getMySubscription);
router.post('/subscribe', protect, sellerOnly, validate(subscribeSchema), subscribe);

router.patch(
  '/:id/status',
  protect,
  adminOnly,
  validate(subscriptionIdParamSchema, 'params'),
  validate(subscriptionStatusSchema),
  updateSubscriptionStatus
);
router.get('/', protect, adminOnly, getSubscriptions);

export default router;
