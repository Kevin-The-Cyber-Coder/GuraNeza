import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { hasRole, ROLES } from '../config/rbac.js';
import { withTransaction, supportsTransactions } from '../utils/transaction.js';
import { generateOrderNumber } from '../utils/reference.js';
import { recordAudit } from '../services/audit.js';
import { validatePromoCode, redeemPromoCode } from '../services/promotions.js';

const VALID_STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
const STATUS_TRANSITIONS = {
  Pending: ['Processing', 'Cancelled'],
  Processing: ['Shipped', 'Cancelled'],
  Shipped: ['Delivered', 'Cancelled'],
  Delivered: [],
  Cancelled: [],
};
const SHIPPING_FEE = 2000; // 2,000 RWF flat delivery fee inside Kigali
const MAX_ORDER_NUMBER_ATTEMPTS = 5;

const withSession = (query, session) => (session ? query.session(session) : query);
const saveWithSession = (doc, session) => doc.save(session ? { session } : {});

const isDuplicateOrderNumber = (error) =>
  error?.code === 11000 &&
  Boolean(error.keyPattern?.orderNumber || String(error.message || '').includes('orderNumber'));

/** Re-read product data from the database; client-provided prices are ignored. */
const buildPricedItems = async (items, session) => {
  const orderItems = [];
  let subtotal = 0;

  for (const item of items) {
    const product = await withSession(Product.findById(item.product), session);
    if (!product) throw httpError(404, 'One of your items no longer exists');
    if (product.status !== 'published') {
      throw httpError(400, 'One of your items is not available for purchase');
    }

    const lineTotal = product.price * item.quantity;
    subtotal += lineTotal;
    orderItems.push({
      product: product._id,
      name: product.name,
      image: product.images?.[0] || '',
      price: product.price,
      quantity: item.quantity,
    });
  }

  return { orderItems, subtotal };
};

/** Guarded reservation: two concurrent checkouts cannot oversell the same product. */
const reserveStock = async (orderItems, session) => {
  for (const item of orderItems) {
    const updated = await withSession(
      Product.findOneAndUpdate(
        { _id: item.product, status: 'published', stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity, sold: item.quantity } },
        { new: true }
      ),
      session
    );
    if (!updated) {
      throw httpError(400, `Sorry, "${item.name}" just went out of stock. Please review your cart.`);
    }
  }
};

const restockItems = async (items, session) => {
  for (const item of items) {
    await withSession(
      Product.updateOne(
        { _id: item.product },
        { $inc: { stock: item.quantity, sold: -item.quantity } }
      ),
      session
    );
  }
};

/** Atomically claims the one-time restock right for an order. */
const claimRestock = async (order, session) => {
  const updated = await withSession(
    Order.findOneAndUpdate(
      { _id: order._id, stockRestocked: { $ne: true } },
      { $set: { stockRestocked: true } },
      { new: true }
    ),
    session
  );
  return Boolean(updated);
};

const sellerOwnsAllItems = async (items, sellerId, session) => {
  const products = await withSession(Product.find({ seller: sellerId }).select('_id'), session);
  const ids = new Set(products.map((p) => String(p._id)));
  return items.every((item) => ids.has(String(item.product)));
};

// @desc    Place a new order (works for guests and logged-in users)
// @route   POST /api/orders
// @access  Public
export const createOrder = asyncHandler(async (req, res) => {
  const { items, customer, shipping, paymentMethod, promoCode } = req.body;
  let priced;
  let order;
  let appliedPromo = null;

  for (let attempt = 1; attempt <= MAX_ORDER_NUMBER_ATTEMPTS; attempt += 1) {
    try {
      order = await withTransaction(async (session) => {
        priced = await buildPricedItems(items, session);
        const { orderItems, subtotal } = priced;

        let discount = 0;
        let normalizedPromoCode = '';
        let promo = null;
        if (promoCode) {
          const validated = await validatePromoCode({
            code: promoCode,
            subtotal,
            items: orderItems,
            session,
          });
          promo = validated.promotion;
          discount = validated.discount;
          normalizedPromoCode = String(promo.code || promoCode).trim().toUpperCase();
        }

        // Reserve first, create second. A shortage aborts the transaction, so
        // there is no order to roll back afterwards.
        await reserveStock(orderItems, session);

        const created = await Order.create(
          [
            {
              orderNumber: generateOrderNumber(),
              user: req.user?._id || null,
              customer: {
                name: customer.name,
                email: customer.email,
                phone: customer.phone,
              },
              shipping: {
                address: shipping.address,
                city: shipping.city,
                district: shipping.district,
                country: shipping.country,
                notes: shipping.notes,
              },
              items: orderItems,
              promoCode: normalizedPromoCode,
              pricing: {
                subtotal,
                shippingFee: SHIPPING_FEE,
                discount,
                total: Math.max(0, subtotal + SHIPPING_FEE - discount),
              },
              paymentMethod,
            },
          ],
          session ? { session } : {}
        );

        const createdOrder = created[0];
        if (promo) {
          try {
            await redeemPromoCode({
              promotion: promo,
              user: req.user?._id || null,
              order: createdOrder._id,
              discount,
              session,
            });
            appliedPromo = { code: normalizedPromoCode, discount };
          } catch (error) {
            // In non-transaction mode, undo order side effects before rethrowing.
            if (!(await supportsTransactions())) {
              await Order.deleteOne({ _id: createdOrder._id });
              await restockItems(orderItems, null);
            }
            throw error;
          }
        }

        return createdOrder;
      });
      break;
    } catch (error) {
      if (isDuplicateOrderNumber(error)) {
        // Without transactions the reservation is already committed, so undo
        // it before trying another order number.
        if (!(await supportsTransactions()) && priced) {
          await restockItems(priced.orderItems, null);
        }
        if (attempt === MAX_ORDER_NUMBER_ATTEMPTS) {
          throw httpError(409, 'Unable to generate a unique order number. Please try again.');
        }
      } else {
        throw error;
      }
    }
  }

  await recordAudit({
    req,
    action: 'order.created',
    entityType: 'Order',
    entityId: order._id,
    metadata: {
      orderNumber: order.orderNumber,
      itemCount: order.items.length,
      total: order.pricing.total,
      userId: order.user || null,
    },
  });

  res.status(201).json({
    success: true,
    message: 'Order placed successfully. Thank you for shopping with GuraNeza!',
    order,
  });
});

// @desc    Get orders for the logged-in user
// @route   GET /api/orders/my-orders
// @access  Private
export const getMyOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, orders });
});

/** Tracking responses never expose customer details or the full delivery address. */
const toTrackingOrder = (order) => ({
  _id: order._id,
  orderNumber: order.orderNumber,
  status: order.status,
  paymentStatus: order.paymentStatus,
  timeline: order.timeline || [],
  items: (order.items || []).map((item) => ({
    name: item.name,
    quantity: item.quantity,
    image: item.image,
  })),
  createdAt: order.createdAt,
  shipping: {
    city: order.shipping?.city,
    district: order.shipping?.district,
    country: order.shipping?.country,
  },
  pricing: { total: order.pricing?.total },
});

// @desc    Track an order by order number + email (guest friendly)
// @route   POST /api/orders/track
// @access  Public
export const trackOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({
    orderNumber: String(req.body.orderNumber || '').trim().toUpperCase(),
    'customer.email': String(req.body.email || '').toLowerCase().trim(),
  }).lean();

  if (!order) {
    return res.status(404).json({ success: false, message: 'No order found with that number and email' });
  }
  res.json({ success: true, order: toTrackingOrder(order) });
});

// @desc    Get all orders (admin) with optional status filter
// @route   GET /api/orders
// @access  Admin
export const getAllOrders = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status && req.query.status !== 'All') filter.status = req.query.status;
  if (req.query.search) {
    const safe = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { orderNumber: { $regex: safe, $options: 'i' } },
      { 'customer.name': { $regex: safe, $options: 'i' } },
      { 'customer.email': { $regex: safe, $options: 'i' } },
    ];
  }
  const orders = await Order.find(filter).sort({ createdAt: -1 }).lean();
  res.json({ success: true, orders, count: orders.length });
});

// @desc    Get a single order by id
// @route   GET /api/orders/:id
// @access  Admin, owner, or seller with items in the order
export const getOrderById = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate('user', 'name email phone').lean();
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

  const isOwner = order.user && String(order.user._id || order.user) === String(req.user?._id);
  if (hasRole(req.user, ROLES.SUPER_ADMIN) || isOwner) {
    return res.json({ success: true, order });
  }

  if (hasRole(req.user, ROLES.SELLER)) {
    const sellerProducts = await Product.find({ seller: req.user._id }).select('_id').lean();
    const ids = new Set(sellerProducts.map((p) => String(p._id)));
    const items = order.items.filter((it) => ids.has(String(it.product)));
    if (items.length > 0) {
      const sellerSubtotal = items.reduce((sum, it) => sum + it.price * it.quantity, 0);
      return res.json({
        success: true,
        order: {
          _id: order._id,
          orderNumber: order.orderNumber,
          status: order.status,
          paymentStatus: order.paymentStatus,
          paymentMethod: order.paymentMethod,
          createdAt: order.createdAt,
          customer: { name: order.customer?.name, phone: order.customer?.phone, email: order.customer?.email },
          shipping: order.shipping,
          items,
          sellerSubtotal,
          timeline: order.timeline,
        },
      });
    }
  }

  return res.status(403).json({ success: false, message: 'Not authorized to view this order' });
});

// @desc    Update the status of an order
// @route   PUT /api/orders/:id/status
// @access  Admin, or seller for orders fully owned by them
export const updateOrderStatus = asyncHandler(async (req, res) => {
  const { status, note } = req.body;
  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid order status' });
  }

  const isAdmin = hasRole(req.user, ROLES.SUPER_ADMIN);
  const isSeller = !isAdmin && hasRole(req.user, ROLES.SELLER);
  if (!isAdmin && !isSeller) {
    return res.status(403).json({ success: false, message: 'Not authorized to update this order' });
  }

  const result = await withTransaction(async (session) => {
    const order = await withSession(Order.findById(req.params.id), session);
    if (!order) throw httpError(404, 'Order not found');

    if (isSeller && !(await sellerOwnsAllItems(order.items, req.user._id, session))) {
      throw httpError(403, 'You can only update orders that contain only your products');
    }

    const previousStatus = order.status;
    if (!(STATUS_TRANSITIONS[previousStatus] || []).includes(status)) {
      throw httpError(409, `Cannot change an order from ${previousStatus} to ${status}`);
    }

    let restocked = false;
    if (status === 'Cancelled' && previousStatus !== 'Cancelled' && !order.stockRestocked) {
      if (await claimRestock(order, session)) {
        await restockItems(order.items, session);
        restocked = true;
      }
      order.stockRestocked = true;
    }

    order.status = status;
    order.timeline.push({ status, note: note || `Status updated to ${status}` });
    await saveWithSession(order, session);
    return { order, previousStatus, restocked };
  });

  await recordAudit({
    req,
    action: 'order.status_changed',
    entityType: 'Order',
    entityId: result.order._id,
    metadata: {
      orderNumber: result.order.orderNumber,
      from: result.previousStatus,
      to: status,
      restocked: result.restocked,
    },
  });

  res.json({ success: true, message: 'Order status updated', order: result.order });
});

// @desc    Delete an order (admin)
// @route   DELETE /api/orders/:id
// @access  Admin
export const deleteOrder = asyncHandler(async (req, res) => {
  const order = await withTransaction(async (session) => {
    const found = await withSession(Order.findById(req.params.id), session);
    if (!found) throw httpError(404, 'Order not found');

    // A cancelled order has already been restocked (or predates the flag), so
    // deleting it must never return stock a second time.
    let restocked = false;
    if (found.status !== 'Cancelled' && !found.stockRestocked) {
      if (await claimRestock(found, session)) {
        await restockItems(found.items, session);
        restocked = true;
      }
    }

    await withSession(Order.deleteOne({ _id: found._id }), session);
    return { order: found, restocked };
  });

  await recordAudit({
    req,
    action: 'order.deleted',
    entityType: 'Order',
    entityId: order.order._id,
    metadata: {
      orderNumber: order.order.orderNumber,
      status: order.order.status,
      restocked: order.restocked,
    },
  });

  res.json({ success: true, message: 'Order deleted' });
});

// @desc    Get orders containing products owned by the logged-in seller
// @route   GET /api/orders/seller/mine
// @access  Seller
export const getSellerOrders = asyncHandler(async (req, res) => {
  const sellerProducts = await Product.find({ seller: req.user._id }).select('_id').lean();
  const productIds = sellerProducts.map((p) => p._id);
  if (productIds.length === 0) return res.json({ success: true, orders: [] });

  const orders = await Order.find({ 'items.product': { $in: productIds } })
    .sort({ createdAt: -1 })
    .lean();

  // Limit to seller's own items and hide other sellers' line items; keep customer info necessary for fulfillment.
  const sanitized = orders.map((o) => {
    const items = o.items.filter((it) => productIds.some((id) => String(id) === String(it.product)));
    const subtotal = items.reduce((sum, it) => sum + it.price * it.quantity, 0);
    return {
      _id: o._id,
      orderNumber: o.orderNumber,
      status: o.status,
      paymentStatus: o.paymentStatus,
      paymentMethod: o.paymentMethod,
      createdAt: o.createdAt,
      customer: { name: o.customer?.name, phone: o.customer?.phone, email: o.customer?.email },
      shipping: o.shipping,
      items,
      sellerSubtotal: subtotal,
      timeline: o.timeline,
    };
  });

  res.json({ success: true, orders: sanitized });
});
