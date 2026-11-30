import { Router } from 'express';
import {
  getAnnouncements,
  getAnnouncementById,
  getAdminAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
} from '../controllers/announcementController.js';
import { protect, adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  announcementSchema,
  announcementUpdateSchema,
  announcementQuerySchema,
  announcementIdParamSchema,
} from '../validators/announcement.js';

const router = Router();

router.get('/', validate(announcementQuerySchema, 'query'), getAnnouncements);
router.get('/admin', protect, adminOnly, getAdminAnnouncements);
router.post('/', protect, adminOnly, validate(announcementSchema), createAnnouncement);
router.put(
  '/:id',
  protect,
  adminOnly,
  validate(announcementIdParamSchema, 'params'),
  validate(announcementUpdateSchema),
  updateAnnouncement
);
router.delete('/:id', protect, adminOnly, validate(announcementIdParamSchema, 'params'), deleteAnnouncement);
router.get('/:id', validate(announcementIdParamSchema, 'params'), getAnnouncementById);

export default router;
