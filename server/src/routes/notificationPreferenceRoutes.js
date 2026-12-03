import { Router } from 'express';
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from '../controllers/notificationPreferenceController.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { updateNotificationPreferenceSchema } from '../validators/notificationPreference.js';

const router = Router();

router.use(protect);

router.get('/', getNotificationPreferences);
router.put('/', validate(updateNotificationPreferenceSchema), updateNotificationPreferences);

export default router;
