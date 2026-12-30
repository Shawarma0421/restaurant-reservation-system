const { z } = require('zod');

const id = z.coerce.number().int().positive();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM format');
const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), 'Invalid date');
const phone = z.string().trim().regex(/^\+?[0-9\s-]{7,20}$/, 'Enter a valid phone number');

const branchParams = z.object({ branchId: id });
const tableParams = branchParams.extend({ tableId: id });
const staffParams = branchParams.extend({ userId: id });

// Branch profile + booking rules (FR-10, US-12). Every field optional; send only what changes.
const updateBranchSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    address: z.string().trim().max(300).nullable(),
    city: z.string().trim().max(80).nullable(),
    phone: phone.nullable(),
    autoConfirm: z.boolean(),
    slotIntervalMinutes: z.number().int().min(5).max(240),
    defaultDurationMinutes: z.number().int().min(15).max(480),
    turnaroundBufferMinutes: z.number().int().min(0).max(120),
    bookingWindowDays: z.number().int().min(1).max(365),
    minNoticeMinutes: z.number().int().min(0).max(10080),
    maxPartySize: z.number().int().min(1).max(50),
    cancellationCutoffHours: z.number().int().min(0).max(168),
    noShowGraceMinutes: z.number().int().min(0).max(120),
  })
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' });

// Weekly opening hours (US-11). Replaces all hours for the branch.
const hoursSchema = z
  .object({
    hours: z
      .array(
        z
          .object({
            dayOfWeek: z.number().int().min(0).max(6),
            name: z.string().trim().min(1, 'Name the service, e.g. Lunch').max(40).default('Service'),
            open: time,
            close: time,
          })
          .refine((h) => h.close > h.open, { message: 'Closing time must be after opening time', path: ['close'] })
      )
      .max(28),
    dryRun: z.boolean().default(false), // true = only list affected bookings, save nothing
  })
  .superRefine((d, ctx) => {
    // No overlapping periods on the same day
    for (let day = 0; day <= 6; day++) {
      const periods = d.hours.filter((h) => h.dayOfWeek === day).sort((a, b) => a.open.localeCompare(b.open));
      for (let i = 1; i < periods.length; i++) {
        if (periods[i].open < periods[i - 1].close) {
          ctx.addIssue({ code: 'custom', message: `Opening periods overlap on day ${day}`, path: ['hours'] });
        }
      }
    }
  });

const createTableSchema = z.object({
  label: z.string().trim().min(1).max(30),
  capacity: z.number().int().min(1).max(50),
  area: z.string().trim().min(1, 'Enter a seating area').max(30).default('Main dining room'),
});

const updateTableSchema = z
  .object({
    label: z.string().trim().min(1).max(30),
    capacity: z.number().int().min(1).max(50),
    area: z.string().trim().min(1, 'Enter a seating area').max(30),
    isActive: z.boolean(),
  })
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' });

const reportQuery = z
  .object({ from: dateStr.optional(), to: dateStr.optional() })
  .refine((d) => !d.from || !d.to || d.from <= d.to, { message: '"from" must be on or before "to"', path: ['from'] });

const createStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
  phone: phone.optional(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72)
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

const restaurantProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    cuisine: z.string().trim().max(80).nullable(),
    description: z.string().trim().max(2000).nullable(),
    imageUrl: z.string().trim().url('Enter a full image address starting with https://').max(500).nullable(),
  })
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' });

const assignStaffSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')),
});

module.exports = {
  restaurantProfileSchema,
  assignStaffSchema,
  branchParams,
  tableParams,
  staffParams,
  updateBranchSchema,
  hoursSchema,
  createTableSchema,
  updateTableSchema,
  reportQuery,
  createStaffSchema,
};