const { z } = require('zod');

const id = z.coerce.number().int().positive();
const phone = z.string().trim().regex(/^\+?[0-9\s-]{7,20}$/, 'Enter a valid phone number');
const role = z.enum(['customer', 'staff', 'manager', 'admin']);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

const idParams = z.object({ id });

const listUsersQuery = z.object({
  role: role.optional(),
  status: z.enum(['active', 'suspended']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
  phone: phone.optional(),
  password,
  role,
  branchIds: z.array(id).max(50).default([]),
});

const updateUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    phone: phone.nullable(),
    role,
    isActive: z.boolean(),
    reason: z.string().trim().max(500), // recorded in the audit log, e.g. why an account was suspended
  })
  .partial()
  .refine((d) => Object.keys(d).some((k) => k !== 'reason'), { message: 'Nothing to update' })
  .refine((d) => d.isActive !== false || (d.reason && d.reason.length >= 3), {
    message: 'Give a reason for suspending this account', path: ['reason'],
  });

const branchAssignSchema = z.object({ branchIds: z.array(id).max(50) });

const listRestaurantsQuery = z.object({
  status: z.enum(['pending', 'active', 'suspended']).optional(),
  search: z.string().trim().max(100).optional(),
});

const createRestaurantSchema = z.object({
  name: z.string().trim().min(2).max(150),
  cuisine: z.string().trim().max(80).optional(),
  description: z.string().trim().max(2000).optional(),
  imageUrl: z.string().trim().url('Enter a full image address starting with https://').max(500).optional(),
  status: z.enum(['pending', 'active', 'suspended']).default('pending'),
});

const updateRestaurantSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    cuisine: z.string().trim().max(80).nullable(),
    description: z.string().trim().max(2000).nullable(),
    imageUrl: z.string().trim().url('Enter a full image address starting with https://').max(500).nullable(),
    status: z.enum(['pending', 'active', 'suspended']),
  })
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' });

const createBranchSchema = z.object({
  name: z.string().trim().min(2).max(150),
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(80).optional(),
  phone: phone.optional(),
  timezone: z.string().trim().max(50).default('Asia/Kuala_Lumpur'),
});

const updateBranchStatusSchema = z.object({ isActive: z.boolean() });

const auditQuery = z.object({
  action: z.string().trim().max(80).optional(), // e.g. "reservation" matches reservation.*
  actorId: id.optional(),
  entityType: z.string().trim().max(50).optional(),
  from: dateStr.optional(),
  to: dateStr.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

module.exports = {
  idParams,
  listUsersQuery,
  createUserSchema,
  updateUserSchema,
  branchAssignSchema,
  listRestaurantsQuery,
  createRestaurantSchema,
  updateRestaurantSchema,
  createBranchSchema,
  updateBranchStatusSchema,
  auditQuery,
};