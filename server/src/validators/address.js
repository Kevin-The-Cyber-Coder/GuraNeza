import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const addressIdParamSchema = z.object({ id: objectId });

const label = z.string().trim().min(1, 'Label is required').max(40);
const fullName = z.string().trim().min(2, 'Full name is required').max(80);
const phone = z
  .string()
  .trim()
  .regex(/^[+\d][\d\s()-]{5,29}$/, 'Please enter a valid phone number');
const addressLine1 = z.string().trim().min(3, 'Address is required').max(200);
const addressLine2 = z.string().trim().max(200);
const city = z.string().trim().min(2, 'City is required').max(80);
const district = z.string().trim().max(80);
const country = z.string().trim().min(2).max(60);
const isDefault = z.boolean();

export const createAddressSchema = z.object({
  label: label.optional().default('Home'),
  fullName,
  phone,
  addressLine1,
  addressLine2: addressLine2.optional().default(''),
  city,
  district: district.optional().default(''),
  country: country.optional().default('Rwanda'),
  isDefault: isDefault.optional().default(false),
});

// Updates must not reapply create defaults to omitted fields.
export const updateAddressSchema = z.object({
  label: label.optional(),
  fullName: fullName.optional(),
  phone: phone.optional(),
  addressLine1: addressLine1.optional(),
  addressLine2: addressLine2.optional(),
  city: city.optional(),
  district: district.optional(),
  country: country.optional(),
  isDefault: isDefault.optional(),
});
