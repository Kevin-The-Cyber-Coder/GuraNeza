import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid product identifier');

const email = z
  .string()
  .trim()
  .regex(/^\S+@\S+\.\S+$/, 'Please provide a valid email address')
  .transform((value) => value.toLowerCase());

const orderItemSchema = z
  .object({
    product: objectId.optional(),
    _id: objectId.optional(),
    quantity: z
      .number()
      .int('Quantity must be a whole number')
      .min(1, 'Quantity must be at least 1')
      .max(50, 'Quantity cannot exceed 50 per item'),
  })
  .transform(({ product, _id, quantity }) => ({ product: product || _id, quantity }))
  .refine((item) => Boolean(item.product), {
    message: 'Product is required',
    path: ['product'],
  });

export const orderSchema = z
  .object({
    items: z
      .array(orderItemSchema)
      .min(1, 'Your cart is empty')
      .max(20, 'An order can contain at most 20 different products'),
    customer: z.object({
      name: z.string().trim().min(2, 'Please provide your full name').max(80),
      email,
      phone: z
        .string()
        .trim()
        .regex(/^[+\d][\d\s()-]{5,29}$/, 'Please enter a valid phone number'),
    }),
    shipping: z.object({
      address: z.string().trim().min(5, 'Delivery address is required').max(200),
      city: z.string().trim().min(2).max(80).optional().default('Kigali'),
      district: z.string().trim().max(80).optional().default(''),
      country: z.string().trim().min(2).max(60).optional().default('Rwanda'),
      notes: z.string().trim().max(500).optional().default(''),
    }),
    paymentMethod: z
      .enum(['cash-on-delivery', 'mobile-money', 'bank-transfer'])
      .default('cash-on-delivery'),
    promoCode: z.string().trim().min(2).max(40).optional(),
  })
  .refine((data) => new Set(data.items.map((item) => item.product)).size === data.items.length, {
    message: 'Duplicate products are not allowed in an order',
    path: ['items'],
  });

export const orderTrackingSchema = z.object({
  orderNumber: z.string().trim().min(5).max(40).transform((value) => value.toUpperCase()),
  email,
});
