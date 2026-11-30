import multer from 'multer';
import env from '../config/env.js';
import { httpError } from '../utils/text.js';

const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const maxBytes = Math.max(1, Number(env.UPLOAD_MAX_MB || 5)) * 1024 * 1024;
const invalidImageError = () => httpError(400, 'Only JPG, PNG, WEBP, and GIF images are allowed');

const signatures = {
  'image/jpeg': (buffer) =>
    buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
  'image/png': (buffer) =>
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (buffer) =>
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP',
  'image/gif': (buffer) =>
    buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6)),
};

const hasValidSignature = (file) => {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) return false;
  const matches = signatures[file.mimetype];
  return typeof matches === 'function' && matches(file.buffer);
};

const uploadedFiles = (req) => {
  if (Array.isArray(req.files)) return req.files;
  if (req.files && typeof req.files === 'object') return Object.values(req.files).flat();
  return req.file ? [req.file] : [];
};

// Multer calls fileFilter before memory storage fills file.buffer, so verify
// the actual bytes once the upload middleware has finished.
const verifySignatures = (req, _res, next) => {
  for (const file of uploadedFiles(req)) {
    if (!allowed.has(file.mimetype) || !hasValidSignature(file)) {
      return next(invalidImageError());
    }
  }
  return next();
};

const withSignatureVerification = (middleware) => (req, res, next) =>
  middleware(req, res, (error) => {
    if (error) return next(error);
    try {
      return verifySignatures(req, res, next);
    } catch (verificationError) {
      return next(verificationError);
    }
  });

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxBytes },
  fileFilter: (_req, file, cb) => {
    if (!allowed.has(file.mimetype)) {
      return cb(invalidImageError());
    }
    return cb(null, true);
  },
});

export const uploadSingleImage = (field = 'image') => withSignatureVerification(upload.single(field));
export const uploadMultipleImages = (field = 'images', max = 6) =>
  withSignatureVerification(upload.array(field, max));
