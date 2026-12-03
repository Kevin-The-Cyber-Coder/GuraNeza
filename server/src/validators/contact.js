import { z } from 'zod';

const email = z
  .string()
  .trim()
  .regex(/^\S+@\S+\.\S+$/, 'Please provide a valid email address')
  .transform((value) => value.toLowerCase());

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(120),
  email,
  phone: z.string().trim().max(30).optional().default(''),
  subject: z.string().trim().max(120).optional().default('General enquiry'),
  message: z
    .string()
    .trim()
    .min(5, 'Please enter a message of at least 5 characters')
    .max(2000, 'Message is too long'),
});

export const contactStatuses = ['New', 'Read', 'Replied', 'Closed'];

// Accept string replies (and legacy numeric/null values) without ever calling
// .trim() on a non-string in the controller.
const replySchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') return undefined;
    return String(value);
  },
  z.string().trim().max(2000, 'Reply is too long')
);

export const contactUpdateSchema = z.object({
  status: z.enum(contactStatuses).optional(),
  reply: replySchema.optional(),
});
