import { z } from 'zod';
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const createDisputeSchema = z.object({
  orderId: objectId,
  reason: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(2000),
});

export const disputeMessageSchema = z.object({
  message: z.string().trim().min(2).max(2000),
});

export const disputeStatusSchema = z.object({
  status: z.enum(['open', 'under_review', 'resolved', 'rejected', 'closed']),
  resolution: z.string().trim().max(2000).optional().default(''),
});

export const disputeIdParamSchema = z.object({ id: objectId });
