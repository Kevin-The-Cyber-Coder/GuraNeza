import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const commissionPolicySchema = z.object({
  scope: z.enum(['platform', 'seller']),
  seller: objectId.nullable().optional(),
  ratePercent: z.coerce.number().min(0).max(100),
  active: z.boolean().optional().default(true),
  notes: z.string().trim().max(500).optional().default(''),
}).refine((d) => d.scope === 'platform' || d.seller, { message: 'Seller is required for seller scope', path: ['seller'] });

export const commissionIdParamSchema = z.object({ id: objectId });
