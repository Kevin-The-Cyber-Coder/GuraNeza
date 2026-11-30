import SubscriptionPlan from '../models/SubscriptionPlan.js';
import SellerSubscription from '../models/SellerSubscription.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { recordAudit } from '../services/audit.js';

// @desc    List active plans (public)
// @route   GET /api/subscriptions/plans
// @access  Public
export const getPlans = asyncHandler(async (_req, res) => {
  const plans = await SubscriptionPlan.find({ isActive: true }).sort({ price: 1 }).lean();
  res.json({ success: true, plans, count: plans.length });
});

// @desc    List every plan, including inactive ones
// @route   GET /api/subscriptions/plans/admin
// @access  Admin
export const getAdminPlans = asyncHandler(async (_req, res) => {
  const plans = await SubscriptionPlan.find().sort({ createdAt: -1 }).lean();
  res.json({ success: true, plans, count: plans.length });
});

// @desc    Create a subscription plan
// @route   POST /api/subscriptions/plans
// @access  Admin
export const createPlan = asyncHandler(async (req, res) => {
  if (await SubscriptionPlan.exists({ code: req.body.code })) {
    throw httpError(409, 'A plan with this code already exists');
  }

  const plan = await SubscriptionPlan.create(req.body);

  await recordAudit({
    req,
    action: 'subscription_plan.created',
    entityType: 'SubscriptionPlan',
    entityId: plan._id,
    metadata: { code: plan.code, price: plan.price, billingCycle: plan.billingCycle },
  });

  res.status(201).json({ success: true, message: 'Plan created', plan });
});

// @desc    Update a subscription plan
// @route   PUT /api/subscriptions/plans/:id
// @access  Admin
export const updatePlan = asyncHandler(async (req, res) => {
  const plan = await SubscriptionPlan.findById(req.params.id);
  if (!plan) throw httpError(404, 'Plan not found');

  if (req.body.code && req.body.code !== plan.code) {
    if (await SubscriptionPlan.exists({ code: req.body.code, _id: { $ne: plan._id } })) {
      throw httpError(409, 'A plan with this code already exists');
    }
  }

  Object.assign(plan, req.body);
  await plan.save();

  await recordAudit({
    req,
    action: 'subscription_plan.updated',
    entityType: 'SubscriptionPlan',
    entityId: plan._id,
    metadata: { code: plan.code, isActive: plan.isActive },
  });

  res.json({ success: true, message: 'Plan updated', plan });
});

// @desc    Delete a subscription plan
// @route   DELETE /api/subscriptions/plans/:id
// @access  Admin
export const deletePlan = asyncHandler(async (req, res) => {
  const plan = await SubscriptionPlan.findByIdAndDelete(req.params.id);
  if (!plan) throw httpError(404, 'Plan not found');

  await recordAudit({
    req,
    action: 'subscription_plan.deleted',
    entityType: 'SubscriptionPlan',
    entityId: plan._id,
    metadata: { code: plan.code },
  });

  res.json({ success: true, message: 'Plan deleted' });
});

// @desc    Current seller's latest subscription (null when none)
// @route   GET /api/subscriptions/mine
// @access  Seller
export const getMySubscription = asyncHandler(async (req, res) => {
  const subscription = await SellerSubscription.findOne({ seller: req.user._id })
    .sort({ createdAt: -1, _id: -1 })
    .populate('plan')
    .lean();

  res.json({ success: true, subscription: subscription || null });
});

// @desc    Request a subscription; stays pending until payment is confirmed
// @route   POST /api/subscriptions/subscribe
// @access  Seller
export const subscribe = asyncHandler(async (req, res) => {
  const plan = await SubscriptionPlan.findOne({ _id: req.body.planId, isActive: true });
  if (!plan) throw httpError(404, 'Plan not found or no longer available');

  const subscription = await SellerSubscription.create({
    seller: req.user._id,
    plan: plan._id,
    status: 'pending_activation',
    activatedAt: null,
  });

  await recordAudit({
    req,
    action: 'subscription.requested',
    entityType: 'SellerSubscription',
    entityId: subscription._id,
    metadata: { planId: plan._id, planCode: plan.code, status: subscription.status },
  });

  res.status(201).json({
    success: true,
    message: 'Subscription request received. Access starts once payment is confirmed.',
    subscription,
  });
});

// @desc    Change a subscription's status (only active grants access)
// @route   PATCH /api/subscriptions/:id/status
// @access  Admin
export const updateSubscriptionStatus = asyncHandler(async (req, res) => {
  const subscription = await SellerSubscription.findById(req.params.id).populate('plan');
  if (!subscription) throw httpError(404, 'Subscription not found');

  const previousStatus = subscription.status;
  subscription.status = req.body.status;
  if (subscription.status === 'active' && !subscription.activatedAt) {
    subscription.activatedAt = new Date();
  }
  await subscription.save();

  await recordAudit({
    req,
    action: 'subscription.status_changed',
    entityType: 'SellerSubscription',
    entityId: subscription._id,
    metadata: { from: previousStatus, to: subscription.status },
  });

  res.json({ success: true, message: 'Subscription status updated', subscription });
});

// @desc    List all seller subscriptions
// @route   GET /api/subscriptions
// @access  Admin
export const getSubscriptions = asyncHandler(async (_req, res) => {
  const subscriptions = await SellerSubscription.find()
    .populate('seller', 'name email role')
    .populate('plan')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, subscriptions, count: subscriptions.length });
});
