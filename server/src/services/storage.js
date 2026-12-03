import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import env from '../config/env.js';
import { httpError } from '../utils/text.js';

const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');

const ensureDir = async (dir) => {
  await fs.mkdir(dir, { recursive: true });
};

const extFromMime = (mimetype = '') => {
  const map = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
  };
  return map[mimetype] || '';
};

export const isCloudinaryConfigured = () =>
  Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);

export const saveImage = async (file, folder = 'misc') => {
  if (!file) return null;

  if (isCloudinaryConfigured()) {
    // Cloudinary integration can be added here when credentials are available.
    // Keeping the same return shape avoids changing callers.
    throw new Error('Cloudinary is configured but the Cloudinary uploader is not implemented yet.');
  }

  const safeFolder = String(folder).replace(/[^a-zA-Z0-9/_-]/g, '').replace(/\.\./g, '') || 'misc';
  const dir = path.join(UPLOAD_ROOT, safeFolder);
  await ensureDir(dir);

  const ext = extFromMime(file.mimetype) || path.extname(file.originalname || '').toLowerCase() || '.bin';
  const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
  const absolutePath = path.join(dir, filename);
  await fs.writeFile(absolutePath, file.buffer);

  const relativePath = `/uploads/${safeFolder}/${filename}`.replace(/\\/g, '/');
  return {
    url: relativePath,
    publicId: relativePath,
    provider: 'local',
    filename,
  };
};

const LOCAL_UPLOAD_PREFIX = '/uploads/';

/**
 * Resolves a stored image reference to a file inside UPLOAD_ROOT.
 * Returns null for external image URLs, which have no local file to remove.
 */
const resolveLocalImagePath = (publicId, allowedPrefix) => {
  const raw = String(publicId);
  if (/^(https?:)?\/\//i.test(raw) || /^data:/i.test(raw)) return null;

  let value = raw;
  try {
    value = decodeURIComponent(value);
  } catch {
    // Keep the raw value; malformed escapes are rejected below.
  }
  value = value.replace(/\\/g, '/');

  if (!value.startsWith(LOCAL_UPLOAD_PREFIX)) {
    throw httpError(400, 'Invalid image reference');
  }

  const relative = value.slice(LOCAL_UPLOAD_PREFIX.length);
  const segments = relative.split('/');
  if (
    !relative ||
    relative.startsWith('/') ||
    relative.includes('\0') ||
    segments.some((segment) => !segment || segment === '.' || segment === '..' || segment.includes('\\'))
  ) {
    throw httpError(400, 'Invalid image reference');
  }

  const absolute = path.resolve(UPLOAD_ROOT, relative);
  const withinRoot = path.relative(UPLOAD_ROOT, absolute);
  if (!withinRoot || withinRoot.startsWith('..') || path.isAbsolute(withinRoot)) {
    throw httpError(400, 'Invalid image reference');
  }

  if (allowedPrefix) {
    let prefix = String(allowedPrefix).replace(/\\/g, '/');
    if (!prefix.startsWith('/')) prefix = `/${prefix}`;
    const scopedPrefix = prefix.endsWith('/') ? prefix : `${prefix}/`;
    if (!scopedPrefix.startsWith(LOCAL_UPLOAD_PREFIX)) {
      throw httpError(400, 'Invalid image scope');
    }
    if (!value.startsWith(scopedPrefix)) {
      throw httpError(400, 'Image does not belong to this product');
    }
    const allowedDir = path.resolve(UPLOAD_ROOT, scopedPrefix.slice(LOCAL_UPLOAD_PREFIX.length));
    const withinScope = path.relative(allowedDir, absolute);
    if (!withinScope || withinScope.startsWith('..') || path.isAbsolute(withinScope)) {
      throw httpError(400, 'Image does not belong to this product');
    }
  }

  return absolute;
};

export const removeImage = async (publicId, options = {}) => {
  if (!publicId || isCloudinaryConfigured()) return false;

  // Callers may pass an explicit prefix or just the owning product id.
  let allowedPrefix = options.allowedPrefix;
  if (!allowedPrefix && options.productId) {
    const productId = String(options.productId).replace(/[^a-zA-Z0-9]/g, '');
    if (!productId) throw httpError(400, 'Invalid image scope');
    allowedPrefix = `/uploads/products/${productId}/`;
  }

  const absolute = resolveLocalImagePath(publicId, allowedPrefix);
  if (!absolute) return false;

  try {
    await fs.unlink(absolute);
    return true;
  } catch {
    // ignore missing files
    return false;
  }
};

export const uploadRoot = UPLOAD_ROOT;
