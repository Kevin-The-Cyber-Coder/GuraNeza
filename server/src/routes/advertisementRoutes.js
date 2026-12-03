import { Router } from 'express';
import { protect, adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createAdvertisementSchema, updateAdvertisementSchema, adIdParamSchema } from '../validators/advertisement.js';
import {
  getPublicAdvertisements,
  getAdminAdvertisements,
  createAdvertisement,
  updateAdvertisement,
  deleteAdvertisement,
} from '../controllers/advertisementController.js';

const router = Router();

router.get('/', getPublicAdvertisements);
router.get('/admin', protect, adminOnly, getAdminAdvertisements);
router.post('/', protect, adminOnly, validate(createAdvertisementSchema), createAdvertisement);
router.put('/:id', protect, adminOnly, validate(adIdParamSchema, 'params'), validate(updateAdvertisementSchema), updateAdvertisement);
router.delete('/:id', protect, adminOnly, validate(adIdParamSchema, 'params'), deleteAdvertisement);

export default router;
