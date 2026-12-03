import { z } from 'zod';

const imageUrl = z
  .string()
  .trim()
  .min(1, 'Image URL is required')
  .max(2000)
  .refine((value) => {
    if (/^https?:\/\//i.test(value)) {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    }
    // Local uploads are stored as /uploads/<folder>/<file>; reject traversal segments.
    if (!value.startsWith('/uploads/')) return false;
    const segments = value.slice('/uploads/'.length).split('/');
    return (
      segments.length >= 2 &&
      segments.every(
        (segment) => segment && segment !== '.' && segment !== '..' && !segment.includes('\\')
      )
    );
  }, 'Please provide a valid image URL');

export const createProductSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required').max(120),
  description: z.string().trim().min(1, 'Product description is required').max(2000),
  shortDescription: z.string().trim().max(180).optional(),
  price: z.coerce.number().finite().nonnegative('Price cannot be negative'),
  oldPrice: z.coerce.number().finite().nonnegative().optional(),
  category: z.string().trim().min(1, 'Product category is required').max(80),
  brand: z.string().trim().max(120).optional(),
  images: z.array(imageUrl).optional(),
  stock: z.coerce.number().int().nonnegative('Stock cannot be negative'),
  tags: z.array(z.string().trim().min(1).max(40)).optional(),
  featured: z.boolean().optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
});

// Partial updates allow only the same explicit fields, but none are required.
export const updateProductSchema = createProductSchema.partial();
