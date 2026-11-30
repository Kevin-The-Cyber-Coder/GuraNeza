import Announcement from '../models/Announcement.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { recordAudit } from '../services/audit.js';

/** Public visibility: active, already started and not yet expired. */
const visibleFilter = (audience) => {
  const now = new Date();
  const filter = {
    isActive: true,
    $and: [
      {
        $or: [
          { startsAt: null },
          { startsAt: { $exists: false } },
          { startsAt: { $lte: now } },
        ],
      },
      {
        $or: [
          { endsAt: null },
          { endsAt: { $exists: false } },
          { endsAt: { $gte: now } },
        ],
      },
    ],
  };

  // Announcements for everyone are visible to every audience.
  if (audience === 'customer' || audience === 'seller') {
    filter.$and.push({ $or: [{ audience: 'all' }, { audience }] });
  }
  return filter;
};

// @desc    List announcements visible right now (public)
// @route   GET /api/announcements
// @access  Public
export const getAnnouncements = asyncHandler(async (req, res) => {
  const announcements = await Announcement.find(visibleFilter(req.query.audience))
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, announcements });
});

// @desc    Get one active/visible announcement (public)
// @route   GET /api/announcements/:id
// @access  Public
export const getAnnouncementById = asyncHandler(async (req, res) => {
  const announcement = await Announcement.findOne({
    _id: req.params.id,
    ...visibleFilter(),
  }).lean();

  if (!announcement) throw httpError(404, 'Announcement not found');
  res.json({ success: true, announcement });
});

// @desc    List every announcement, including drafts and expired ones
// @route   GET /api/announcements/admin
// @access  Admin
export const getAdminAnnouncements = asyncHandler(async (_req, res) => {
  const announcements = await Announcement.find().sort({ createdAt: -1 }).lean();
  res.json({ success: true, announcements, count: announcements.length });
});

// @desc    Create an announcement
// @route   POST /api/announcements
// @access  Admin
export const createAnnouncement = asyncHandler(async (req, res) => {
  const announcement = await Announcement.create({
    ...req.body,
    createdBy: req.user._id,
  });

  await recordAudit({
    req,
    action: 'announcement.created',
    entityType: 'Announcement',
    entityId: announcement._id,
    metadata: {
      title: announcement.title,
      audience: announcement.audience,
      isActive: announcement.isActive,
    },
  });

  res.status(201).json({ success: true, message: 'Announcement created', announcement });
});

// @desc    Update an announcement
// @route   PUT /api/announcements/:id
// @access  Admin
export const updateAnnouncement = asyncHandler(async (req, res) => {
  const announcement = await Announcement.findById(req.params.id);
  if (!announcement) throw httpError(404, 'Announcement not found');

  Object.assign(announcement, req.body);
  if (
    announcement.startsAt &&
    announcement.endsAt &&
    new Date(announcement.endsAt) <= new Date(announcement.startsAt)
  ) {
    throw httpError(400, 'endsAt must be after startsAt');
  }
  await announcement.save();

  await recordAudit({
    req,
    action: 'announcement.updated',
    entityType: 'Announcement',
    entityId: announcement._id,
    metadata: {
      title: announcement.title,
      audience: announcement.audience,
      isActive: announcement.isActive,
    },
  });

  res.json({ success: true, message: 'Announcement updated', announcement });
});

// @desc    Delete an announcement
// @route   DELETE /api/announcements/:id
// @access  Admin
export const deleteAnnouncement = asyncHandler(async (req, res) => {
  const announcement = await Announcement.findByIdAndDelete(req.params.id);
  if (!announcement) throw httpError(404, 'Announcement not found');

  await recordAudit({
    req,
    action: 'announcement.deleted',
    entityType: 'Announcement',
    entityId: announcement._id,
    metadata: { title: announcement.title },
  });

  res.json({ success: true, message: 'Announcement deleted' });
});
