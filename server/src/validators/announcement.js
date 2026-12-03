import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

// Accept ISO date strings (and explicit nulls) as real Dates; reject junk.
const isoDate = z.preprocess(
  (value) => {
    if (value === undefined || value === null || value === '') return null;
    if (value instanceof Date) return value;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed;
  },
  z.date({ message: 'Please provide a valid ISO date' }).nullable()
);

const hasValidDateRange = (data) =>
  !data.startsAt || !data.endsAt || new Date(data.endsAt) > new Date(data.startsAt);

const announcementFields = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140),
  body: z.string().trim().min(10, 'Body must be at least 10 characters').max(3000),
  audience: z.enum(['all', 'customer', 'seller']).default('all'),
  isActive: z.boolean().default(true),
  startsAt: isoDate.optional().default(null),
  endsAt: isoDate.optional().default(null),
});

export const announcementSchema = announcementFields.refine(hasValidDateRange, {
  message: 'endsAt must be after startsAt',
  path: ['endsAt'],
});

export const announcementUpdateSchema = announcementFields
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'No changes were supplied')
  .refine(hasValidDateRange, {
    message: 'endsAt must be after startsAt',
    path: ['endsAt'],
  });

export const announcementQuerySchema = z.object({
  // 'all' means no audience filter; 'customer'/'seller' includes 'all' too.
  audience: z.enum(['all', 'customer', 'seller']).optional(),
});

export const announcementIdParamSchema = z.object({ id: objectId });
