import { Router } from 'express';
import {
  getDeliveryConfig,
  listRiders,
  createRider,
  updateRider,
  deleteRider,
  listDeliveries,
  getDeliveryForOrder,
  createDelivery,
  updateDelivery,
} from '../controllers/deliveryController.js';
import { protect, adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  riderCreateSchema,
  riderUpdateSchema,
  createDeliverySchema,
  updateDeliverySchema,
  listDeliveriesSchema,
  idParamSchema,
  orderIdParamSchema,
} from '../validators/delivery.js';

const router = Router();

// Public
router.get('/config', getDeliveryConfig);

// Admin: internal riders (no user accounts or logins)
router.get('/riders', protect, adminOnly, listRiders);
router.post('/riders', protect, adminOnly, validate(riderCreateSchema), createRider);
router.put(
  '/riders/:id',
  protect,
  adminOnly,
  validate(idParamSchema, 'params'),
  validate(riderUpdateSchema),
  updateRider
);
router.delete(
  '/riders/:id',
  protect,
  adminOnly,
  validate(idParamSchema, 'params'),
  deleteRider
);

// Admin: delivery records
router.get('/', protect, adminOnly, validate(listDeliveriesSchema, 'query'), listDeliveries);
router.post('/', protect, adminOnly, validate(createDeliverySchema), createDelivery);
router.patch(
  '/:id',
  protect,
  adminOnly,
  validate(idParamSchema, 'params'),
  validate(updateDeliverySchema),
  updateDelivery
);

// Admin / seller with items / customer owner
router.get('/order/:orderId', protect, validate(orderIdParamSchema, 'params'), getDeliveryForOrder);

export default router;
