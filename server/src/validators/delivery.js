import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');
const notes = z.string().trim().max(1000, 'Notes cannot exceed 1000 characters');

export const riderCreateSchema = z.object({
  name: z.string().trim().min(2, 'Rider name is required').max(80),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d][\d\s()-]{5,29}$/, 'Please enter a valid phone number'),
  status: z.enum(['active', 'inactive']).optional().default('active'),
  notes: z.string().trim().max(500, 'Notes cannot exceed 500 characters').optional().default(''),
});

export const riderUpdateSchema = riderCreateSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  });

export const createDeliverySchema = z.object({
  orderId: objectId,
  riderId: objectId.nullable().optional(),
  status: z
    .enum(['pending', 'assigned', 'in_transit', 'delivered', 'failed'])
    .optional()
    .default('pending'),
  notes: notes.optional().default(''),
});

export const updateDeliverySchema = z
  .object({
    riderId: objectId.nullable().optional(),
    status: z.enum(['pending', 'assigned', 'in_transit', 'delivered', 'failed']).optional(),
    notes: notes.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listDeliveriesSchema = z.object({
  status: z.enum(['pending', 'assigned', 'in_transit', 'delivered', 'failed']).optional(),
});

export const idParamSchema = z.object({ id: objectId });
export const orderIdParamSchema = z.object({ orderId: objectId });
