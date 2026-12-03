import { z } from 'zod';

export const updateNotificationPreferenceSchema = z
  .object({
    channels: z
      .object({
        email: z.boolean().optional(),
        inApp: z.boolean().optional(),
      })
      .optional(),
    categories: z
      .object({
        orderUpdates: z.boolean().optional(),
        promotions: z.boolean().optional(),
        sellerUpdates: z.boolean().optional(),
        security: z.boolean().optional(),
      })
      .optional(),
  })
  .refine(
    (data) =>
      Object.keys(data.channels || {}).length + Object.keys(data.categories || {}).length > 0,
    { message: 'At least one preference is required' }
  );
