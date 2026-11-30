import User from '../models/User.js';
import { generateToken } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import { validatePasswordStrength } from '../utils/password.js';
import { hasRole, ROLES } from '../config/rbac.js';
import { recordAudit } from '../services/audit.js';

const sanitize = (user) => ({
  _id: user._id,
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone || '',
  address: user.address || '',
  role: user.role,
  avatar: user.avatar || '',
  isActive: user.isActive,
  mustChangePassword: !!user.mustChangePassword,
  createdAt: user.createdAt,
});

const validateRegistration = ({ name, email, password }) => {
  const errors = [];
  if (!name || name.trim().length < 2) errors.push('Please provide a valid name');
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) errors.push('Please provide a valid email');
  errors.push(...validatePasswordStrength(password));
  return errors;
};

// @desc    Register a new customer
// @route   POST /api/auth/register
// @access  Public
export const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone, address } = req.body;
  const errors = validateRegistration(req.body);
  if (errors.length) return res.status(400).json({ success: false, message: errors.join('. ') });

  const exists = await User.findOne({ email: email.toLowerCase().trim() });
  if (exists) return res.status(409).json({ success: false, message: 'An account with this email already exists' });

  const user = await User.create({
    name: name.trim(),
    email: email.toLowerCase().trim(),
    password,
    phone: phone || '',
    address: address || '',
    role: 'customer', // sellers are created only through the approval workflow
  });

  await User.findByIdAndUpdate(user._id, { lastLogin: new Date() });

  res.status(201).json({
    success: true,
    message: `Welcome to GuraNeza, ${user.name}!`,
    token: generateToken(user._id, user.tokenVersion),
    user: sanitize(user),
  });
});

// @desc    Log in a user or admin
// @route   POST /api/auth/login
// @access  Public
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Please provide both email and password' });
  }
  const normalizedEmail = email.toLowerCase().trim();

  // password is select:false on the model, so explicitly request it here.
  const user = await User.findOne({ email: normalizedEmail }).select('+password');
  if (!user || !(await user.matchPassword(password))) {
    await recordAudit({
      req,
      action: 'auth.login',
      entityType: 'User',
      metadata: { email: normalizedEmail },
      outcome: 'failure',
    });
    return res.status(401).json({ success: false, message: 'Invalid email or password' });
  }

  // Activation is only possible through the single-use seller invitation link.
  if (!user.isActive || ['pending', 'suspended', 'disabled'].includes(user.accountStatus)) {
    const seller = hasRole(user, ROLES.SELLER);
    await recordAudit({
      req,
      actor: user._id,
      action: 'auth.login',
      entityType: 'User',
      entityId: user._id,
      metadata: { email: user.email, reason: seller ? 'inactive_seller' : 'account_disabled' },
      outcome: 'denied',
    });
    return res.status(403).json({
      success: false,
      message: seller
        ? 'Your seller account is not active yet. Please use the activation link provided by GuraNeza.'
        : 'This account has been disabled',
    });
  }

  await User.findByIdAndUpdate(user._id, { lastLogin: new Date() });

  await recordAudit({
    req,
    actor: user._id,
    action: 'auth.login',
    entityType: 'User',
    entityId: user._id,
    metadata: { email: user.email },
  });

  res.json({
    success: true,
    message: user.mustChangePassword ? 'Please set a new password to continue.' : `Welcome back, ${user.name}!`,
    token: generateToken(user._id, user.tokenVersion),
    user: sanitize(user),
  });
});

// @desc    Get the authenticated user's profile
// @route   GET /api/auth/me
// @access  Private
export const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, user: sanitize(req.user) });
});

// @desc    Revoke all tokens issued to the authenticated user
// @route   POST /api/auth/logout
// @access  Private (also allowed while a password change is required)
export const logout = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });

  await recordAudit({
    req,
    actor: req.user._id,
    action: 'auth.logout',
    entityType: 'User',
    entityId: req.user._id,
    metadata: { email: req.user.email },
  });

  res.json({ success: true, message: 'Logged out successfully' });
});

// @desc    Update the authenticated user's profile (optionally change password)
// @route   PUT /api/auth/profile
// @access  Private
export const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, address, password, currentPassword } = req.body;
  const user = await User.findById(req.user._id).select('+password');

  if (name) user.name = name.trim();
  if (phone !== undefined) user.phone = phone;
  if (address !== undefined) user.address = address;

  if (password) {
    if (!currentPassword || !(await user.matchPassword(currentPassword))) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    }
    const passwordErrors = validatePasswordStrength(password);
    if (passwordErrors.length) {
      return res.status(400).json({ success: false, message: passwordErrors.join('. ') });
    }
    user.password = password;
    user.mustChangePassword = false;
  }

  const passwordChanged = Boolean(password);
  await user.save();

  res.json({
    success: true,
    message: 'Profile updated successfully',
    // A password change revokes the old token; issue a fresh one so the user
    // can continue without being silently signed out.
    token: passwordChanged ? generateToken(user._id, user.tokenVersion) : undefined,
    user: sanitize(user),
  });
});
