import { Router } from 'express';
import {
  createContact,
  getContacts,
  getContactById,
  updateContact,
  deleteContact,
} from '../controllers/contactController.js';
import { protect, adminOnly } from '../middleware/auth.js';
import { formLimiter } from '../middleware/security.js';
import { validate } from '../middleware/validate.js';
import { contactSchema, contactUpdateSchema } from '../validators/contact.js';

const router = Router();

router.post('/', formLimiter, validate(contactSchema), createContact);
router.get('/', protect, adminOnly, getContacts);
router.get('/:id', protect, adminOnly, getContactById);
router.put('/:id', protect, adminOnly, validate(contactUpdateSchema), updateContact);
router.delete('/:id', protect, adminOnly, deleteContact);

export default router;
