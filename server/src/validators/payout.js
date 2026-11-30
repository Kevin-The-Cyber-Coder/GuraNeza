import { z } from 'zod';
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const createPayoutSchema = z.object({
  amount: z.coerce.number().int().min(1).max(1_000_000_000),
  note: z.string().trim().max(500).optional().default(''),
});

export const payoutStatusSchema = z.object({
  status: z.enum(['approved', 'rejected', 'paid']),
  adminNote: z.string().trim().max(500).optional().default(''),
});

export const payoutIdParamSchema = z.object({ id: objectId });
