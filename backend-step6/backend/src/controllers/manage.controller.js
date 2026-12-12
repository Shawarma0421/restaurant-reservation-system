const bcrypt = require('bcryptjs');
const { query, withTransaction } = require('../db/pool');
const AppError = require('../utils/AppError');
const { logAudit } = require('../services/audit.service');

const ACTIVE = `('pending', 'confirmed', 'seated')`;

// camelCase API field -> database column
const BRANCH_FIELDS = {
  name: 'name',
  address: 'address',
  city: 'city',
  phone: 'phone',
  autoConfirm: 'auto_confirm',
  slotIntervalMinutes: 'slot_interval_minutes',
  defaultDurationMinutes: 'default_duration_minutes',
  turnaroundBufferMinutes: 'turnaround_buffer_minutes',
  bookingWindowDays: 'booking_window_days',
  minNoticeMinutes: 'min_notice_minutes',
  maxPartySize: 'max_party_size',
  cancellationCutoffHours: 'cancellation_cutoff_hours',
  noShowGraceMinutes: 'no_show_grace_minutes',
};

function formatBranch(b) {
  const out = { id: b.id, restaurantId: b.restaurant_id, isActive: b.is_active };
  for (const [key, col] of Object.entries(BRANCH_FIELDS)) out[key] = b[col];
  return out;
}

// ---------------- Branch settings ----------------

// GET /api/manage/branches/:branchId  — full settings incl. hours
async function getSettings(req, res) {
  const { branchId } = req.validated.params;
  const { rows } = await query('SELECT * FROM branches WHERE id = $1', [branchId]);
  if (!rows[0]) throw new AppError(404, 'Branch not found');

  const hours = await query(
    `SELECT day_of_week, to_char(open_time, 'HH24:MI') AS open, to_char(close_time, 'HH24:MI') AS close
       FROM branch_hours WHERE branch_id = $1 ORDER BY day_of_week, open_time`,
    [branchId]
  );
  res.json({
    branch: formatBranch(rows[0]),
    hours: hours.rows.map((h) => ({ dayOfWeek: h.day_of_week, open: h.open, close: h.close })),
  });
}

// PATCH /api/manage/branches/:branchId   (FR-10, US-12)
// Rule changes apply to NEW bookings; existing bookings keep their times.
async function updateSettings(req, res) {
  const { branchId } = req.validated.params;
  const changes = req.validated.body;

  const sets = [];
  const params = [branchId];
  for (const [key, value] of Object.entries(changes)) {
    params.push(value);
    sets.push(`${BRANCH_FIELDS[key]} = $${params.length}`);
  }

  const { rows } = await query(`UPDATE branches SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, params);
  if (!rows[0]) throw new AppError(404, 'Branch not found');

  await logAudit({ actorId: req.user.id, action: 'branch.update', entityType: 'branch', entityId: branchId, details: changes, ip: req.ip });
  res.json({ branch: formatBranch(rows[0]) });
}

// PUT /api/manage/branches/:branchId/hours   (FR-10, US-11)
// Replaces the weekly hours. Existing bookings are NOT cancelled automatically:
// any upcoming booking now outside the hours is returned so staff can contact the customer (report 10.6).
async function replaceHours(req, res) {
  const { branchId } = req.validated.params;
  const { hours } = req.validated.body;

  const affected = await withTransaction(async (db) => {
    await db.query('DELETE FROM branch_hours WHERE branch_id = $1', [branchId]);
    for (const h of hours) {
      await db.query(
        'INSERT INTO branch_hours (branch_id, day_of_week, open_time, close_time) VALUES ($1, $2, $3, $4)',
        [branchId, h.dayOfWeek, h.open, h.close]
      );
    }

    const { rows } = await db.query(
      `SELECT r.reference, r.status, u.full_name AS customer,
              to_char(r.start_time AT TIME ZONE b.timezone, 'YYYY-MM-DD') AS date,
              to_char(r.start_time AT TIME ZONE b.timezone, 'HH24:MI') AS time
         FROM reservations r
         JOIN branches b ON b.id = r.branch_id
         JOIN users u ON u.id = r.customer_id
        WHERE r.branch_id = $1 AND r.status IN ('pending', 'confirmed') AND r.start_time > now()
          AND NOT EXISTS (
            SELECT 1 FROM branch_hours h
             WHERE h.branch_id = r.branch_id
               AND h.day_of_week = EXTRACT(DOW FROM (r.start_time AT TIME ZONE b.timezone))
               AND (r.start_time AT TIME ZONE b.timezone)::time >= h.open_time
               AND (r.end_time AT TIME ZONE b.timezone)
                   <= (r.start_time AT TIME ZONE b.timezone)::date + h.close_time
          )
        ORDER BY r.start_time`,
      [branchId]
    );

    await logAudit({
      actorId: req.user.id, action: 'branch.hours_update', entityType: 'branch', entityId: branchId,
      details: { periods: hours.length, affectedReservations: rows.map((r) => r.reference) }, ip: req.ip,
    }, db);
    return rows;
  });

  res.json({
    message: 'Opening hours updated',
    affectedReservations: affected,
    warning: affected.length
      ? `${affected.length} upcoming booking(s) are now outside opening hours. Please contact these customers.`
      : null,
  });
}

// ---------------- Tables (US-11) ----------------

// GET /api/manage/branches/:branchId/tables
async function listTables(req, res) {
  const { rows } = await query(
    `SELECT t.id, t.label, t.capacity, t.is_active,
            (SELECT count(*)::int FROM reservations r
              WHERE r.table_id = t.id AND r.status IN ${ACTIVE} AND r.end_time > now()) AS upcoming_bookings
       FROM dining_tables t WHERE t.branch_id = $1 ORDER BY t.label`,
    [req.validated.params.branchId]
  );
  res.json({
    data: rows.map((t) => ({ id: t.id, label: t.label, capacity: t.capacity, isActive: t.is_active, upcomingBookings: t.upcoming_bookings })),
  });
}

// POST /api/manage/branches/:branchId/tables
async function createTable(req, res) {
  const { branchId } = req.validated.params;
  const { label, capacity } = req.validated.body;
  const { rows } = await query(
    'INSERT INTO dining_tables (branch_id, label, capacity) VALUES ($1, $2, $3) RETURNING id, label, capacity, is_active',
    [branchId, label, capacity]
  ).catch((err) => {
    if (err.code === '23505') throw new AppError(409, `A table labelled "${label}" already exists`);
    throw err;
  });

  await logAudit({ actorId: req.user.id, action: 'table.create', entityType: 'table', entityId: rows[0].id, details: { branchId, label, capacity }, ip: req.ip });
  res.status(201).json({ table: { id: rows[0].id, label: rows[0].label, capacity: rows[0].capacity, isActive: rows[0].is_active } });
}

// PATCH /api/manage/branches/:branchId/tables/:tableId
// Prototype restriction (report 10.6): a table cannot be shrunk or deactivated while
// upcoming bookings depend on it. Staff must move those bookings first.
async function updateTable(req, res) {
  const { branchId, tableId } = req.validated.params;
  const changes = req.validated.body;

  const table = await withTransaction(async (db) => {
    const { rows } = await db.query(
      'SELECT * FROM dining_tables WHERE id = $1 AND branch_id = $2 FOR UPDATE',
      [tableId, branchId]
    );
    const t = rows[0];
    if (!t) throw new AppError(404, 'Table not found');

    const shrinking = changes.capacity !== undefined && changes.capacity < t.capacity;
    const deactivating = changes.isActive === false && t.is_active;

    if (shrinking || deactivating) {
      const blocked = await db.query(
        `SELECT reference, party_size FROM reservations
          WHERE table_id = $1 AND status IN ${ACTIVE} AND end_time > now()
            AND ($2::boolean OR party_size > $3)
          ORDER BY start_time`,
        [tableId, deactivating, changes.capacity ?? t.capacity]
      );
      if (blocked.rows.length) {
        throw new AppError(
          409,
          `${blocked.rows.length} upcoming booking(s) use this table. Move them to another table first.`,
          blocked.rows.map((b) => ({ field: 'reference', message: `${b.reference} (party of ${b.party_size})` }))
        );
      }
    }

    const upd = await db.query(
      `UPDATE dining_tables
          SET label = COALESCE($2, label), capacity = COALESCE($3, capacity), is_active = COALESCE($4, is_active)
        WHERE id = $1 RETURNING id, label, capacity, is_active`,
      [tableId, changes.label ?? null, changes.capacity ?? null, changes.isActive ?? null]
    ).catch((err) => {
      if (err.code === '23505') throw new AppError(409, `A table labelled "${changes.label}" already exists`);
      throw err;
    });

    await logAudit({ actorId: req.user.id, action: 'table.update', entityType: 'table', entityId: tableId, details: changes, ip: req.ip }, db);
    return upd.rows[0];
  });

  res.json({ table: { id: table.id, label: table.label, capacity: table.capacity, isActive: table.is_active } });
}

// ---------------- Reports (FR-12, US-13) ----------------

// GET /api/manage/branches/:branchId/reports?from=YYYY-MM-DD&to=YYYY-MM-DD  (default: last 30 days)
async function getReport(req, res) {
  const { branchId } = req.validated.params;

  const base = await query(
    `SELECT timezone, to_char(now() AT TIME ZONE timezone, 'YYYY-MM-DD') AS today FROM branches WHERE id = $1`,
    [branchId]
  );
  if (!base.rows[0]) throw new AppError(404, 'Branch not found');
  const { today } = base.rows[0];

  const to = req.validated.query.to || today;
  const from = req.validated.query.from || new Date(Date.parse(`${to}T00:00:00Z`) - 29 * 86400000).toISOString().slice(0, 10);
  if ((Date.parse(to) - Date.parse(from)) / 86400000 > 366) throw new AppError(400, 'Report period cannot exceed one year');

  const params = [branchId, from, to];
  const inRange = `r.branch_id = $1 AND (r.start_time AT TIME ZONE b.timezone)::date BETWEEN $2::date AND $3::date`;

  // Bookings and guests per status
  const byStatus = await query(
    `SELECT r.status, count(*)::int AS bookings, sum(r.party_size)::int AS guests
       FROM reservations r JOIN branches b ON b.id = r.branch_id
      WHERE ${inRange} GROUP BY r.status`,
    params
  );
  const statuses = { pending: 0, confirmed: 0, rejected: 0, cancelled: 0, seated: 0, completed: 0, no_show: 0 };
  let total = 0;
  let guestsServed = 0;
  for (const row of byStatus.rows) {
    statuses[row.status] = row.bookings;
    total += row.bookings;
    if (['confirmed', 'seated', 'completed'].includes(row.status)) guestsServed += row.guests;
  }

  // Bookings per day
  const byDay = await query(
    `SELECT to_char(d, 'YYYY-MM-DD') AS date,
            count(r.id)::int AS total,
            count(r.id) FILTER (WHERE r.status IN ('confirmed', 'seated', 'completed'))::int AS honoured,
            count(r.id) FILTER (WHERE r.status = 'cancelled')::int AS cancelled,
            count(r.id) FILTER (WHERE r.status = 'no_show')::int AS no_show
       FROM generate_series($2::date, $3::date, interval '1 day') AS d
       JOIN branches b ON b.id = $1
       LEFT JOIN reservations r
              ON r.branch_id = $1 AND (r.start_time AT TIME ZONE b.timezone)::date = d::date
      GROUP BY d ORDER BY d`,
    params
  );

  // Peak booking hours (excluding rejected/cancelled)
  const peak = await query(
    `SELECT EXTRACT(HOUR FROM r.start_time AT TIME ZONE b.timezone)::int AS hour,
            count(*)::int AS bookings, sum(r.party_size)::int AS guests
       FROM reservations r JOIN branches b ON b.id = r.branch_id
      WHERE ${inRange} AND r.status NOT IN ('rejected', 'cancelled')
      GROUP BY 1 ORDER BY bookings DESC, hour LIMIT 5`,
    params
  );

  // Table utilisation = booked table-minutes / open table-minutes
  const util = await query(
    `WITH open_minutes AS (
       SELECT COALESCE(sum(EXTRACT(EPOCH FROM (h.close_time - h.open_time)) / 60), 0) AS minutes
         FROM generate_series($2::date, $3::date, interval '1 day') AS d
         JOIN branch_hours h ON h.branch_id = $1 AND h.day_of_week = EXTRACT(DOW FROM d)
     ),
     tables AS (SELECT count(*) AS n FROM dining_tables WHERE branch_id = $1 AND is_active),
     booked AS (
       SELECT COALESCE(sum(EXTRACT(EPOCH FROM (r.end_time - r.start_time)) / 60), 0) AS minutes
         FROM reservations r JOIN branches b ON b.id = r.branch_id
        WHERE ${inRange} AND r.status IN ('confirmed', 'seated', 'completed')
     )
     SELECT booked.minutes AS booked, open_minutes.minutes * tables.n AS available
       FROM booked, open_minutes, tables`,
    params
  );
  const { booked, available } = util.rows[0];
  const pct = (n, d) => (d > 0 ? Math.round((n / d) * 1000) / 10 : 0);

  res.json({
    branchId,
    period: { from, to },
    totals: {
      bookings: total,
      guestsServed,
      cancellationRate: pct(statuses.cancelled, total),
      noShowRate: pct(statuses.no_show, statuses.no_show + statuses.completed + statuses.seated + statuses.confirmed),
      tableUtilisation: pct(Number(booked), Number(available)),
    },
    byStatus: statuses,
    byDay: byDay.rows,
    peakHours: peak.rows.map((p) => ({ hour: `${String(p.hour).padStart(2, '0')}:00`, bookings: p.bookings, guests: p.guests })),
  });
}

// ---------------- Branch staff (report 2.4: managers manage their branch staff) ----------------

// GET /api/manage/branches/:branchId/staff
async function listStaff(req, res) {
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.is_active, bs.assigned_at
       FROM branch_staff bs JOIN users u ON u.id = bs.user_id
      WHERE bs.branch_id = $1 ORDER BY u.role DESC, u.full_name`,
    [req.validated.params.branchId]
  );
  res.json({
    data: rows.map((u) => ({
      id: u.id, fullName: u.full_name, email: u.email, phone: u.phone, role: u.role, isActive: u.is_active, assignedAt: u.assigned_at,
    })),
  });
}

// POST /api/manage/branches/:branchId/staff  — creates a STAFF account assigned to this branch
async function createStaff(req, res) {
  const { branchId } = req.validated.params;
  const { fullName, email, phone, password } = req.validated.body;
  const hash = await bcrypt.hash(password, 10);

  const user = await withTransaction(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, 'staff') RETURNING id, full_name, email, phone, role, is_active`,
      [fullName, email, phone || null, hash]
    ).catch((err) => {
      if (err.code === '23505') throw new AppError(409, 'An account with this email already exists');
      throw err;
    });
    await db.query('INSERT INTO branch_staff (user_id, branch_id) VALUES ($1, $2)', [rows[0].id, branchId]);
    await logAudit({
      actorId: req.user.id, action: 'staff.create', entityType: 'user', entityId: rows[0].id,
      details: { branchId, email }, ip: req.ip,
    }, db);
    return rows[0];
  });

  res.status(201).json({
    user: { id: user.id, fullName: user.full_name, email: user.email, phone: user.phone, role: user.role, isActive: user.is_active },
  });
}

// DELETE /api/manage/branches/:branchId/staff/:userId  — removes the user from this branch (account is kept)
async function removeStaff(req, res) {
  const { branchId, userId } = req.validated.params;
  if (userId === req.user.id) throw new AppError(400, 'You cannot remove yourself from the branch');

  const { rows } = await query(
    `SELECT u.role FROM branch_staff bs JOIN users u ON u.id = bs.user_id WHERE bs.branch_id = $1 AND bs.user_id = $2`,
    [branchId, userId]
  );
  if (!rows[0]) throw new AppError(404, 'This person is not assigned to the branch');
  if (rows[0].role === 'manager' && req.user.role !== 'admin') {
    throw new AppError(403, 'Only an administrator can remove a manager');
  }

  await query('DELETE FROM branch_staff WHERE branch_id = $1 AND user_id = $2', [branchId, userId]);
  await logAudit({ actorId: req.user.id, action: 'staff.remove', entityType: 'user', entityId: userId, details: { branchId }, ip: req.ip });
  res.json({ message: 'Removed from branch' });
}

module.exports = {
  getSettings,
  updateSettings,
  replaceHours,
  listTables,
  createTable,
  updateTable,
  getReport,
  listStaff,
  createStaff,
  removeStaff,
};
