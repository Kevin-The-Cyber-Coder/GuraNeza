import { Router } from 'express';
import {
  getPaymentConfig,
  createPayment,
  getMyPayments,
  getAllPayments,
  verifyPayment,
  getPaymentById,
} from '../controllers/paymentController.js';
import { protect, customerOnly, adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createPaymentSchema,
  listPaymentsSchema,
  verifyPaymentSchema,
  paymentIdSchema,
} from '../validators/payment.js';

const router = Router();

// Public / customer
router.get('/config', getPaymentConfig);
router.post('/', protect, customerOnly, validate(createPaymentSchema), createPayment);
router.get('/mine', protect, customerOnly, getMyPayments);

// Admin
router.get('/', protect, adminOnly, validate(listPaymentsSchema, 'query'), getAllPayments);
router.patch(
  '/:id/verify',
  protect,
  adminOnly,
  validate(paymentIdSchema, 'params'),
  validate(verifyPaymentSchema),
  verifyPayment
);

// Owner or admin
router.get('/:id', protect, validate(paymentIdSchema, 'params'), getPaymentById);

export default router;
