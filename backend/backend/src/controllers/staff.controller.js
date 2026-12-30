const { query, withTransaction } = require('../db/pool');
const AppError = require('../utils/AppError');
const { logAudit } = require('../services/audit.service');
const { listFreeTables } = require('../services/availability.service');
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

// Service periods (e.g. Lunch, Dinner) that run on a date
async function servicesOn(branchId, date) {
  const { rows } = await query(
    `SELECT name, to_char(open_time, 'HH24:MI') AS open, to_char(close_time, 'HH24:MI') AS close
       FROM branch_hours WHERE branch_id = $1 AND day_of_week = EXTRACT(DOW FROM $2::date)
      ORDER BY open_time`,
    [branchId, date]
  );
  return rows;
}

// GET /api/staff/branches  — branches this user may work with (for the branch picker)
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

// GET /api/staff/branches/:branchId/reservations?date=&service=&status=&search=   (FR-09, US-09)
async function listBranchReservations(req, res) {
  const { branchId } = req.validated.params;
  const { status, search, service, upcoming } = req.validated.query;
  const date = req.validated.query.date || (await branchToday(branchId));

  // ?upcoming=1 lists bookings from today onwards (any date); otherwise one service date
  const params = [branchId, upcoming ? await branchToday(branchId) : date];
  const where = ['x.branch_id = $1', upcoming ? 'x.local_date >= $2' : 'x.local_date = $2'];
  if (status) { params.push(status); where.push(`x.status = $${params.length}`); }
  if (service) { params.push(service); where.push(`x.service = $${params.length}`); }
  if (search) {
    params.push(`%${search}%`);
    const n = params.length;
    where.push(`(x.reference ILIKE $${n} OR x.customer_name ILIKE $${n} OR x.customer_email ILIKE $${n} OR x.customer_phone ILIKE $${n})`);
  }

  const { rows } = await query(
    `SELECT * FROM (${RESERVATION_SELECT}) x WHERE ${where.join(' AND ')} ORDER BY x.start_time, x.reference${upcoming ? ' LIMIT 200' : ''}`,
    params
  );

  // Counts for the whole service day (ignoring the status/search filters)
  const all = await query(
    `SELECT x.status, count(*)::int AS n FROM (${RESERVATION_SELECT}) x
      WHERE x.branch_id = $1 AND x.local_date = $2 ${service ? 'AND x.service = $3' : ''} GROUP BY x.status`,
    service ? [branchId, date, service] : [branchId, date]
  );
  const counts = {};
  for (const s of Object.keys(STATUS_LABEL)) counts[s] = 0;
  all.rows.forEach((r) => { counts[r.status] = r.n; });

  res.json({
    date,
    upcoming: Boolean(upcoming),
    services: await servicesOn(branchId, date),
    counts,
    data: rows.map((r) => formatReservation(r, { includeCustomer: true })),
  });
}

// GET /api/staff/branches/:branchId/reservations/:reference  — details, history and tables free for it
async function getBranchReservation(req, res) {
  const { branchId, reference } = req.validated.params;
  const { rows } = await query(`${RESERVATION_SELECT} WHERE r.reference = $1 AND r.branch_id = $2`, [reference, branchId]);
  // Booking at another branch -> 404, so staff cannot see other restaurants' records
  const r = rows[0];
  if (!r) throw new AppError(404, 'Reservation not found');

  const history = await query(
    `SELECT h.from_status, h.to_status, h.reason, h.created_at, u.full_name AS actor_name, u.role AS actor_role
       FROM reservation_status_history h LEFT JOIN users u ON u.id = h.actor_id
      WHERE h.reservation_id = $1 ORDER BY h.created_at, h.id`,
    [r.id]
  );

  const freeTables = ['pending', 'confirmed', 'seated'].includes(r.status)
    ? await listFreeTables({ query }, branchId, r.start_time, r.occupied_until, r.party_size, r.id)
    : [];

  res.json({
    reservation: formatReservation(r, { includeCustomer: true }),
    freeTables: freeTables.map((t) => ({ id: t.id, label: t.label, capacity: t.capacity, area: t.area })),
    history: history.rows.map((h) => ({
      from: h.from_status, to: h.to_status, reason: h.reason, at: h.created_at,
      by: h.actor_name ? `${h.actor_name} (${h.actor_role})` : null,
    })),
  });
}

// Checks a table belongs to the branch, is active and fits the party
async function checkTable(db, branchId, tableId, partySize) {
  const { rows } = await db.query(
    'SELECT id, label, capacity FROM dining_tables WHERE id = $1 AND branch_id = $2 AND is_active',
    [tableId, branchId]
  );
  const t = rows[0];
  if (!t) throw new AppError(404, 'Table not found at this branch');
  if (t.capacity < partySize) throw new AppError(400, `Table ${t.label} seats ${t.capacity}, but the party is ${partySize}`);
  return t;
}

// PATCH /api/staff/branches/:branchId/reservations/:reference/status   (FR-09, US-10, report 8.11)
// Confirming assigns a table (chosen by staff, or the smallest free one). Availability is re-checked here.
async function updateReservationStatus(req, res) {
  const { branchId, reference } = req.validated.params;
  const { status: toStatus, reason, tableId } = req.validated.body;

  try {
    const updated = await withTransaction(async (db) => {
      const { rows } = await db.query(
        `SELECT r.id, r.reference, r.customer_id, r.status, r.table_id, r.party_size, r.start_time, r.end_time, r.occupied_until, r.seating_area,
                b.no_show_grace_minutes, now() AS now
           FROM reservations r JOIN branches b ON b.id = r.branch_id
          WHERE r.reference = $1 AND r.branch_id = $2
          FOR UPDATE OF r`,
        [reference, branchId]
      );
      const r = rows[0];
      if (!r) throw new AppError(404, 'Reservation not found');

      assertTransition(r.status, toStatus);

      const now = new Date(r.now);
      const start = new Date(r.start_time);
      const end = new Date(r.end_time);
      const minutesToStart = (start - now) / 60000;

      if (toStatus === 'seated' && (minutesToStart > 60 || now > end)) {
        throw new AppError(400, 'Guests can be seated from 1 hour before the booking until it ends');
      }
      if (toStatus === 'no_show' && minutesToStart > -r.no_show_grace_minutes) {
        throw new AppError(400, `A no-show can be recorded ${r.no_show_grace_minutes} minutes after the booking time`);
      }

      let newTableId = r.table_id;
      if (toStatus === 'confirmed') {
        if (now > end) throw new AppError(400, 'This booking time has already passed');
        if (tableId) {
          newTableId = (await checkTable(db, branchId, tableId, r.party_size)).id;
        } else {
          const free = await listFreeTables(db, branchId, r.start_time, r.occupied_until, r.party_size, r.id);
          if (!free.length) throw new AppError(409, 'No suitable table is free at this time. Reject the request or ask the guest to choose another time.');
          // Prefer the smallest free table in the area the guest asked for, else the smallest anywhere
          newTableId = (free.find((t) => t.area === r.seating_area) || free[0]).id;
        }
      }
      // Rejected and cancelled bookings release their table
      if (['rejected', 'cancelled'].includes(toStatus)) newTableId = null;

      // The no_table_overlap constraint is the final guard (-> 23P01 if the table was just taken)
      await db.query(
        `UPDATE reservations SET status = $2, table_id = $3, status_reason = COALESCE($4, status_reason) WHERE id = $1`,
        [r.id, toStatus, newTableId, reason || null]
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
  } catch (err) {
    if (err.code === '23P01') throw new AppError(409, 'That table was just taken for this time. Choose another table.');
    throw err;
  }
}

// PATCH /api/staff/branches/:branchId/reservations/:reference/table  — move a confirmed/seated booking
async function reassignTable(req, res) {
  const { branchId, reference } = req.validated.params;
  const { tableId } = req.validated.body;

  try {
    const updated = await withTransaction(async (db) => {
      const { rows } = await db.query(
        `SELECT r.id, r.reference, r.status, r.party_size, t.label AS old_label
           FROM reservations r LEFT JOIN dining_tables t ON t.id = r.table_id
          WHERE r.reference = $1 AND r.branch_id = $2 FOR UPDATE OF r`,
        [reference, branchId]
      );
      const r = rows[0];
      if (!r) throw new AppError(404, 'Reservation not found');
      if (r.status === 'pending') throw new AppError(409, 'Assign a table when confirming the request');
      if (!['confirmed', 'seated'].includes(r.status)) throw new AppError(409, `A ${STATUS_LABEL[r.status]} booking cannot be moved`);

      const table = await checkTable(db, branchId, tableId, r.party_size);
      await db.query('UPDATE reservations SET table_id = $2 WHERE id = $1', [r.id, table.id]);
      await logAudit({
        actorId: req.user.id, action: 'reservation.table_changed', entityType: 'reservation', entityId: r.id,
        details: { reference: r.reference, from: r.old_label, to: table.label }, ip: req.ip,
      }, db);
      const out = await db.query(`${RESERVATION_SELECT} WHERE r.id = $1`, [r.id]);
      return out.rows[0];
    });
    res.json({ reservation: formatReservation(updated, { includeCustomer: true }) });
  } catch (err) {
    if (err.code === '23P01') throw new AppError(409, 'That table is already booked at this time');
    throw err;
  }
}

// GET /api/staff/branches/:branchId/tables/schedule?date=&service=  — tables with their committed bookings
async function tableSchedule(req, res) {
  const { branchId } = req.validated.params;
  const { service } = req.validated.query;
  const date = req.validated.query.date || (await branchToday(branchId));
  const services = await servicesOn(branchId, date);
  const window = service ? services.filter((s) => s.name === service) : services;

  const params = [branchId, date];
  if (service) params.push(service);
  const { rows } = await query(
    `SELECT x.* FROM (${RESERVATION_SELECT}) x
      WHERE x.branch_id = $1 AND x.local_date = $2 AND x.table_id IS NOT NULL
        AND x.status IN ('confirmed', 'seated', 'completed', 'no_show')
        ${service ? 'AND x.service = $3' : ''}
      ORDER BY x.start_time`,
    params
  );
  const tables = await query(
    'SELECT id, label, capacity, is_active FROM dining_tables WHERE branch_id = $1 ORDER BY label',
    [branchId]
  );

  res.json({
    date,
    services,
    window: window.length ? { open: window[0].open, close: window[window.length - 1].close } : null,
    tables: tables.rows.map((t) => ({
      id: t.id, label: t.label, capacity: t.capacity, isActive: t.is_active,
      bookings: rows.filter((r) => r.table_id === t.id).map((r) => formatReservation(r, { includeCustomer: true })),
    })),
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