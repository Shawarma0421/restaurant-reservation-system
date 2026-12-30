const { z } = require('zod');

const id = z.coerce.number().int().positive();

const idParams = z.object({ id });
const branchParams = z.object({ branchId: id });

const searchQuery = z.object({
  search: z.string().trim().max(100).optional(),
  cuisine: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

const availabilityQuery = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), 'Invalid date'),
  partySize: z.coerce
    .number({ error: 'Party size is required' })
    .int('Party size must be a whole number')
    .min(1, 'Party size must be at least 1')
    .max(50, 'Party size is too large'),
  area: z.string().trim().max(30).optional(), // count only tables in this seating area
});

module.exports = { idParams, branchParams, searchQuery, availabilityQuery };
