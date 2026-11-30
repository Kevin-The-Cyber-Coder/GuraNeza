import { Router } from 'express';
import { protect, adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createDisputeSchema, disputeMessageSchema, disputeStatusSchema, disputeIdParamSchema } from '../validators/dispute.js';
import {
  createDispute,
  getMyDisputes,
  getDispute,
  addDisputeMessage,
  updateDisputeStatus,
} from '../controllers/disputeController.js';

const router = Router();

router.use(protect);
router.post('/', validate(createDisputeSchema), createDispute);
router.get('/mine', getMyDisputes);
router.get('/:id', validate(disputeIdParamSchema, 'params'), getDispute);
router.post('/:id/messages', validate(disputeIdParamSchema, 'params'), validate(disputeMessageSchema), addDisputeMessage);
router.patch('/:id/status', adminOnly, validate(disputeIdParamSchema, 'params'), validate(disputeStatusSchema), updateDisputeStatus);

export default router;
