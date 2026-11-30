import Delivery from '../models/Delivery.js';
import Rider from '../models/Rider.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { hasRole, ROLES } from '../config/rbac.js';
import { withTransaction } from '../utils/transaction.js';
import { recordAudit } from '../services/audit.js';

const withSession = (query, session) => (session ? query.session(session) : query);
const saveWithSession = (doc, session) => doc.save(session ? { session } : {});

// Mirrors the order state machine so delivery can never invent a legal-looking
// order state. A delivery may complete while the order is not shippable; in
// that case the delivery is recorded but the order is left untouched.
const ORDER_TRANSITIONS = {
  Pending: ['Processing', 'Cancelled'],
  Processing: ['Shipped', 'Cancelled'],
  Shipped: ['Delivered', 'Cancelled'],
  Delivered: [],
  Cancelled: [],
};

const DELIVERY_TRANSITIONS = {
  pending: ['assigned', 'in_transit', 'failed'],
  assigned: ['in_transit', 'failed'],
  in_transit: ['delivered', 'failed'],
  delivered: [],
  failed: [],
};

const assertRiderAvailable = async (riderId, session) => {
  if (!riderId) return null;
  const rider = await withSession(Rider.findById(riderId), session);
  if (!rider) throw httpError(404, 'Rider not found');
  if (rider.status !== 'active') throw httpError(400, 'Rider is not active');
  return rider;
};

/** Returns true only when the order was legitimately moved to Delivered. */
const markOrderDelivered = async (order, session) => {
  if (!(ORDER_TRANSITIONS[order.status] || []).includes('Delivered')) return false;
  order.status = 'Delivered';
  order.timeline.push({
    status: 'Delivered',
    note: 'Delivery marked as delivered',
    date: new Date(),
  });
  await saveWithSession(order, session);
  return true;
};

// @desc    Delivery configuration (no third-party credentials)
// @route   GET /api/delivery/config
// @access  Public
export const getDeliveryConfig = asyncHandler(async (_req, res) => {
  res.json({
    success: true,
    config: { mode: 'own-riders', thirdPartyConfigured: false },
  });
});

// @desc    List internal riders
// @route   GET /api/delivery/riders
// @access  Admin
export const listRiders = asyncHandler(async (_req, res) => {
  const riders = await Rider.find().sort({ createdAt: -1 }).lean();
  res.json({ success: true, riders, count: riders.length });
});

// @desc    Create an internal rider (no user account / login is created)
// @route   POST /api/delivery/riders
// @access  Admin
export const createRider = asyncHandler(async (req, res) => {
  const { name, phone, status, notes } = req.body;
  const rider = await Rider.create({ name, phone, status, notes });

  await recordAudit({
    req,
    action: 'rider.created',
    entityType: 'Rider',
    entityId: rider._id,
    metadata: { name: rider.name, status: rider.status },
  });

  res.status(201).json({ success: true, message: 'Rider created', rider });
});

// @desc    Update an internal rider
// @route   PUT /api/delivery/riders/:id
// @access  Admin
export const updateRider = asyncHandler(async (req, res) => {
  const rider = await Rider.findById(req.params.id);
  if (!rider) throw httpError(404, 'Rider not found');

  const before = { name: rider.name, phone: rider.phone, status: rider.status, notes: rider.notes };
  for (const field of ['name', 'phone', 'status', 'notes']) {
    if (Object.prototype.hasOwnProperty.call(req.body, field)) rider[field] = req.body[field];
  }
  await rider.save();

  await recordAudit({
    req,
    action: 'rider.updated',
    entityType: 'Rider',
    entityId: rider._id,
    metadata: { before, after: { name: rider.name, status: rider.status } },
  });

  res.json({ success: true, message: 'Rider updated', rider });
});

// @desc    Remove an internal rider and unassign their open deliveries
// @route   DELETE /api/delivery/riders/:id
// @access  Admin
export const deleteRider = asyncHandler(async (req, res) => {
  const result = await withTransaction(async (session) => {
    const rider = await withSession(Rider.findById(req.params.id), session);
    if (!rider) throw httpError(404, 'Rider not found');

    const unassigned = await withSession(
      Delivery.updateMany({ rider: rider._id }, { $set: { rider: null } }),
      session
    );
    await withSession(Rider.deleteOne({ _id: rider._id }), session);
    return { rider, unassigned: unassigned.modifiedCount };
  });

  await recordAudit({
    req,
    action: 'rider.deleted',
    entityType: 'Rider',
    entityId: result.rider._id,
    metadata: { name: result.rider.name, unassignedDeliveries: result.unassigned },
  });

  res.json({ success: true, message: 'Rider deleted', unassignedDeliveries: result.unassigned });
});

// @desc    All delivery records
// @route   GET /api/delivery
// @access  Admin
export const listDeliveries = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;

  const deliveries = await Delivery.find(filter)
    .sort({ createdAt: -1 })
    .populate('rider', 'name phone status')
    .populate('order', 'orderNumber status')
    .lean();

  res.json({ success: true, deliveries, count: deliveries.length });
});

// @desc    Tracking view of one order's delivery
// @route   GET /api/delivery/order/:orderId
// @access  Admin, seller with items in the order, or the customer owner
export const getDeliveryForOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const order = await Order.findById(orderId).select('user items orderNumber').lean();
  if (!order) throw httpError(404, 'Order not found');

  if (!hasRole(req.user, ROLES.SUPER_ADMIN)) {
    const isOwner = order.user && String(order.user) === String(req.user._id);
    let allowed = isOwner;

    if (!allowed && hasRole(req.user, ROLES.SELLER)) {
      const owned = await Product.find({ seller: req.user._id }).select('_id').lean();
      const ids = new Set(owned.map((product) => String(product._id)));
      allowed = (order.items || []).some((item) => ids.has(String(item.product)));
    }
    if (!allowed) throw httpError(403, 'You are not allowed to view this delivery');
  }

  const delivery = await Delivery.findOne({ order: orderId })
    .populate('rider', 'name phone status')
    .lean();
  if (!delivery) throw httpError(404, 'No delivery record found for this order');

  res.json({ success: true, delivery });
});

// @desc    Create a delivery record
// @route   POST /api/delivery
// @access  Admin
export const createDelivery = asyncHandler(async (req, res) => {
  const { orderId, riderId, status, notes } = req.body;

  const result = await withTransaction(async (session) => {
    const order = await withSession(Order.findById(orderId), session);
    if (!order) throw httpError(404, 'Order not found');

    const existing = await withSession(Delivery.findOne({ order: orderId }), session);
    if (existing) throw httpError(409, 'A delivery record already exists for this order');

    await assertRiderAvailable(riderId, session);

    const delivery = await Delivery.create(
      [
        {
          order: order._id,
          rider: riderId || null,
          status,
          notes,
          history: [
            { status: 'pending', note: 'Delivery record created', date: new Date() },
            ...(status !== 'pending' ? [{ status, note: 'Initial status set by admin', date: new Date() }] : []),
          ],
          deliveredAt: status === 'delivered' ? new Date() : null,
        },
      ],
      session ? { session } : {}
    );

    const orderUpdated = status === 'delivered' ? await markOrderDelivered(order, session) : false;
    return { delivery: delivery[0], order, orderUpdated };
  });

  await recordAudit({
    req,
    action: 'delivery.created',
    entityType: 'Delivery',
    entityId: result.delivery._id,
    metadata: {
      order: result.delivery.order,
      rider: result.delivery.rider || null,
      status: result.delivery.status,
      orderStatusUpdated: result.orderUpdated,
    },
  });

  res.status(201).json({
    success: true,
    message: 'Delivery record created',
    delivery: result.delivery,
    orderStatusUpdated: result.orderUpdated,
  });
});

// @desc    Update a delivery, enforcing the delivery state machine
// @route   PATCH /api/delivery/:id
// @access  Admin
export const updateDelivery = asyncHandler(async (req, res) => {
  const { riderId, status, notes } = req.body;

  const result = await withTransaction(async (session) => {
    const delivery = await withSession(Delivery.findById(req.params.id), session);
    if (!delivery) throw httpError(404, 'Delivery not found');

    const from = delivery.status;
    const to = status || from;
    if (to !== from && !(DELIVERY_TRANSITIONS[from] || []).includes(to)) {
      throw httpError(409, `Cannot change a delivery from ${from} to ${to}`);
    }

    if (Object.prototype.hasOwnProperty.call(req.body, 'riderId')) {
      await assertRiderAvailable(riderId, session);
      delivery.rider = riderId || null;
    }
    if (notes !== undefined) delivery.notes = notes;
    if (status) delivery.status = status;
    if (status === 'delivered' && !delivery.deliveredAt) delivery.deliveredAt = new Date();

    delivery.history.push({
      status: to,
      note: notes || (to === from ? 'Delivery details updated' : `Status changed to ${to}`),
      date: new Date(),
    });

    let order = null;
    let orderUpdated = false;
    if (status === 'delivered') {
      order = await withSession(Order.findById(delivery.order), session);
      if (order) orderUpdated = await markOrderDelivered(order, session);
    }

    await saveWithSession(delivery, session);
    return { delivery, from, to, orderUpdated };
  });

  await recordAudit({
    req,
    action: 'delivery.updated',
    entityType: 'Delivery',
    entityId: result.delivery._id,
    metadata: {
      order: result.delivery.order,
      from: result.from,
      to: result.to,
      rider: result.delivery.rider || null,
      orderStatusUpdated: result.orderUpdated,
    },
  });

  res.json({
    success: true,
    message: 'Delivery updated',
    delivery: result.delivery,
    orderStatusUpdated: result.orderUpdated,
  });
});
