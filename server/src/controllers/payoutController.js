import PayoutRequest, { PAYOUT_STATUSES } from '../models/PayoutRequest.js';
import CommissionPolicy from '../models/CommissionPolicy.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { recordAudit } from '../services/audit.js';

const getEffectiveRate = async (sellerId) => {
  const sellerPolicy = await CommissionPolicy.findOne({ scope: 'seller', seller: sellerId, active: true })
    .sort({ createdAt: -1 })
    .lean();
  if (sellerPolicy) return sellerPolicy.ratePercent;
  const platform = await CommissionPolicy.findOne({ scope: 'platform', active: true }).sort({ createdAt: -1 }).lean();
  return platform ? platform.ratePercent : 0;
};

export const computeSellerEarnings = async (sellerId) => {
  const products = await Product.find({ seller: sellerId }).select('_id').lean();
  const productIds = new Set(products.map((p) => String(p._id)));
  const orders = await Order.find({ status: 'Delivered', 'items.product': { $in: [...productIds] } })
    .select('items pricing status createdAt')
    .lean();

  let gross = 0;
  let deliveredOrderCount = 0;
  for (const order of orders) {
    let orderGross = 0;
    for (const item of order.items || []) {
      if (productIds.has(String(item.product))) {
        orderGross += Number(item.price || 0) * Number(item.quantity || 0);
      }
    }
    if (orderGross > 0) {
      gross += orderGross;
      deliveredOrderCount += 1;
    }
  }

  const ratePercent = await getEffectiveRate(sellerId);
  const commission = Math.round((gross * ratePercent) / 100);
  const net = Math.max(0, gross - commission);

  const payouts = await PayoutRequest.find({
    seller: sellerId,
    status: { $in: ['pending', 'approved', 'paid'] },
  }).lean();
  const reserved = payouts.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const paidOut = payouts.filter((p) => p.status === 'paid').reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingPayout = payouts.filter((p) => p.status === 'pending' || p.status === 'approved').reduce((sum, p) => sum + Number(p.amount || 0), 0);

  return {
    gross,
    commissionRatePercent: ratePercent,
    commission,
    net,
    reserved,
    paidOut,
    pendingPayout,
    available: Math.max(0, net - reserved),
    deliveredOrderCount,
    currency: 'RWF',
  };
};

export const getMyEarnings = asyncHandler(async (req, res) => {
  const earnings = await computeSellerEarnings(req.user._id);
  res.json({ success: true, earnings });
});

export const getMyPayouts = asyncHandler(async (req, res) => {
  const payouts = await PayoutRequest.find({ seller: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, payouts, count: payouts.length });
});

export const createPayoutRequest = asyncHandler(async (req, res) => {
  const earnings = await computeSellerEarnings(req.user._id);
  const amount = req.body.amount;
  if (amount > earnings.available) {
    throw httpError(400, `Requested amount exceeds available balance (${earnings.available} ${earnings.currency})`);
  }
  const payout = await PayoutRequest.create({
    seller: req.user._id,
    amount,
    currency: 'RWF',
    note: req.body.note || '',
  });
  await recordAudit({ req, action: 'payout.requested', entityType: 'PayoutRequest', entityId: payout._id, metadata: { amount, currency: payout.currency } });
  res.status(201).json({ success: true, message: 'Payout request submitted', payout });
});

export const getPayouts = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status && PAYOUT_STATUSES.includes(req.query.status)) filter.status = req.query.status;
  const payouts = await PayoutRequest.find(filter)
    .populate('seller', 'name email role')
    .populate('reviewedBy', 'name email')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, payouts, count: payouts.length });
});

export const updatePayoutStatus = asyncHandler(async (req, res) => {
  const payout = await PayoutRequest.findById(req.params.id);
  if (!payout) throw httpError(404, 'Payout request not found');
  if (['rejected', 'paid'].includes(payout.status)) {
    throw httpError(409, 'This payout request has already been finalized');
  }

  const from = payout.status;
  const to = req.body.status;
  const allowed = { pending: ['approved', 'rejected'], approved: ['paid', 'rejected'] };
  if (!(allowed[from] || []).includes(to)) {
    throw httpError(400, `Cannot change payout status from ${from} to ${to}`);
  }

  payout.status = to;
  payout.adminNote = req.body.adminNote ?? payout.adminNote;
  payout.reviewedBy = req.user._id;
  payout.reviewedAt = new Date();
  await payout.save();

  await recordAudit({
    req,
    action: 'payout.status_changed',
    entityType: 'PayoutRequest',
    entityId: payout._id,
    metadata: { from, to, seller: payout.seller, amount: payout.amount },
  });

  res.json({ success: true, message: 'Payout status updated', payout });
});
