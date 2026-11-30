import CommissionPolicy from '../models/CommissionPolicy.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { recordAudit } from '../services/audit.js';

export const getCommissionPolicies = asyncHandler(async (_req, res) => {
  const policies = await CommissionPolicy.find()
    .populate('seller', 'name email role')
    .populate('createdBy', 'name email')
    .sort({ scope: 1, createdAt: -1 })
    .lean();
  res.json({ success: true, policies, count: policies.length });
});

export const createCommissionPolicy = asyncHandler(async (req, res) => {
  const payload = {
    scope: req.body.scope,
    seller: req.body.scope === 'seller' ? req.body.seller : null,
    ratePercent: req.body.ratePercent,
    active: req.body.active,
    notes: req.body.notes,
    createdBy: req.user._id,
  };

  if (payload.scope === 'platform') {
    // Keep one active platform policy by deactivating previous active ones.
    if (payload.active) {
      await CommissionPolicy.updateMany({ scope: 'platform', active: true }, { $set: { active: false } });
    }
  }

  const policy = await CommissionPolicy.create(payload);
  await recordAudit({
    req,
    action: 'commission_policy.created',
    entityType: 'CommissionPolicy',
    entityId: policy._id,
    metadata: { scope: policy.scope, seller: policy.seller, ratePercent: policy.ratePercent, active: policy.active },
  });

  res.status(201).json({ success: true, message: 'Commission policy created', policy });
});

export const updateCommissionPolicy = asyncHandler(async (req, res) => {
  const policy = await CommissionPolicy.findById(req.params.id);
  if (!policy) throw httpError(404, 'Commission policy not found');

  if (req.body.scope !== undefined) policy.scope = req.body.scope;
  if (req.body.seller !== undefined || policy.scope === 'platform') {
    policy.seller = policy.scope === 'seller' ? req.body.seller : null;
  }
  if (req.body.ratePercent !== undefined) policy.ratePercent = req.body.ratePercent;
  if (req.body.active !== undefined) policy.active = req.body.active;
  if (req.body.notes !== undefined) policy.notes = req.body.notes;

  if (policy.scope === 'seller' && !policy.seller) {
    throw httpError(400, 'Seller is required for seller scope');
  }
  if (policy.scope === 'platform' && policy.active) {
    await CommissionPolicy.updateMany(
      { scope: 'platform', active: true, _id: { $ne: policy._id } },
      { $set: { active: false } }
    );
  }

  await policy.save();
  await recordAudit({
    req,
    action: 'commission_policy.updated',
    entityType: 'CommissionPolicy',
    entityId: policy._id,
    metadata: { scope: policy.scope, seller: policy.seller, ratePercent: policy.ratePercent, active: policy.active },
  });

  res.json({ success: true, message: 'Commission policy updated', policy });
});

export const deleteCommissionPolicy = asyncHandler(async (req, res) => {
  const policy = await CommissionPolicy.findById(req.params.id);
  if (!policy) throw httpError(404, 'Commission policy not found');
  await policy.deleteOne();
  await recordAudit({
    req,
    action: 'commission_policy.deleted',
    entityType: 'CommissionPolicy',
    entityId: policy._id,
    metadata: { scope: policy.scope, seller: policy.seller, ratePercent: policy.ratePercent },
  });
  res.json({ success: true, message: 'Commission policy deleted' });
});
