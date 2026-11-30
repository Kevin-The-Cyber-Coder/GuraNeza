import Advertisement from '../models/Advertisement.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { recordAudit } from '../services/audit.js';

const isLive = (ad, now = new Date()) => {
  if (!ad.active) return false;
  if (ad.startsAt && ad.startsAt > now) return false;
  if (ad.endsAt && ad.endsAt < now) return false;
  return true;
};

export const getPublicAdvertisements = asyncHandler(async (req, res) => {
  const now = new Date();
  const filter = { active: true, $and: [{ $or: [{ startsAt: null }, { startsAt: { $lte: now } }] }, { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] }] };
  if (req.query.placement) filter.placement = req.query.placement;
  const ads = await Advertisement.find(filter).sort({ createdAt: -1 }).lean();
  res.json({ success: true, advertisements: ads, count: ads.length });
});

export const getAdminAdvertisements = asyncHandler(async (_req, res) => {
  const ads = await Advertisement.find().sort({ createdAt: -1 }).lean();
  const now = new Date();
  res.json({ success: true, advertisements: ads.map((ad) => ({ ...ad, live: isLive(ad, now) })), count: ads.length });
});

export const createAdvertisement = asyncHandler(async (req, res) => {
  const ad = await Advertisement.create({ ...req.body, createdBy: req.user._id });
  await recordAudit({ req, action: 'advertisement.created', entityType: 'Advertisement', entityId: ad._id, metadata: { title: ad.title, placement: ad.placement, active: ad.active } });
  res.status(201).json({ success: true, message: 'Advertisement created', advertisement: ad });
});

export const updateAdvertisement = asyncHandler(async (req, res) => {
  const ad = await Advertisement.findById(req.params.id);
  if (!ad) throw httpError(404, 'Advertisement not found');
  Object.assign(ad, req.body);
  await ad.save();
  await recordAudit({ req, action: 'advertisement.updated', entityType: 'Advertisement', entityId: ad._id, metadata: { title: ad.title, placement: ad.placement, active: ad.active } });
  res.json({ success: true, message: 'Advertisement updated', advertisement: ad });
});

export const deleteAdvertisement = asyncHandler(async (req, res) => {
  const ad = await Advertisement.findById(req.params.id);
  if (!ad) throw httpError(404, 'Advertisement not found');
  await ad.deleteOne();
  await recordAudit({ req, action: 'advertisement.deleted', entityType: 'Advertisement', entityId: ad._id, metadata: { title: ad.title } });
  res.json({ success: true, message: 'Advertisement deleted' });
});
