const { z } = require('zod');

const createReservationSchema = z.object({
  branchId: z.coerce.number().int().positive('Choose a restaurant branch'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), 'Invalid date'),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM format'),
  partySize: z.coerce.number().int('Party size must be a whole number').min(1, 'Party size must be at least 1').max(50),
  specialRequest: z.string().trim().max(500, 'Special request is too long').optional(),
  // Seating area the customer prefers, e.g. "Window"; empty or null = no preference
  seatingArea: z.string().trim().max(30).nullable().optional().transform((v) => (v === '' ? null : v)),
  // Optional: the frontend sends a random id per booking attempt so a double-click
  // or retry returns the same booking instead of creating a second one (report 10.7).
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
});

const myReservationsQuery = z.object({
  scope: z.enum(['upcoming', 'past', 'all']).default('upcoming'),
});

const referenceParams = z.object({
  reference: z.string().trim().toUpperCase().regex(/^(RSV-\d{4,}|[A-Z0-9]{8})$/, 'Invalid booking reference'),
});

// Customer edits a pending/confirmed request (date, time, party size, note)
const editReservationSchema = createReservationSchema
  .omit({ branchId: true, idempotencyKey: true })
  .extend({ specialRequest: z.string().trim().max(500).nullable().optional() });

const cancelSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

const notificationParams = z.object({ id: z.coerce.number().int().positive() });

module.exports = { createReservationSchema, editReservationSchema, myReservationsQuery, referenceParams, cancelSchema, notificationParams };