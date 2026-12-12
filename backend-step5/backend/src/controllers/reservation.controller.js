const { query, withTransaction } = require('../db/pool');
const AppError = require('../utils/AppError');
const { logAudit } = require('../services/audit.service');
const { getBookableBranch, checkBookingRules, findFreeTable } = require('../services/availability.service');
const {
  assertTransition,
  generateReference,
  recordStatusChange,
  RESERVATION_SELECT,
  formatReservation,
} = require('../services/reservation.service');

const MAX_ATTEMPTS = 3;
const LOCK_NAMESPACE = 4201; // any fixed number: identifies 'reservation booking' locks

async function loadReservation(db, whereSql, params) {
  const { rows } = await db.query(`${RESERVATION_SELECT} WHERE ${whereSql}`, params);
  return rows[0] || null;
}

// POST /api/reservations   (FR-05, FR-06, US-06)
async function createReservation(req, res) {
  const body = req.validated.body;
  const customerId = req.user.id;
  const idempotencyKey = body.idempotencyKey || req.get('Idempotency-Key') || null;

  // Repeat of a request we already processed? Return the original booking.
  if (idempotencyKey) {
    const existing = await loadReservation({ query }, 'r.customer_id = $1 AND r.idempotency_key = $2', [customerId, idempotencyKey]);
    if (existing) return res.status(200).json({ reservation: formatReservation(existing), duplicate: true });
  }

  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const reservation = await withTransaction(async (db) => {
        // 0. Queue bookings for the same branch one at a time (released at COMMIT/ROLLBACK).
        //    Two customers can never be given the same table, and nobody is turned
        //    away while a suitable table is still free.
        await db.query('SELECT pg_advisory_xact_lock($1, $2)', [LOCK_NAMESPACE, body.branchId]);

        // 1. Branch must be active, date/party size within the rules
        const branch = await getBookableBranch(body.branchId, db);
        checkBookingRules(branch, body.date, body.partySize);

        // 2. Time must be a real slot inside opening hours, and far enough ahead
        const slot = await db.query(
          `SELECT ($2::date + $3::time) AT TIME ZONE b.timezone AS start_time,
                  (($2::date + $3::time) AT TIME ZONE b.timezone)
                     + make_interval(mins => b.default_duration_minutes) AS end_time,
                  (($2::date + $3::time) AT TIME ZONE b.timezone)
                     + make_interval(mins => b.default_duration_minutes + b.turnaround_buffer_minutes) AS occupied_until,
                  (($2::date + $3::time) AT TIME ZONE b.timezone)
                     >= now() + make_interval(mins => b.min_notice_minutes) AS enough_notice,
                  EXISTS (
                    SELECT 1 FROM branch_hours h
                     WHERE h.branch_id = b.id
                       AND h.day_of_week = EXTRACT(DOW FROM $2::date)
                       AND $3::time >= h.open_time
                       AND ($2::date + $3::time) + make_interval(mins => b.default_duration_minutes)
                           <= $2::date + h.close_time
                       AND (EXTRACT(EPOCH FROM ($3::time - h.open_time))::int / 60) % b.slot_interval_minutes = 0
                  ) AS valid_slot
             FROM branches b WHERE b.id = $1`,
          [branch.id, body.date, body.time]
        );
        const s = slot.rows[0];
        if (!s.valid_slot) {
          throw new AppError(400, 'The restaurant is not taking bookings at that time', [
            { field: 'time', message: 'Choose one of the available time slots' },
          ]);
        }
        if (!s.enough_notice) {
          throw new AppError(400, `Bookings must be made at least ${branch.min_notice_minutes} minutes in advance`, [
            { field: 'time', message: 'This time is too soon' },
          ]);
        }

        // 3. Re-check availability on the server (AC-06.3) and pick the smallest suitable table
        const table = await findFreeTable(db, branch.id, s.start_time, s.occupied_until, body.partySize);
        if (!table) {
          throw new AppError(409, 'Sorry, that time is no longer available. Please choose another slot.', [
            { field: 'time', message: 'Fully booked' },
          ]);
        }

        // 4. Save. The no_table_overlap constraint is the final guard against races.
        const status = branch.auto_confirm ? 'confirmed' : 'pending';
        let inserted;
        for (let i = 0; i < 5 && !inserted; i++) {
          const reference = generateReference();
          const { rows } = await db.query(
            `INSERT INTO reservations
               (reference, customer_id, branch_id, table_id, party_size, start_time, end_time,
                occupied_until, status, special_request, idempotency_key)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
             ON CONFLICT (reference) DO NOTHING
             RETURNING id, reference, customer_id`,
            [reference, customerId, branch.id, table.id, body.partySize, s.start_time, s.end_time,
             s.occupied_until, status, body.specialRequest || null, idempotencyKey]
          );
          inserted = rows[0];
        }
        if (!inserted) throw new Error('Could not generate a unique booking reference');

        await recordStatusChange(db, { reservation: inserted, fromStatus: null, toStatus: status, actorId: customerId });
        await logAudit({
          actorId: customerId, action: 'reservation.create', entityType: 'reservation', entityId: inserted.id,
          details: { reference: inserted.reference, status, table: table.label }, ip: req.ip,
        }, db);

        return loadReservation(db, 'r.id = $1', [inserted.id]);
      });

      return res.status(201).json({ reservation: formatReservation(reservation) });
    } catch (err) {
      lastError = err;
      // 23P01 = another booking took the same table a moment ago -> try another table
      if (err.code === '23P01') {
        if (attempt < MAX_ATTEMPTS) continue;
        throw new AppError(409, 'Sorry, that time is no longer available. Please choose another slot.');
      }
      // 23505 on idempotency key = the same request arrived twice at the same time
      if (err.code === '23505' && idempotencyKey) {
        const existing = await loadReservation({ query }, 'r.customer_id = $1 AND r.idempotency_key = $2', [customerId, idempotencyKey]);
        if (existing) return res.status(200).json({ reservation: formatReservation(existing), duplicate: true });
      }
      throw err;
    }
  }
  throw lastError;
}

// GET /api/reservations/my?scope=upcoming|past|all   (FR-07, US-07)
async function listMyReservations(req, res) {
  const { scope } = req.validated.query;
  const where = ['r.customer_id = $1'];
  if (scope === 'upcoming') where.push(`r.end_time >= now() AND r.status IN ('pending', 'confirmed', 'seated')`);
  if (scope === 'past') where.push(`(r.end_time < now() OR r.status NOT IN ('pending', 'confirmed', 'seated'))`);

  const order = scope === 'upcoming' ? 'r.start_time ASC' : 'r.start_time DESC';
  const { rows } = await query(`${RESERVATION_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order}`, [req.user.id]);
  res.json({ data: rows.map((r) => formatReservation(r)) });
}

// GET /api/reservations/my/:reference
async function getMyReservation(req, res) {
  const row = await loadReservation({ query }, 'r.reference = $1 AND r.customer_id = $2', [req.validated.params.reference, req.user.id]);
  // 404 (not 403) for other customers' bookings, so references cannot be probed
  if (!row) throw new AppError(404, 'Reservation not found');

  const history = await query(
    `SELECT from_status, to_status, reason, created_at
       FROM reservation_status_history WHERE reservation_id = $1 ORDER BY created_at, id`,
    [row.id]
  );
  res.json({
    reservation: formatReservation(row),
    history: history.rows.map((h) => ({ from: h.from_status, to: h.to_status, reason: h.reason, at: h.created_at })),
  });
}

// POST /api/reservations/my/:reference/cancel   (FR-08, US-08)
async function cancelMyReservation(req, res) {
  const { reference } = req.validated.params;
  const { reason } = req.validated.body;

  const result = await withTransaction(async (db) => {
    // Lock the row so a staff action cannot change it at the same moment
    const { rows } = await db.query(
      `SELECT r.id, r.reference, r.customer_id, r.status, r.start_time, b.cancellation_cutoff_hours
         FROM reservations r JOIN branches b ON b.id = r.branch_id
        WHERE r.reference = $1 AND r.customer_id = $2
        FOR UPDATE OF r`,
      [reference, req.user.id]
    );
    const r = rows[0];
    if (!r) throw new AppError(404, 'Reservation not found');

    assertTransition(r.status, 'cancelled');

    const cutoff = new Date(new Date(r.start_time).getTime() - r.cancellation_cutoff_hours * 3600 * 1000);
    if (new Date() > cutoff) {
      throw new AppError(400, `Online cancellation closes ${r.cancellation_cutoff_hours} hour(s) before the booking. Please call the restaurant.`);
    }

    await db.query(
      `UPDATE reservations SET status = 'cancelled', status_reason = $2 WHERE id = $1`,
      [r.id, reason || 'Cancelled by customer']
    );
    await recordStatusChange(db, { reservation: r, fromStatus: r.status, toStatus: 'cancelled', actorId: req.user.id, reason });
    await logAudit({
      actorId: req.user.id, action: 'reservation.cancel', entityType: 'reservation', entityId: r.id,
      details: { reference: r.reference, from: r.status }, ip: req.ip,
    }, db);

    return loadReservation(db, 'r.id = $1', [r.id]);
  });

  res.json({ reservation: formatReservation(result) });
}

// ---------- Notifications (FR-13, US-15) ----------

// GET /api/notifications
async function listNotifications(req, res) {
  const { rows } = await query(
    `SELECT n.id, n.title, n.message, n.is_read, n.created_at, r.reference
       FROM notifications n LEFT JOIN reservations r ON r.id = n.reservation_id
      WHERE n.user_id = $1
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT 50`,
    [req.user.id]
  );
  const unread = rows.filter((n) => !n.is_read).length;
  res.json({
    unread,
    data: rows.map((n) => ({
      id: n.id, title: n.title, message: n.message, isRead: n.is_read, reference: n.reference, createdAt: n.created_at,
    })),
  });
}

// PATCH /api/notifications/:id/read
async function markNotificationRead(req, res) {
  const { rowCount } = await query(
    'UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2',
    [req.validated.params.id, req.user.id]
  );
  if (!rowCount) throw new AppError(404, 'Notification not found');
  res.json({ message: 'Marked as read' });
}

// POST /api/notifications/read-all
async function markAllNotificationsRead(req, res) {
  await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND NOT is_read', [req.user.id]);
  res.json({ message: 'All notifications marked as read' });
}

module.exports = {
  createReservation,
  listMyReservations,
  getMyReservation,
  cancelMyReservation,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};
