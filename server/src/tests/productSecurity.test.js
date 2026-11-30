import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';
import Shop from '../models/Shop.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import AuditLog from '../models/AuditLog.js';
import { generateToken } from '../middleware/auth.js';
import { removeImage, uploadRoot } from '../services/storage.js';

const makeSeller = async (name, email) => {
  const user = await User.create({
    name,
    email,
    password: 'Passw0rd',
    role: 'seller',
    isActive: true,
    accountStatus: 'active',
  });
  const shop = await Shop.create({
    owner: user._id,
    name: `${name} Shop`,
    slug: `${name.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
    status: 'active',
  });
  return { user, shop, token: generateToken(user._id) };
};

const makeProduct = (seller, overrides = {}) =>
  Product.create({
    name: 'Test Product',
    description: 'A great product for sale',
    price: 1000,
    stock: 5,
    category: 'Fashion',
    seller: seller.user._id,
    shop: seller.shop._id,
    status: 'published',
    ...overrides,
  });

const productImageDir = (productId) => path.join(uploadRoot, 'products', String(productId));

describe('product security regression', () => {
  it('public listing ignores ?status=draft and never leaks drafts', async () => {
    const seller = await makeSeller('Public Seller', 'public-security@example.com');
    await makeProduct(seller, { name: 'Visible Product', status: 'published' });
    await makeProduct(seller, { name: 'Hidden Draft', status: 'draft' });

    const res = await request(app).get('/api/products?status=draft');
    expect(res.status).toBe(200);
    const names = res.body.products.map((product) => product.name);
    expect(names).toContain('Visible Product');
    expect(names).not.toContain('Hidden Draft');
    expect(res.body.total).toBe(1);
  });

  it('seller cannot mass-assign status, featured, sold, rating or ownership fields', async () => {
    const seller = await makeSeller('Mass Assign', 'mass-assign@example.com');
    const create = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${seller.token}`)
      .send({
        name: 'Clean Product',
        description: 'A great product for sale',
        price: 1000,
        stock: 5,
        category: 'Fashion',
        status: 'archived',
        featured: true,
        sold: 999,
        rating: 5,
        numReviews: 99,
        _id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
        slug: 'hacked-slug',
        seller: 'bbbbbbbbbbbbbbbbbbbbbbbb',
        shop: 'cccccccccccccccccccccccc',
        createdAt: '2000-01-01T00:00:00.000Z',
      });

    expect(create.status).toBe(201);
    const created = await Product.findById(create.body.product._id);
    expect(created.status).toBe('published');
    expect(created.featured).toBe(false);
    expect(created.sold).toBe(0);
    expect(created.rating).toBe(4.5);
    expect(created.numReviews).toBe(0);
    expect(created.slug).not.toBe('hacked-slug');
    expect(String(created.seller)).toBe(String(seller.user._id));
    expect(String(created.shop)).toBe(String(seller.shop._id));

    const update = await request(app)
      .put(`/api/products/${created._id}`)
      .set('Authorization', `Bearer ${seller.token}`)
      .send({
        name: 'Renamed Product',
        status: 'archived',
        featured: true,
        sold: 42,
        rating: 1,
        numReviews: 10,
        seller: 'cccccccccccccccccccccccc',
        shop: 'dddddddddddddddddddddddd',
        slug: 'updated-slug',
      });

    expect(update.status).toBe(200);
    const updated = await Product.findById(created._id);
    expect(updated.name).toBe('Renamed Product');
    expect(updated.status).toBe('published');
    expect(updated.featured).toBe(false);
    expect(updated.sold).toBe(0);
    expect(updated.rating).toBe(4.5);
    expect(updated.numReviews).toBe(0);
    expect(String(updated.seller)).toBe(String(seller.user._id));
    expect(String(updated.shop)).toBe(String(seller.shop._id));
    expect(updated.slug).not.toBe('updated-slug');
  });

  it('seller cannot remove an image URL not owned by their product', async () => {
    const owner = await makeSeller('Image Owner', 'image-owner@example.com');
    const attacker = await makeSeller('Image Attacker', 'image-attacker@example.com');
    const ownerProduct = await makeProduct(owner, { name: 'Owner Product' });
    const attackerProduct = await makeProduct(attacker, { name: 'Attacker Product' });

    const imageUrl = `/uploads/products/${ownerProduct._id}/sentinel.jpg`;
    const dir = productImageDir(ownerProduct._id);
    const file = path.join(dir, 'sentinel.jpg');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(file, Buffer.from('sentinel'));

    try {
      const notReferenced = await request(app)
        .post(`/api/products/${attackerProduct._id}/images/remove`)
        .set('Authorization', `Bearer ${attacker.token}`)
        .send({ imageUrl });
      expect(notReferenced.status).toBe(200);
      expect(notReferenced.body.images).not.toContain(imageUrl);
      await expect(fs.stat(file)).resolves.toBeTruthy();

      // Even if the URL is referenced, the file lives in another product's folder.
      attackerProduct.images = [imageUrl];
      await attackerProduct.save();
      const wrongFolder = await request(app)
        .post(`/api/products/${attackerProduct._id}/images/remove`)
        .set('Authorization', `Bearer ${attacker.token}`)
        .send({ imageUrl });
      expect(wrongFolder.status).toBe(400);
      await expect(fs.stat(file)).resolves.toBeTruthy();
      const persisted = await Product.findById(attackerProduct._id);
      expect(persisted.images).toContain(imageUrl);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('records an audit entry when a seller removes one of their own images', async () => {
    const seller = await makeSeller('Audit Seller', 'audit-image@example.com');
    const product = await makeProduct(seller, { name: 'Audit Product' });
    const imageUrl = `/uploads/products/${product._id}/own.jpg`;
    const dir = productImageDir(product._id);
    const file = path.join(dir, 'own.jpg');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(file, Buffer.from('own image'));

    try {
      product.images = [imageUrl];
      await product.save();

      const res = await request(app)
        .post(`/api/products/${product._id}/images/remove`)
        .set('Authorization', `Bearer ${seller.token}`)
        .send({ imageUrl });
      expect(res.status).toBe(200);
      expect(res.body.images).not.toContain(imageUrl);
      await expect(fs.stat(file)).rejects.toThrow();

      const audit = await AuditLog.findOne({
        action: 'product.image_removed',
        entityId: product._id,
      });
      expect(audit).toBeTruthy();
      expect(String(audit.actor)).toBe(String(seller.user._id));
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('storage rejects traversal, absolute and sibling-prefix image paths', async () => {
    const seller = await makeSeller('Storage Seller', 'storage-paths@example.com');
    const product = await makeProduct(seller, { name: 'Storage Product' });
    const scopedPrefix = `/uploads/products/${product._id}/`;

    await expect(
      removeImage(`/uploads/products/${product._id}/../../secret.jpg`, {
        allowedPrefix: scopedPrefix,
      })
    ).rejects.toThrow();
    await expect(removeImage('/uploads/../secret.jpg')).rejects.toThrow();
    await expect(removeImage('/uploads-evil/secret.jpg')).rejects.toThrow();
    await expect(
      removeImage(path.resolve(uploadRoot, '..', 'uploads-evil', 'secret.jpg'))
    ).rejects.toThrow();
    await expect(
      removeImage('/uploads/products/other-product/secret.jpg', { allowedPrefix: scopedPrefix })
    ).rejects.toThrow();
  });

  it('public meta and top-selling only include published products', async () => {
    const seller = await makeSeller('Stats Seller', 'stats-security@example.com');
    const published = await makeProduct(seller, {
      name: 'Stats Published',
      category: 'Fashion',
      status: 'published',
    });
    const draft = await makeProduct(seller, {
      name: 'Stats Draft',
      category: 'Books',
      status: 'draft',
    });

    await Order.create({
      customer: { name: 'Customer', email: 'customer@example.com', phone: '0780000000' },
      shipping: { address: 'Kigali' },
      items: [
        { product: published._id, name: published.name, price: 1000, quantity: 2 },
        { product: draft._id, name: draft.name, price: 1000, quantity: 10 },
      ],
      pricing: { subtotal: 12000, total: 12000 },
      status: 'Delivered',
    });

    const meta = await request(app).get('/api/products/meta');
    expect(meta.status).toBe(200);
    expect(meta.body.categories.some((category) => category.name === 'Fashion')).toBe(true);
    expect(meta.body.categories.some((category) => category.name === 'Books')).toBe(false);
    expect(meta.body.stats.products).toBe(1);

    const top = await request(app).get('/api/products/top-selling');
    expect(top.status).toBe(200);
    expect(top.body.products.some((item) => String(item._id) === String(published._id))).toBe(true);
    expect(top.body.products.some((item) => String(item._id) === String(draft._id))).toBe(false);
  });

  it('rejects uploads whose bytes do not match the declared image type', async () => {
    const seller = await makeSeller('Upload Seller', 'upload-signature@example.com');
    const product = await makeProduct(seller, { name: 'Upload Product' });

    const res = await request(app)
      .post(`/api/products/${product._id}/images`)
      .set('Authorization', `Bearer ${seller.token}`)
      .attach('images', Buffer.from('definitely not a png'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });

    expect(res.status).toBe(400);
  });
});
