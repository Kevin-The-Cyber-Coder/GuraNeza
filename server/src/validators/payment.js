import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const createPaymentSchema = z.object({
  orderId: objectId,
  method: z.enum(['mobile-money', 'bank-transfer', 'cash-on-delivery']),
  amount: z
    .number()
    .finite('Amount must be a number')
    .gt(0, 'Amount must be greater than zero')
    .max(1_000_000_000, 'Amount is too large'),
  reference: z
    .string()
    .trim()
    .min(3, 'Reference must be at least 3 characters')
    .max(80, 'Reference cannot exceed 80 characters')
    .optional(),
  note: z.string().trim().max(500, 'Note cannot exceed 500 characters').optional().default(''),
  // Client-supplied status fields are not part of this schema and are stripped
  // by validate(): the server always starts a payment as pending.
});

export const listPaymentsSchema = z.object({
  status: z.enum(['pending', 'verified', 'rejected']).optional(),
  method: z.enum(['mobile-money', 'bank-transfer', 'cash-on-delivery']).optional(),
});

export const verifyPaymentSchema = z.object({
  status: z.enum(['verified', 'rejected']),
  note: z.string().trim().max(500, 'Note cannot exceed 500 characters').optional().default(''),
});

export const paymentIdSchema = z.object({ id: objectId });
