import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const ticketSchema = z.object({
  subject: z.string().trim().min(5, 'Subject must be at least 5 characters').max(120),
  category: z.enum(['order', 'product', 'shop', 'account', 'other']),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
  message: z
    .string()
    .trim()
    .min(10, 'Please describe your issue in at least 10 characters')
    .max(2000, 'Message is too long'),
});

export const ticketMessageSchema = z.object({
  message: z
    .string()
    .trim()
    .min(2, 'Message must be at least 2 characters')
    .max(2000, 'Message is too long'),
});

export const ticketStatusSchema = z.object({
  status: z.enum(['open', 'pending', 'resolved', 'closed']),
});

export const listTicketsQuerySchema = z.object({
  status: z.enum(['all', 'open', 'pending', 'resolved', 'closed']).optional().default('all'),
  category: z
    .enum(['all', 'order', 'product', 'shop', 'account', 'other'])
    .optional()
    .default('all'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const ticketIdParamSchema = z.object({ id: objectId });
