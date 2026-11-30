import { z } from 'zod';
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');
const isoDate = z.preprocess((v) => {
  if (v === undefined || v === null || v === '') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d;
}, z.date().nullable());

const base = z.object({
  title: z.string().trim().min(3).max(140),
  imageUrl: z.string().trim().url().max(500).or(z.literal('')).optional().default(''),
  linkUrl: z.string().trim().url().max(500).or(z.literal('')).optional().default(''),
  placement: z.enum(['home_hero', 'home_banner', 'shop_sidebar']).default('home_banner'),
  active: z.boolean().default(true),
  startsAt: isoDate.optional().default(null),
  endsAt: isoDate.optional().default(null),
});

const dateRefine = (d) => !d.startsAt || !d.endsAt || d.endsAt > d.startsAt;

export const createAdvertisementSchema = base.refine(dateRefine, { message: 'endsAt must be after startsAt', path: ['endsAt'] });
export const updateAdvertisementSchema = base.partial().refine((d) => Object.keys(d).length > 0, 'No changes supplied').refine(dateRefine, { message: 'endsAt must be after startsAt', path: ['endsAt'] });
export const adIdParamSchema = z.object({ id: objectId });
