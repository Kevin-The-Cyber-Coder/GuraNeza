import { Router } from 'express';
import {
  getFavoriteProducts,
  addFavoriteProduct,
  removeFavoriteProduct,
  getFavoriteShops,
  addFavoriteShop,
  removeFavoriteShop,
} from '../controllers/favoriteController.js';
import { protect, customerOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { favoriteProductParamSchema, favoriteShopParamSchema } from '../validators/favorite.js';

const router = Router();

router.use(protect, customerOnly);

router.get('/products', getFavoriteProducts);
router.post(
  '/products/:productId',
  validate(favoriteProductParamSchema, 'params'),
  addFavoriteProduct
);
router.delete(
  '/products/:productId',
  validate(favoriteProductParamSchema, 'params'),
  removeFavoriteProduct
);

router.get('/shops', getFavoriteShops);
router.post('/shops/:shopId', validate(favoriteShopParamSchema, 'params'), addFavoriteShop);
router.delete('/shops/:shopId', validate(favoriteShopParamSchema, 'params'), removeFavoriteShop);

export default router;
