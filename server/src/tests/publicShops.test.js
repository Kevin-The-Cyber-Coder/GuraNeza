import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';
import Product from '../models/Product.js';
import Shop from '../models/Shop.js';
import { generateToken } from '../middleware/auth.js';

const createSeller = async (email) => {
  const seller = await User.create({
    name: 'Public Shop Seller',
    email,
    password: 'Passw0rd',
    role: 'seller',
    isActive: true,
    accountStatus: 'active',
  });
  const token = generateToken(seller._id, seller.tokenVersion);
  const me = await request(app).get('/api/shops/me').set('Authorization', `Bearer ${token}`);
  return { seller, token, shop: me.body.shop };
};

describe('public shop storefronts', () => {
  it('returns a shop and only its published products by id and slug', async () => {
    const { shop } = await createSeller('public.shop@example.com');
    await Product.create([
      {
        name: 'Public Shop Product',
        description: 'A published product',
        price: 1000,
        category: 'Other',
        stock: 3,
        status: 'published',
        slug: `public-shop-product-${Date.now()}`,
        seller: shop.owner,
        shop: shop._id,
      },
      {
        name: 'Public Shop Draft',
        description: 'A draft product',
        price: 2000,
        category: 'Other',
        stock: 3,
        status: 'draft',
        slug: `public-shop-draft-${Date.now()}`,
        seller: shop.owner,
        shop: shop._id,
      },
    ]);

    const byId = await request(app).get(`/api/shops/public/${shop._id}`);
    expect(byId.status).toBe(200);
    expect(byId.body.shop.name).toBeTruthy();
    expect(byId.body.products).toHaveLength(1);
    expect(byId.body.products[0].status).toBe('published');

    const bySlug = await request(app).get(`/api/shops/slug/${shop.slug}`);
    expect(bySlug.status).toBe(200);
    expect(String(bySlug.body.shop._id)).toBe(String(shop._id));
  });

  it('hides shops that are not active', async () => {
    const { shop } = await createSeller('hidden.shop@example.com');
    await Shop.updateOne({ _id: shop._id }, { $set: { status: 'suspended' } });

    const res = await request(app).get(`/api/shops/public/${shop._id}`);
    expect(res.status).toBe(404);
  });
});
