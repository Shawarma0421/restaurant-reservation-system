const { z } = require('zod');

const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), 'Invalid date');

const branchParams = z.object({ branchId: z.coerce.number().int().positive() });

const branchRefParams = branchParams.extend({
  reference: z.string().trim().toUpperCase().regex(/^(RSV-\d{4,}|[A-Z0-9]{8})$/, 'Invalid booking reference'),
});

const listQuery = z.object({
  date: dateStr.optional(), // defaults to today at the branch
  status: z.enum(['pending', 'confirmed', 'rejected', 'cancelled', 'seated', 'completed', 'no_show']).optional(),
  search: z.string().trim().max(100).optional(), // reference, customer name, email or phone
  service: z.string().trim().max(40).optional(), // service period name, e.g. Dinner
  upcoming: z.enum(['1', 'true']).optional(), // list every booking from today onwards instead of one date
});

const dateQuery = z.object({ date: dateStr.optional(), service: z.string().trim().max(40).optional() });

const statusSchema = z
  .object({
    status: z.enum(['confirmed', 'rejected', 'cancelled', 'seated', 'completed', 'no_show'], {
      error: 'Status must be one of: confirmed, rejected, cancelled, seated, completed, no_show',
    }),
    reason: z.string().trim().max(500).optional(),
    tableId: z.coerce.number().int().positive().optional(), // table to assign when confirming
  })
  .refine((d) => !['rejected', 'cancelled'].includes(d.status) || (d.reason && d.reason.length >= 3), {
    message: 'Please give the customer a reason',
    path: ['reason'],
  });

const tableSchema = z.object({ tableId: z.coerce.number().int().positive('Choose a table') });

module.exports = { branchParams, branchRefParams, listQuery, dateQuery, statusSchema, tableSchema };