import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

const code = z
  .string()
  .trim()
  .min(3, 'Code must be at least 3 characters')
  .max(40, 'Code cannot exceed 40 characters')
  .regex(/^[A-Z0-9_-]+$/i, 'Use only letters, numbers, dashes and underscores')
  .transform((value) => value.toUpperCase());

const MAX_VALUE = 1_000_000_000;
const MAX_USES = 10_000;

/** Shared checks for both create and update payloads. */
const applyRules = (data, ctx, { requireDates = false } = {}) => {
  if (data.type === 'percentage' && (data.value < 1 || data.value > 100)) {
    ctx.addIssue({ code: 'custom', path: ['value'], message: 'Percentage must be between 1 and 100' });
  }
  if (data.type === 'fixed' && data.value < 1) {
    ctx.addIssue({ code: 'custom', path: ['value'], message: 'Fixed discount must be at least 1' });
  }
  if (data.value !== undefined && data.value > MAX_VALUE) {
    ctx.addIssue({ code: 'custom', path: ['value'], message: 'Discount value is too large' });
  }
  if (requireDates && (!data.startsAt || !data.endsAt)) {
    ctx.addIssue({ code: 'custom', message: 'Both start and end dates are required' });
  }
  if (data.startsAt && data.endsAt && data.endsAt <= data.startsAt) {
    ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'End date must be after the start date' });
  }
};

const promotionBase = z.object({
  code: code.optional(),
  type: z.enum(['percentage', 'fixed']).optional(),
  value: z.number().finite('Value must be a number').gt(0, 'Value must be positive').optional(),
  scope: z.enum(['platform', 'seller']).optional(),
  sellerId: objectId.nullable().optional(),
  productIds: z.array(objectId).max(100, 'At most 100 products are supported').optional(),
  minSubtotal: z.number().finite().min(0, 'Minimum subtotal cannot be negative').max(MAX_VALUE).optional(),
  maxUses: z
    .number()
    .int('Usage limit must be a whole number')
    .min(1, 'Usage limit must be at least 1')
    .max(MAX_USES, 'Usage limit cannot exceed 10000')
    .optional(),
  // usedCount is intentionally absent: clients can never seed or reset usage.
  startsAt: z.coerce.date().optional(),
  endsAt: z.coerce.date().optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const createPromotionSchema = promotionBase.superRefine((data, ctx) => {
  if (!data.code) ctx.addIssue({ code: 'custom', path: ['code'], message: 'Code is required' });
  if (!data.type) ctx.addIssue({ code: 'custom', path: ['type'], message: 'Type is required' });
  if (data.value === undefined) ctx.addIssue({ code: 'custom', path: ['value'], message: 'Value is required' });
  applyRules(data, ctx, { requireDates: true });
});

export const updatePromotionSchema = promotionBase
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  })
  .superRefine(applyRules);

export const validatePromoSchema = z.object({
  code,
  items: z
    .array(
      z.object({
        product: objectId,
        price: z.number().finite().min(0).max(MAX_VALUE),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .min(1, 'Add at least one item')
    .max(50, 'Too many items'),
  subtotal: z.number().finite().min(0, 'Subtotal cannot be negative').max(MAX_VALUE),
});

export const activePromotionsSchema = z.object({
  shop: objectId.optional(),
  seller: objectId.optional(),
});

export const listPromotionsSchema = z.object({
  status: z.enum(['active', 'inactive']).optional(),
  scope: z.enum(['platform', 'seller']).optional(),
});

export const promotionIdSchema = z.object({ id: objectId });
