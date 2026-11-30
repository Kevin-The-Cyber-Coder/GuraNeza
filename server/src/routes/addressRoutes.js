import { Router } from 'express';
import {
  getAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
} from '../controllers/addressController.js';
import { protect, customerOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  addressIdParamSchema,
  createAddressSchema,
  updateAddressSchema,
} from '../validators/address.js';

const router = Router();

router.use(protect, customerOnly);

router.get('/', getAddresses);
router.post('/', validate(createAddressSchema), createAddress);
router.put(
  '/:id',
  validate(addressIdParamSchema, 'params'),
  validate(updateAddressSchema),
  updateAddress
);
router.delete('/:id', validate(addressIdParamSchema, 'params'), deleteAddress);

export default router;
