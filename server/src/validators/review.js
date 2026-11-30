import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const reviewIdParamSchema = z.object({ id: objectId });
export const reviewProductParamSchema = z.object({ productId: objectId });

export const createReviewSchema = z.object({
  product: objectId,
  rating: z.number().int('Rating must be a whole number').min(1).max(5),
  title: z.string().trim().max(120).optional(),
  comment: z.string().trim().min(5, 'Review must be at least 5 characters').max(1000),
});

export const updateReviewSchema = z
  .object({
    rating: z.number().int('Rating must be a whole number').min(1).max(5).optional(),
    title: z.string().trim().max(120).optional(),
    comment: z.string().trim().min(5, 'Review must be at least 5 characters').max(1000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field is required',
  });

export const moderateReviewSchema = z.object({
  status: z.enum(['approved', 'rejected', 'hidden']),
});

export const reviewReplySchema = z.object({
  text: z.string().trim().min(2, 'Reply must be at least 2 characters').max(500),
});

export const listReviewsSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'hidden']).optional(),
  product: objectId.optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});
