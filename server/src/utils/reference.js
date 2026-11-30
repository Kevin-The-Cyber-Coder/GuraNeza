import crypto from 'node:crypto';

/**
 * Generates a human-readable reference such as SA-20261122-9F3A1C.
 * Six random hex characters give ~16.7 million combinations per day.
 */
export const generateReference = (prefix = 'SA') => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const random = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${date}-${random}`;
};

/**
 * Human-friendly order number: GN-YYYYMMDD-NNNNNN (one million combinations
 * per day, generated with crypto.randomInt instead of Math.random).
 */
export const generateOrderNumber = (date = new Date()) => {
  const stamp = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('');
  const random = crypto.randomInt(100000, 1000000);
  return `GN-${stamp}-${random}`;
};

export default generateReference;
