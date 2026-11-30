import Dispute, { DISPUTE_STATUSES } from '../models/Dispute.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { hasRole, ROLES } from '../config/rbac.js';
import { recordAudit } from '../services/audit.js';

const sellerProductIds = async (sellerId) => {
  const products = await Product.find({ seller: sellerId }).select('_id').lean();
  return new Set(products.map((p) => String(p._id)));
};

const sellerInOrder = async (sellerId, order) => {
  const ids = await sellerProductIds(sellerId);
  return (order.items || []).some((i) => ids.has(String(i.product)));
};

const canAccessDispute = async (user, dispute) => {
  if (hasRole(user, ROLES.SUPER_ADMIN)) return true;
  if (String(dispute.openedBy) === String(user._id)) return true;
  if (hasRole(user, ROLES.SELLER)) {
    if (dispute.againstSeller && String(dispute.againstSeller) === String(user._id)) return true;
    const order = await Order.findById(dispute.order).select('items').lean();
    if (order && (await sellerInOrder(user._id, order))) return true;
  }
  return false;
};

export const createDispute = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.body.orderId);
  if (!order) throw httpError(404, 'Order not found');
  if (String(order.user) !== String(req.user._id)) {
    throw httpError(403, 'You can only open disputes for your own orders');
  }
  const existing = await Dispute.findOne({ order: order._id, openedBy: req.user._id, status: { $in: ['open', 'under_review'] } });
  if (existing) throw httpError(409, 'An active dispute already exists for this order');

  const dispute = await Dispute.create({
    order: order._id,
    openedBy: req.user._id,
    againstSeller: null,
    reason: req.body.reason,
    description: req.body.description,
    status: 'open',
    messages: [],
  });

  await recordAudit({ req, action: 'dispute.created', entityType: 'Dispute', entityId: dispute._id, metadata: { order: order._id, reason: dispute.reason } });
  res.status(201).json({ success: true, message: 'Dispute submitted', dispute });
});

export const getMyDisputes = asyncHandler(async (req, res) => {
  let filter = {};
  if (hasRole(req.user, ROLES.SUPER_ADMIN)) {
    if (req.query.status && DISPUTE_STATUSES.includes(req.query.status)) filter.status = req.query.status;
  } else if (hasRole(req.user, ROLES.SELLER)) {
    const ids = await sellerProductIds(req.user._id);
    const orderIds = await Order.find({ 'items.product': { $in: [...ids] } }).distinct('_id');
    filter = { $or: [{ againstSeller: req.user._id }, { order: { $in: orderIds } }] };
  } else {
    filter = { openedBy: req.user._id };
  }

  const disputes = await Dispute.find(filter)
    .populate('order', 'orderNumber status pricing createdAt')
    .populate('openedBy', 'name email')
    .populate('againstSeller', 'name email')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, disputes, count: disputes.length });
});

export const getDispute = asyncHandler(async (req, res) => {
  const dispute = await Dispute.findById(req.params.id)
    .populate('order', 'orderNumber status pricing items customer createdAt')
    .populate('openedBy', 'name email')
    .populate('againstSeller', 'name email')
    .populate('messages.author', 'name email role');
  if (!dispute) throw httpError(404, 'Dispute not found');
  if (!(await canAccessDispute(req.user, dispute))) throw httpError(403, 'You are not allowed to access this dispute');
  res.json({ success: true, dispute });
});

export const addDisputeMessage = asyncHandler(async (req, res) => {
  const dispute = await Dispute.findById(req.params.id);
  if (!dispute) throw httpError(404, 'Dispute not found');
  if (!(await canAccessDispute(req.user, dispute))) throw httpError(403, 'You are not allowed to access this dispute');
  if (['resolved', 'rejected', 'closed'].includes(dispute.status) && !hasRole(req.user, ROLES.SUPER_ADMIN)) {
    throw httpError(400, 'This dispute is closed for new messages');
  }

  dispute.messages.push({
    author: req.user._id,
    authorRole: req.userRole || req.user.role,
    message: req.body.message,
  });
  await dispute.save();
  await recordAudit({ req, action: 'dispute.message_added', entityType: 'Dispute', entityId: dispute._id, metadata: { status: dispute.status } });
  res.json({ success: true, message: 'Message added', dispute });
});

export const updateDisputeStatus = asyncHandler(async (req, res) => {
  const dispute = await Dispute.findById(req.params.id);
  if (!dispute) throw httpError(404, 'Dispute not found');

  const from = dispute.status;
  dispute.status = req.body.status;
  if (req.body.resolution !== undefined) dispute.resolution = req.body.resolution;
  await dispute.save();

  await recordAudit({ req, action: 'dispute.status_changed', entityType: 'Dispute', entityId: dispute._id, metadata: { from, to: dispute.status } });
  res.json({ success: true, message: 'Dispute status updated', dispute });
});
