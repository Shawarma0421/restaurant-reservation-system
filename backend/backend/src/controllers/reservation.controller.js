const { query, withTransaction } = require('../db/pool');
const AppError = require('../utils/AppError');
const { logAudit } = require('../services/audit.service');
const { getBookableBranch, checkBookingRules, resolveSlot, findFreeTable, listAreas } = require('../services/availability.service');
const {
  assertTransition,
  NEXT_REFERENCE_SQL,
  recordStatusChange,
  RESERVATION_SELECT,
  formatReservation,
} = require('../services/reservation.service');

const MAX_ATTEMPTS = 3;
const LOCK_NAMESPACE = 4201; // fixed number identifying "reservation booking" advisory locks

const SLOT_GONE = (time) =>
  new AppError(409, `${time} is no longer available. Your date and party size have been kept. Choose another time.`, [
    { field: 'time', message: 'No longer available' },
  ]);

// The requested seating area must exist at the branch (NULL / empty = no preference)
async function checkArea(db, branchId, area) {
  if (!area) return null;
  const areas = await listAreas(branchId, db);
  if (!areas.includes(area)) {
    throw new AppError(400, `${area} is not a seating area at this restaurant`, [{ field: 'seatingArea', message: 'Choose one of the listed areas' }]);
  }
  return area;
}

const AREA_GONE = (time, area) =>
  new AppError(409, `No tables are left in ${area} at ${time}. Choose another area or time.`, [{ field: 'seatingArea', message: 'Fully booked' }]);

async function loadReservation(db, whereSql, params) {
  const { rows } = await db.query(`${RESERVATION_SELECT} WHERE ${whereSql}`, params);
  return rows[0] || null;
}

// Runs fn in a transaction, retrying when a simultaneous booking took the table (23P01)
async function withBookingRetry(time, fn) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await withTransaction(fn);
    } catch (err) {
      if (err.code === '23P01') {
        if (attempt < MAX_ATTEMPTS) continue;
        throw SLOT_GONE(time);
      }
      throw err;
    }
  }
}

// POST /api/reservations   (FR-05, FR-06, US-06)
// Auto-confirm branches: a table is committed immediately.
// Staff-approval branches: saved as Pending without a table (capacity stays open until staff confirm),
// but only if a suitable table is free right now.
async function createReservation(req, res) {
  const body = req.validated.body;
  const customerId = req.user.id;
  const idempotencyKey = body.idempotencyKey || req.get('Idempotency-Key') || null;

  // Repeat of a request we already processed? Return the original booking.
  if (idempotencyKey) {
    const existing = await loadReservation({ query }, 'r.customer_id = $1 AND r.idempotency_key = $2', [customerId, idempotencyKey]);
    if (existing) return res.status(200).json({ reservation: formatReservation(existing), duplicate: true });
  }

  try {
    const reservation = await withBookingRetry(body.time, async (db) => {
      // Queue bookings for the same branch one at a time (released at COMMIT/ROLLBACK)
      await db.query('SELECT pg_advisory_xact_lock($1, $2)', [LOCK_NAMESPACE, body.branchId]);

      const branch = await getBookableBranch(body.branchId, db);
      checkBookingRules(branch, body.date, body.partySize);
      const s = await resolveSlot(db, branch, body.date, body.time);
      const area = await checkArea(db, branch.id, body.seatingArea);

      // Re-check availability on the server (AC-06.3), in the chosen seating area if there is one
      const table = await findFreeTable(db, branch.id, s.start_time, s.occupied_until, body.partySize, null, area);
      if (!table) throw area ? AREA_GONE(body.time, area) : SLOT_GONE(body.time);

      const status = branch.auto_confirm ? 'confirmed' : 'pending';
      const { rows } = await db.query(
        `INSERT INTO reservations
           (reference, customer_id, branch_id, table_id, party_size, start_time, end_time,
            occupied_until, status, special_request, idempotency_key, seating_area)
         VALUES (${NEXT_REFERENCE_SQL}, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id, reference, customer_id`,
        [customerId, branch.id, status === 'confirmed' ? table.id : null, body.partySize, s.start_time, s.end_time,
         s.occupied_until, status, body.specialRequest || null, idempotencyKey, area]
      );
      const inserted = rows[0];

      await recordStatusChange(db, { reservation: inserted, fromStatus: null, toStatus: status, actorId: customerId });
      await logAudit({
        actorId: customerId, action: 'reservation.create', entityType: 'reservation', entityId: inserted.id,
        details: { reference: inserted.reference, from: null, to: status, table: status === 'confirmed' ? table.label : null }, ip: req.ip,
      }, db);

      return loadReservation(db, 'r.id = $1', [inserted.id]);
    });
    return res.status(201).json({ reservation: formatReservation(reservation) });
  } catch (err) {
    // The same request arrived twice at the same moment
    if (err.code === '23505' && idempotencyKey) {
      const existing = await loadReservation({ query }, 'r.customer_id = $1 AND r.idempotency_key = $2', [customerId, idempotencyKey]);
      if (existing) return res.status(200).json({ reservation: formatReservation(existing), duplicate: true });
    }
    throw err;
  }
}

// PATCH /api/reservations/my/:reference  — customer edits date, time, party size or note
// Allowed for Pending/Confirmed bookings before the cancellation cut-off. Same validation as a new booking.
async function editMyReservation(req, res) {
  const { reference } = req.validated.params;
  const body = req.validated.body;

  const reservation = await withBookingRetry(body.time, async (db) => {
    const { rows } = await db.query(
      `SELECT r.id, r.reference, r.customer_id, r.branch_id, r.status, r.start_time, r.table_id, r.seating_area, b.cancellation_cutoff_hours
         FROM reservations r JOIN branches b ON b.id = r.branch_id
        WHERE r.reference = $1 AND r.customer_id = $2 FOR UPDATE OF r`,
      [reference, req.user.id]
    );
    const r = rows[0];
    if (!r) throw new AppError(404, 'Reservation not found');
    if (!['pending', 'confirmed'].includes(r.status)) throw new AppError(409, 'Only pending or confirmed bookings can be changed');
    const cutoff = new Date(new Date(r.start_time).getTime() - r.cancellation_cutoff_hours * 3600 * 1000);
    if (new Date() > cutoff) throw new AppError(400, `Changes close ${r.cancellation_cutoff_hours} hour(s) before the booking. Please call the restaurant.`);

    await db.query('SELECT pg_advisory_xact_lock($1, $2)', [LOCK_NAMESPACE, r.branch_id]);
    const branch = await getBookableBranch(r.branch_id, db);
    checkBookingRules(branch, body.date, body.partySize);
    const s = await resolveSlot(db, branch, body.date, body.time);
    // seatingArea in the request replaces the old choice; leaving it out keeps it
    const area = body.seatingArea !== undefined ? await checkArea(db, branch.id, body.seatingArea) : r.seating_area;

    const table = await findFreeTable(db, branch.id, s.start_time, s.occupied_until, body.partySize, r.id, area);
    if (!table) throw area ? AREA_GONE(body.time, area) : SLOT_GONE(body.time);

    // Auto-confirm branches keep the booking confirmed on a (possibly new) table.
    // Staff-approval branches send the changed request back to Pending for review.
    const newStatus = branch.auto_confirm ? 'confirmed' : 'pending';
    await db.query(
      `UPDATE reservations
          SET start_time = $2, end_time = $3, occupied_until = $4, party_size = $5, table_id = $6, status = $7,
              special_request = CASE WHEN $8::boolean THEN $9 ELSE special_request END, status_reason = NULL,
              seating_area = $10
        WHERE id = $1`,
      [r.id, s.start_time, s.end_time, s.occupied_until, body.partySize, newStatus === 'confirmed' ? table.id : null, newStatus,
       body.specialRequest !== undefined, body.specialRequest ?? null, area]
    );
    await recordStatusChange(db, {
      reservation: r, fromStatus: r.status, toStatus: newStatus, actorId: req.user.id,
      note: newStatus === 'pending' ? 'Changes sent to the restaurant for approval.' : 'Your changes are confirmed.',
    });
    await logAudit({
      actorId: req.user.id, action: 'reservation.edit', entityType: 'reservation', entityId: r.id,
      details: { reference: r.reference, from: r.status, to: newStatus, date: body.date, time: body.time, partySize: body.partySize }, ip: req.ip,
    }, db);
    return loadReservation(db, 'r.id = $1', [r.id]);
  });

  res.json({ reservation: formatReservation(reservation) });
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

    await db.query(`UPDATE reservations SET status = 'cancelled', status_reason = $2 WHERE id = $1`, [r.id, reason || 'Cancelled by customer']);
    await recordStatusChange(db, { reservation: r, fromStatus: r.status, toStatus: 'cancelled', actorId: req.user.id, reason });
    await logAudit({
      actorId: req.user.id, action: 'reservation.cancel', entityType: 'reservation', entityId: r.id,
      details: { reference: r.reference, from: r.status, to: 'cancelled' }, ip: req.ip,
    }, db);

    return loadReservation(db, 'r.id = $1', [r.id]);
  });

  res.json({ reservation: formatReservation(result) });
}

// ---------- Notifications (FR-13, US-15) ----------

async function listNotifications(req, res) {
  const { rows } = await query(
    `SELECT n.id, n.title, n.message, n.is_read, n.created_at, r.reference
       FROM notifications n LEFT JOIN reservations r ON r.id = n.reservation_id
      WHERE n.user_id = $1
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT 50`,
    [req.user.id]
  );
  res.json({
    unread: rows.filter((n) => !n.is_read).length,
    data: rows.map((n) => ({ id: n.id, title: n.title, message: n.message, isRead: n.is_read, reference: n.reference, createdAt: n.created_at })),
  });
}

async function markNotificationRead(req, res) {
  const { rowCount } = await query('UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2', [req.validated.params.id, req.user.id]);
  if (!rowCount) throw new AppError(404, 'Notification not found');
  res.json({ message: 'Marked as read' });
}

async function markAllNotificationsRead(req, res) {
  await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND NOT is_read', [req.user.id]);
  res.json({ message: 'All notifications marked as read' });
}

module.exports = {
  createReservation,
  editMyReservation,
  listMyReservations,
  getMyReservation,
  cancelMyReservation,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};