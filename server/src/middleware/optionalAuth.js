import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import env from '../config/env.js';
import { normalizeRole } from '../config/rbac.js';

const getToken = (req) => {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
};

const isInactive = (user) =>
  user?.accountStatus === 'suspended' ||
  user?.accountStatus === 'disabled' ||
  user?.isActive === false;

/**
 * Attaches the current user to public routes when a valid Bearer token is
 * supplied. Invalid, expired or revoked tokens never block the request: the
 * route simply continues as an anonymous guest.
 */
export const optionalAuth = async (req, _res, next) => {
  try {
    const token = getToken(req);
    if (!token) return next();

    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (!decoded || typeof decoded !== 'object' || !decoded.id) return next();

    // Legacy tokens without a version are not trusted now that User has
    // tokenVersion; tokens with a stale version are revoked.
    if (!Number.isInteger(decoded.v)) return next();

    const user = await User.findById(decoded.id).select('-password');
    if (!user || isInactive(user)) return next();
    if (decoded.v !== (user.tokenVersion || 0)) return next();

    req.user = user;
    req.userRole = normalizeRole(user.role);
    return next();
  } catch {
    // Expired/malformed tokens are treated exactly like no token at all.
    return next();
  }
};

export default optionalAuth;
