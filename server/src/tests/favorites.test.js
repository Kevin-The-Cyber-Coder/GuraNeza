import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';
import Shop from '../models/Shop.js';
import Product from '../models/Product.js';
import Favorite from '../models/Favorite.js';
import AuditLog from '../models/AuditLog.js';
import { generateToken } from '../middleware/auth.js';

const makeUser = async (role, email, name) => {
  const user = await User.create({
    name,
    email,
    password: 'Passw0rd!',
    role,
    isActive: true,
    accountStatus: 'active',
  });
  return { user, token: generateToken(user._id, user.tokenVersion) };
};

const auth = (session) => `Bearer ${session.token}`;

const makeProduct = async (name, status = 'published') =>
  Product.create({
    name,
    description: 'A product used by the favorites tests',
    price: 1000,
    stock: 5,
    category: 'Fashion',
    status,
  });

const makeShop = async (email, name, status = 'active') => {
  const owner = await makeUser('seller', email, name);
  return Shop.create({
    owner: owner.user._id,
    name: `${name} Shop`,
    slug: `${name.toLowerCase().replace(/\s+/g, '-')}-${owner.user._id}`,
    status,
  });
};

describe('customer favorites', () => {
  it('adds and removes products idempotently', async () => {
    const customer = await makeUser('customer', 'favorites.customer@example.com', 'Favorite Buyer');
    const product = await makeProduct('Favorite Product');

    const first = await request(app)
      .post(`/api/favorites/products/${product._id}`)
      .set('Authorization', auth(customer));
    expect(first.status).toBe(200);
    expect(first.body.isFavorite).toBe(true);

    const duplicate = await request(app)
      .post(`/api/favorites/products/${product._id}`)
      .set('Authorization', auth(customer));
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.isFavorite).toBe(true);

    const list = await request(app)
      .get('/api/favorites/products')
      .set('Authorization', auth(customer));
    expect(list.status).toBe(200);
    expect(list.body.favorites).toHaveLength(1);
    expect(String(list.body.favorites[0].product._id)).toBe(String(product._id));
    expect(await Favorite.countDocuments({ user: customer.user._id })).toBe(1);
    expect(await AuditLog.countDocuments({ action: 'favorite.product.added' })).toBe(1);

    const removed = await request(app)
      .delete(`/api/favorites/products/${product._id}`)
      .set('Authorization', auth(customer));
    expect(removed.status).toBe(200);
    expect(removed.body.isFavorite).toBe(false);

    const removedAgain = await request(app)
      .delete(`/api/favorites/products/${product._id}`)
      .set('Authorization', auth(customer));
    expect(removedAgain.status).toBe(200);
    expect(removedAgain.body.isFavorite).toBe(false);

    const after = await request(app)
      .get('/api/favorites/products')
      .set('Authorization', auth(customer));
    expect(after.body.favorites).toHaveLength(0);
    expect(await AuditLog.countDocuments({ action: 'favorite.product.removed' })).toBe(1);
  });

  it('keeps shop favorites separate and rejects inactive shops', async () => {
    const customer = await makeUser('customer', 'favorites.shops@example.com', 'Shop Fan');
    const shop = await makeShop('favorites.shop.owner@example.com', 'Favorite Shop');
    const suspended = await makeShop(
      'favorites.suspended.owner@example.com',
      'Suspended Shop',
      'suspended'
    );

    const added = await request(app)
      .post(`/api/favorites/shops/${shop._id}`)
      .set('Authorization', auth(customer));
    expect(added.status).toBe(200);

    const duplicate = await request(app)
      .post(`/api/favorites/shops/${shop._id}`)
      .set('Authorization', auth(customer));
    expect(duplicate.status).toBe(200);

    const inactive = await request(app)
      .post(`/api/favorites/shops/${suspended._id}`)
      .set('Authorization', auth(customer));
    expect(inactive.status).toBe(400);

    const shops = await request(app)
      .get('/api/favorites/shops')
      .set('Authorization', auth(customer));
    expect(shops.body.favorites).toHaveLength(1);
    expect(String(shops.body.favorites[0].shop._id)).toBe(String(shop._id));

    const products = await request(app)
      .get('/api/favorites/products')
      .set('Authorization', auth(customer));
    expect(products.body.favorites).toHaveLength(0);
  });

  it('only allows customers and only allows published products to be added', async () => {
    const product = await makeProduct('Published Favorite');
    const draft = await makeProduct('Draft Favorite', 'draft');
    const customer = await makeUser('customer', 'favorites.roles.customer@example.com', 'Buyer');
    const seller = await makeUser('seller', 'favorites.roles.seller@example.com', 'Seller');

    expect((await request(app).get('/api/favorites/products')).status).toBe(401);
    expect(
      (
        await request(app)
          .post(`/api/favorites/products/${product._id}`)
          .set('Authorization', auth(seller))
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(`/api/favorites/products/${draft._id}`)
          .set('Authorization', auth(customer))
      ).status
    ).toBe(400);
    expect(await Favorite.countDocuments()).toBe(0);
  });
});
