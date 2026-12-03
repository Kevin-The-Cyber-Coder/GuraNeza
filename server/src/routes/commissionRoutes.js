import { Router } from 'express';
import { protect, adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { commissionPolicySchema, commissionIdParamSchema } from '../validators/commission.js';
import {
  getCommissionPolicies,
  createCommissionPolicy,
  updateCommissionPolicy,
  deleteCommissionPolicy,
} from '../controllers/commissionController.js';

const router = Router();

router.use(protect, adminOnly);
router.get('/', getCommissionPolicies);
router.post('/', validate(commissionPolicySchema), createCommissionPolicy);
router.put('/:id', validate(commissionIdParamSchema, 'params'), validate(commissionPolicySchema), updateCommissionPolicy);
router.delete('/:id', validate(commissionIdParamSchema, 'params'), deleteCommissionPolicy);

export default router;
