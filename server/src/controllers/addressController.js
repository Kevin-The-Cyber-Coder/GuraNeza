import Address from '../models/Address.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { recordAudit } from '../services/audit.js';
import { withTransaction } from '../utils/transaction.js';

const MAX_ADDRESSES = 10;

const withSession = (query, session) => (session ? query.session(session) : query);

const unsetOtherDefaults = async (userId, exceptId, session) => {
  const filter = { user: userId, isDefault: true };
  if (exceptId) filter._id = { $ne: exceptId };
  await Address.updateMany(filter, { $set: { isDefault: false } }, session ? { session } : {});
};

// @desc    List the customer's saved addresses
// @route   GET /api/addresses
// @access  Customer
export const getAddresses = asyncHandler(async (req, res) => {
  const addresses = await Address.find({ user: req.user._id })
    .sort({ isDefault: -1, createdAt: -1 })
    .lean();
  res.json({ success: true, addresses });
});

// @desc    Save a new address
// @route   POST /api/addresses
// @access  Customer
export const createAddress = asyncHandler(async (req, res) => {
  const address = await withTransaction(async (session) => {
    const count = await withSession(Address.countDocuments({ user: req.user._id }), session);
    if (count >= MAX_ADDRESSES) {
      throw httpError(400, `You can save at most ${MAX_ADDRESSES} addresses`);
    }

    if (req.body.isDefault) {
      await unsetOtherDefaults(req.user._id, null, session);
    }

    const created = await Address.create(
      [{ ...req.body, user: req.user._id }],
      session ? { session } : {}
    );
    return created[0];
  });

  await recordAudit({
    req,
    action: 'address.created',
    entityType: 'Address',
    entityId: address._id,
    metadata: { isDefault: address.isDefault },
  });

  res.status(201).json({
    success: true,
    message: 'Address saved successfully',
    address,
  });
});

// @desc    Update one of the customer's addresses
// @route   PUT /api/addresses/:id
// @access  Customer (owner)
export const updateAddress = asyncHandler(async (req, res) => {
  const address = await withTransaction(async (session) => {
    const existing = await withSession(
      Address.findOne({ _id: req.params.id, user: req.user._id }),
      session
    );
    if (!existing) throw httpError(404, 'Address not found');

    Object.assign(existing, req.body);
    if (req.body.isDefault === true) {
      await unsetOtherDefaults(req.user._id, existing._id, session);
    }

    await existing.save({ session });
    return existing;
  });

  await recordAudit({
    req,
    action: 'address.updated',
    entityType: 'Address',
    entityId: address._id,
    metadata: { isDefault: address.isDefault },
  });

  res.json({ success: true, message: 'Address updated successfully', address });
});

// @desc    Delete one of the customer's addresses
// @route   DELETE /api/addresses/:id
// @access  Customer (owner)
export const deleteAddress = asyncHandler(async (req, res) => {
  const address = await withTransaction(async (session) => {
    const existing = await withSession(
      Address.findOne({ _id: req.params.id, user: req.user._id }),
      session
    );
    if (!existing) throw httpError(404, 'Address not found');
    await existing.deleteOne({ session });
    return existing;
  });

  await recordAudit({
    req,
    action: 'address.deleted',
    entityType: 'Address',
    entityId: address._id,
    metadata: { isDefault: address.isDefault },
  });

  res.json({ success: true, message: 'Address deleted successfully' });
});
