import Payment from '../models/Payment.js';
import Order from '../models/Order.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { hasRole, ROLES } from '../config/rbac.js';
import { withTransaction } from '../utils/transaction.js';
import { recordAudit } from '../services/audit.js';

const withSession = (query, session) => (session ? query.session(session) : query);
const saveWithSession = (doc, session) => doc.save(session ? { session } : {});

const isDuplicateReference = (error) =>
  error?.code === 11000 &&
  Boolean(
    error.keyPattern?.reference ||
      String(error.message || '').includes('reference')
  );

// @desc    Advertise honestly: no provider credentials, manual verification only
// @route   GET /api/payments/config
// @access  Public
export const getPaymentConfig = asyncHandler(async (_req, res) => {
  res.json({
    success: true,
    config: {
      provider: 'flutterwave-ready',
      configured: false,
      manualVerificationRequired: true,
      methods: ['mobile-money', 'bank-transfer', 'cash-on-delivery'],
    },
  });
});

// @desc    Submit a payment instruction for manual verification
// @route   POST /api/payments
// @access  Customer
export const createPayment = asyncHandler(async (req, res) => {
  const { orderId, method, amount, reference, note } = req.body;
  const normalizedReference = String(reference || '')
    .trim()
    .toLowerCase();

  const payment = await withTransaction(async (session) => {
    const order = await withSession(Order.findOne({ _id: orderId, user: req.user._id }), session);
    if (!order) throw httpError(404, 'Order not found');

    if (normalizedReference) {
      const existing = await withSession(
        Payment.findOne({ user: req.user._id, reference: normalizedReference, status: 'pending' }),
        session
      );
      if (existing) {
        throw httpError(409, 'A pending payment already uses this reference');
      }
    }

    try {
      const created = await Payment.create(
        [
          {
            order: order._id,
            user: req.user._id,
            method,
            amount,
            reference: normalizedReference,
            note,
            // Status is always server-controlled; client fields are stripped by validate().
            status: 'pending',
          },
        ],
        session ? { session } : {}
      );
      return created[0];
    } catch (error) {
      if (isDuplicateReference(error)) {
        throw httpError(409, 'A pending payment already uses this reference');
      }
      throw error;
    }
  });

  await recordAudit({
    req,
    action: 'payment.created',
    entityType: 'Payment',
    entityId: payment._id,
    metadata: { order: payment.order, method: payment.method, amount: payment.amount },
  });

  res.status(201).json({
    success: true,
    message: 'Payment submitted for review. No charge has been made automatically.',
    payment,
  });
});

// @desc    Payments belonging to the logged-in customer
// @route   GET /api/payments/mine
// @access  Customer
export const getMyPayments = asyncHandler(async (req, res) => {
  const payments = await Payment.find({ user: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, payments, count: payments.length });
});

// @desc    All payments with optional status / method filters
// @route   GET /api/payments
// @access  Admin
export const getAllPayments = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.method) filter.method = req.query.method;

  const payments = await Payment.find(filter)
    .sort({ createdAt: -1 })
    .populate('user', 'name email')
    .populate('order', 'orderNumber status paymentStatus')
    .lean();

  res.json({ success: true, payments, count: payments.length });
});

// @desc    Manually verify or reject a payment and sync the order
// @route   PATCH /api/payments/:id/verify
// @access  Admin
export const verifyPayment = asyncHandler(async (req, res) => {
  const { status, note } = req.body;

  const result = await withTransaction(async (session) => {
    const payment = await withSession(Payment.findById(req.params.id), session);
    if (!payment) throw httpError(404, 'Payment not found');
    if (payment.status !== 'pending') {
      throw httpError(409, 'This payment has already been reviewed');
    }

    const order = await withSession(Order.findById(payment.order), session);
    if (!order) throw httpError(404, 'Order for this payment no longer exists');

    if (status === 'verified' && Number(payment.amount) !== Number(order.pricing.total)) {
      throw httpError(400, 'Payment amount does not match the order total');
    }

    payment.status = status;
    if (note) payment.note = note;
    payment.verifiedAt = new Date();
    payment.verifiedBy = req.user._id;

    order.paymentStatus = status === 'verified' ? 'paid' : 'failed';
    await saveWithSession(payment, session);
    await saveWithSession(order, session);

    return { payment, order };
  });

  await recordAudit({
    req,
    action: result.payment.status === 'verified' ? 'payment.verified' : 'payment.rejected',
    entityType: 'Payment',
    entityId: result.payment._id,
    metadata: {
      order: result.payment.order,
      amount: result.payment.amount,
      orderTotal: result.order.pricing.total,
    },
  });

  res.json({
    success: true,
    message: result.payment.status === 'verified' ? 'Payment verified' : 'Payment rejected',
    payment: result.payment,
    order: result.order,
  });
});

// @desc    A single payment, visible to its owner or an admin
// @route   GET /api/payments/:id
// @access  Customer owner or Admin
export const getPaymentById = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id)
    .populate('order', 'orderNumber status paymentStatus pricing')
    .lean();
  if (!payment) throw httpError(404, 'Payment not found');

  const isAdmin = hasRole(req.user, ROLES.SUPER_ADMIN);
  const isOwner = String(payment.user) === String(req.user._id);
  if (!isAdmin && !isOwner) {
    throw httpError(403, 'You are not allowed to view this payment');
  }

  res.json({ success: true, payment });
});
