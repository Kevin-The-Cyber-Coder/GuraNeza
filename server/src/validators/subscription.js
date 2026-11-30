import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

const planCode = z
  .string()
  .trim()
  .min(2, 'Plan code must be at least 2 characters')
  .max(60)
  .transform((value) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toUpperCase()
  )
  .pipe(z.string().min(2, 'Please provide a valid plan code'));

const planFields = z.object({
  name: z.string().trim().min(2, 'Plan name is required').max(120),
  code: planCode,
  description: z.string().trim().min(1, 'Description is required').max(2000),
  price: z.coerce.number().min(0, 'Price cannot be negative').max(1000000000),
  billingCycle: z.enum(['monthly', 'yearly']),
  features: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
  isActive: z.boolean().default(true),
});

export const createPlanSchema = planFields;

export const updatePlanSchema = planFields.partial().refine(
  (data) => Object.keys(data).length > 0,
  'No changes were supplied'
);

export const subscribeSchema = z.object({
  planId: objectId,
});

export const subscriptionStatusSchema = z.object({
  status: z.enum(['pending_activation', 'active', 'suspended', 'cancelled', 'expired']),
});

export const planIdParamSchema = z.object({ id: objectId });
export const subscriptionIdParamSchema = z.object({ id: objectId });
