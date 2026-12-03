import { Router } from 'express';
import { protect, adminOnly, sellerOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createPayoutSchema, payoutStatusSchema, payoutIdParamSchema } from '../validators/payout.js';
import {
  getMyEarnings,
  getMyPayouts,
  createPayoutRequest,
  getPayouts,
  updatePayoutStatus,
} from '../controllers/payoutController.js';

const router = Router();

router.get('/earnings/me', protect, sellerOnly, getMyEarnings);
router.get('/mine', protect, sellerOnly, getMyPayouts);
router.post('/', protect, sellerOnly, validate(createPayoutSchema), createPayoutRequest);
router.get('/', protect, adminOnly, getPayouts);
router.patch('/:id/status', protect, adminOnly, validate(payoutIdParamSchema, 'params'), validate(payoutStatusSchema), updatePayoutStatus);

export default router;
