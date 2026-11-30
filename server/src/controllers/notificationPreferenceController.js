import NotificationPreference, {
  DEFAULT_NOTIFICATION_PREFERENCES,
} from '../models/NotificationPreference.js';
import { asyncHandler } from '../middleware/error.js';
import { recordAudit } from '../services/audit.js';

const defaults = () => ({
  channels: { ...DEFAULT_NOTIFICATION_PREFERENCES.channels },
  categories: { ...DEFAULT_NOTIFICATION_PREFERENCES.categories },
});

/** Returns the user's preference document, creating it with defaults on first use. */
const ensurePreference = async (userId) => {
  try {
    return await NotificationPreference.findOneAndUpdate(
      { user: userId },
      { $setOnInsert: defaults() },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    // Concurrent first reads can race the unique index; the winner's doc is enough.
    return NotificationPreference.findOne({ user: userId });
  }
};

// @desc    Get the signed-in user's stored notification preferences
// @route   GET /api/notification-preferences
// @access  Any authenticated role
export const getNotificationPreferences = asyncHandler(async (req, res) => {
  const preferences = await ensurePreference(req.user._id);
  res.json({ success: true, preferences });
});

// @desc    Update channels and categories (preferences only, no sending)
// @route   PUT /api/notification-preferences
// @access  Any authenticated role
export const updateNotificationPreferences = asyncHandler(async (req, res) => {
  await ensurePreference(req.user._id);

  const set = {};
  for (const [channel, enabled] of Object.entries(req.body.channels || {})) {
    set[`channels.${channel}`] = enabled;
  }
  for (const [category, enabled] of Object.entries(req.body.categories || {})) {
    set[`categories.${category}`] = enabled;
  }

  const preferences = await NotificationPreference.findOneAndUpdate(
    { user: req.user._id },
    { $set: set },
    { new: true }
  );

  await recordAudit({
    req,
    action: 'notificationPreference.updated',
    entityType: 'NotificationPreference',
    entityId: preferences._id,
    metadata: { updates: set },
  });

  res.json({
    success: true,
    message: 'Notification preferences updated',
    preferences,
  });
});
