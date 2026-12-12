const { query, withTransaction } = require('../db/pool');
const AppError = require('../utils/AppError');
const { logAudit } = require('../services/audit.service');
const {
  STATUS_LABEL,
  assertTransition,
  recordStatusChange,
  RESERVATION_SELECT,
  formatReservation,
} = require('../services/reservation.service');

// Today's date at the branch (YYYY-MM-DD), used when no ?date= is given
async function branchToday(branchId) {
  const { rows } = await query(
    `SELECT to_char(now() AT TIME ZONE timezone, 'YYYY-MM-DD') AS today FROM branches WHERE id = $1`,
    [branchId]
  );
  if (!rows[0]) throw new AppError(404, 'Branch not found');
  return rows[0].today;
}

// GET /api/staff/branches  — branches this user may manage (for the branch picker)
async function myBranches(req, res) {
  const isAdmin = req.user.role === 'admin';
  const { rows } = await query(
    `SELECT b.id, b.name, b.city, r.id AS restaurant_id, r.name AS restaurant_name
       FROM branches b JOIN restaurants r ON r.id = b.restaurant_id
      WHERE ($1::boolean OR b.id = ANY($2::int[]))
      ORDER BY r.name, b.name`,
    [isAdmin, req.user.branchIds]
  );
  res.json({
    data: rows.map((b) => ({ id: b.id, name: b.name, city: b.city, restaurant: { id: b.restaurant_id, name: b.restaurant_name } })),
  });
}

// GET /api/staff/branches/:branchId/reservations?date=&status=&search=   (FR-09, US-09)
async function listBranchReservations(req, res) {
  const { branchId } = req.validated.params;
  const { status, search } = req.validated.query;
  const date = req.validated.query.date || (await branchToday(branchId));

  const where = [
    'r.branch_id = $1',
    `(r.start_time AT TIME ZONE b.timezone)::date = $2::date`,
  ];
  const params = [branchId, date];

  if (status) {
    params.push(status);
    where.push(`r.status = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const n = params.length;
    where.push(`(r.reference ILIKE $${n} OR u.full_name ILIKE $${n} OR u.email ILIKE $${n} OR u.phone ILIKE $${n})`);
  }

  const { rows } = await query(
    `${RESERVATION_SELECT} WHERE ${where.join(' AND ')} ORDER BY r.start_time, t.label`,
    params
  );

  const counts = {};
  for (const s of Object.keys(STATUS_LABEL)) counts[s] = 0;
  rows.forEach((r) => { counts[r.status] += 1; });

  res.json({
    date,
    counts,
    totalGuests: rows.filter((r) => ['confirmed', 'seated', 'completed'].includes(r.status)).reduce((sum, r) => sum + r.party_size, 0),
    data: rows.map((r) => formatReservation(r, { includeCustomer: true })),
  });
}

// GET /api/staff/branches/:branchId/reservations/:reference
async function getBranchReservation(req, res) {
  const { branchId, reference } = req.validated.params;
  const { rows } = await query(`${RESERVATION_SELECT} WHERE r.reference = $1 AND r.branch_id = $2`, [reference, branchId]);
  // Booking at another branch -> 404, so staff cannot see other restaurants' records
  if (!rows[0]) throw new AppError(404, 'Reservation not found');

  const history = await query(
    `SELECT h.from_status, h.to_status, h.reason, h.created_at, u.full_name AS actor_name, u.role AS actor_role
       FROM reservation_status_history h LEFT JOIN users u ON u.id = h.actor_id
      WHERE h.reservation_id = $1 ORDER BY h.created_at, h.id`,
    [rows[0].id]
  );

  res.json({
    reservation: formatReservation(rows[0], { includeCustomer: true }),
    history: history.rows.map((h) => ({
      from: h.from_status, to: h.to_status, reason: h.reason, at: h.created_at,
      by: h.actor_name ? `${h.actor_name} (${h.actor_role})` : null,
    })),
  });
}

// PATCH /api/staff/branches/:branchId/reservations/:reference/status   (FR-09, US-10, report 8.11)
async function updateReservationStatus(req, res) {
  const { branchId, reference } = req.validated.params;
  const { status: toStatus, reason } = req.validated.body;

  const updated = await withTransaction(async (db) => {
    // Lock the booking so two staff members cannot change it at the same time
    const { rows } = await db.query(
      `SELECT r.id, r.reference, r.customer_id, r.status, r.table_id, r.start_time, r.end_time,
              b.no_show_grace_minutes, now() AS now
         FROM reservations r JOIN branches b ON b.id = r.branch_id
        WHERE r.reference = $1 AND r.branch_id = $2
        FOR UPDATE OF r`,
      [reference, branchId]
    );
    const r = rows[0];
    if (!r) throw new AppError(404, 'Reservation not found');

    assertTransition(r.status, toStatus);

    // Time-based rules
    const now = new Date(r.now);
    const start = new Date(r.start_time);
    const end = new Date(r.end_time);
    const minutesToStart = (start - now) / 60000;

    if (toStatus === 'seated' && (minutesToStart > 60 || now > end)) {
      throw new AppError(400, 'Guests can only be seated from 1 hour before the booking until it ends');
    }
    if (toStatus === 'no_show' && minutesToStart > -r.no_show_grace_minutes) {
      throw new AppError(400, `A no-show can only be recorded ${r.no_show_grace_minutes} minutes after the booking time`);
    }
    if (toStatus === 'confirmed' && now > end) {
      throw new AppError(400, 'This booking time has already passed');
    }
    if (toStatus === 'confirmed' && !r.table_id) {
      throw new AppError(409, 'Assign a table before confirming this booking');
    }

    await db.query(
      `UPDATE reservations SET status = $2, status_reason = COALESCE($3, status_reason) WHERE id = $1`,
      [r.id, toStatus, reason || null]
    );
    await recordStatusChange(db, { reservation: r, fromStatus: r.status, toStatus, actorId: req.user.id, reason });
    await logAudit({
      actorId: req.user.id, action: `reservation.${toStatus}`, entityType: 'reservation', entityId: r.id,
      details: { reference: r.reference, from: r.status, to: toStatus, reason: reason || null }, ip: req.ip,
    }, db);

    const out = await db.query(`${RESERVATION_SELECT} WHERE r.id = $1`, [r.id]);
    return out.rows[0];
  });

  res.json({ reservation: formatReservation(updated, { includeCustomer: true }) });
}

// PATCH /api/staff/branches/:branchId/reservations/:reference/table  — move a booking to another table
async function reassignTable(req, res) {
  const { branchId, reference } = req.validated.params;
  const { tableId } = req.validated.body;

  const updated = await withTransaction(async (db) => {
    const { rows } = await db.query(
      `SELECT r.id, r.reference, r.status, r.party_size, r.table_id, t.label AS old_label
         FROM reservations r LEFT JOIN dining_tables t ON t.id = r.table_id
        WHERE r.reference = $1 AND r.branch_id = $2
        FOR UPDATE OF r`,
      [reference, branchId]
    );
    const r = rows[0];
    if (!r) throw new AppError(404, 'Reservation not found');
    if (!['pending', 'confirmed', 'seated'].includes(r.status)) {
      throw new AppError(409, `A ${STATUS_LABEL[r.status]} booking cannot be moved`);
    }

    const tbl = await db.query(
      'SELECT id, label, capacity FROM dining_tables WHERE id = $1 AND branch_id = $2 AND is_active',
      [tableId, branchId]
    );
    const table = tbl.rows[0];
    if (!table) throw new AppError(404, 'Table not found at this branch');
    if (table.capacity < r.party_size) {
      throw new AppError(400, `Table ${table.label} seats ${table.capacity}, but the party is ${r.party_size}`);
    }

    // The no_table_overlap constraint rejects the move if the table is taken (-> 409)
    await db.query('UPDATE reservations SET table_id = $2 WHERE id = $1', [r.id, table.id]);
    await logAudit({
      actorId: req.user.id, action: 'reservation.table_changed', entityType: 'reservation', entityId: r.id,
      details: { reference: r.reference, from: r.old_label, to: table.label }, ip: req.ip,
    }, db);

    const out = await db.query(`${RESERVATION_SELECT} WHERE r.id = $1`, [r.id]);
    return out.rows[0];
  });

  res.json({ reservation: formatReservation(updated, { includeCustomer: true }) });
}

// GET /api/staff/branches/:branchId/tables/schedule?date=  — each table with its bookings that day
async function tableSchedule(req, res) {
  const { branchId } = req.validated.params;
  const date = req.validated.query.date || (await branchToday(branchId));

  const { rows } = await query(
    `SELECT t.id, t.label, t.capacity, t.is_active,
            COALESCE(json_agg(json_build_object(
              'reference', r.reference,
              'status', r.status,
              'time', to_char(r.start_time AT TIME ZONE b.timezone, 'HH24:MI'),
              'endTime', to_char(r.end_time AT TIME ZONE b.timezone, 'HH24:MI'),
              'partySize', r.party_size,
              'customer', u.full_name
            ) ORDER BY r.start_time) FILTER (WHERE r.id IS NOT NULL), '[]') AS bookings
       FROM dining_tables t
       JOIN branches b ON b.id = t.branch_id
       LEFT JOIN reservations r
              ON r.table_id = t.id
             AND r.status IN ('pending', 'confirmed', 'seated', 'completed')
             AND (r.start_time AT TIME ZONE b.timezone)::date = $2::date
       LEFT JOIN users u ON u.id = r.customer_id
      WHERE t.branch_id = $1
      GROUP BY t.id
      ORDER BY t.label`,
    [branchId, date]
  );

  res.json({
    date,
    tables: rows.map((t) => ({ id: t.id, label: t.label, capacity: t.capacity, isActive: t.is_active, bookings: t.bookings })),
  });
}

module.exports = {
  myBranches,
  listBranchReservations,
  getBranchReservation,
  updateReservationStatus,
  reassignTable,
  tableSchedule,
};
