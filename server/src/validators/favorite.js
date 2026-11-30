import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const favoriteProductParamSchema = z.object({ productId: objectId });
export const favoriteShopParamSchema = z.object({ shopId: objectId });
