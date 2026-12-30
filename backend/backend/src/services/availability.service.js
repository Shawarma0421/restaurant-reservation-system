const { query } = require('../db/pool');
const AppError = require('../utils/AppError');

// Statuses that commit a table (must match the no_table_overlap constraint).
// Pending requests do NOT hold a table: capacity stays open until staff confirm.
const COMMITTED_STATUSES = ['confirmed', 'seated'];

// Loads an active branch of an active restaurant with its booking rules.
async function getBookableBranch(branchId, db = { query }) {
  const { rows } = await db.query(
    `SELECT b.*, r.name AS restaurant_name,
            to_char(now() AT TIME ZONE b.timezone, 'YYYY-MM-DD') AS today_local
       FROM branches b
       JOIN restaurants r ON r.id = b.restaurant_id
      WHERE b.id = $1 AND b.is_active AND r.status = 'active'`,
    [branchId]
  );
  if (!rows[0]) throw new AppError(404, 'Restaurant branch not found');
  return rows[0];
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Checks the date and party size against the branch's booking rules.
function checkBookingRules(branch, date, partySize) {
  const today = branch.today_local;
  const last = addDays(today, branch.booking_window_days);

  if (date < today) throw new AppError(400, 'Please choose today or a future date', [{ field: 'date', message: 'Date is in the past' }]);
  if (date > last) {
    throw new AppError(400, `Bookings open up to ${branch.booking_window_days} days in advance`, [
      { field: 'date', message: `Choose a date on or before ${last}` },
    ]);
  }
  if (partySize > branch.max_party_size) {
    throw new AppError(400, `Online bookings are for 1 to ${branch.max_party_size} guests`, [
      { field: 'partySize', message: `Enter between 1 and ${branch.max_party_size} guests` },
    ]);
  }
}

// SQL fragment: free active tables that fit the party for an interval ($tbl params supplied by caller)
// areaParam (optional): only tables in that seating area; NULL means any area
const FREE_TABLE_SQL = (branchParam, startParam, endParam, partyParam, excludeParam, areaParam) => `
  SELECT t.id, t.label, t.capacity, t.area
    FROM dining_tables t
   WHERE t.branch_id = ${branchParam} AND t.is_active AND t.capacity >= ${partyParam}
     ${areaParam ? `AND (${areaParam}::text IS NULL OR t.area = ${areaParam})` : ''}
     AND NOT EXISTS (
       SELECT 1 FROM reservations r
        WHERE r.table_id = t.id
          AND r.status IN ('confirmed', 'seated')
          ${excludeParam ? `AND (${excludeParam}::int IS NULL OR r.id <> ${excludeParam})` : ''}
          AND tstzrange(r.start_time, r.occupied_until, '[)') && tstzrange(${startParam}, ${endParam}, '[)')
     )`;

// Seating areas that have at least one active table at the branch
async function listAreas(branchId, db = { query }) {
  const { rows } = await db.query(
    'SELECT DISTINCT area FROM dining_tables WHERE branch_id = $1 AND is_active ORDER BY area',
    [branchId]
  );
  return rows.map((r) => r.area);
}

// Every bookable slot for the date (from the named service periods) with how many suitable tables are free,
// in total and per seating area. With `area`, a slot is available only if that area has a free table.
async function getAvailability(branchId, date, partySize, area = null) {
  const branch = await getBookableBranch(branchId);
  checkBookingRules(branch, date, partySize);
  const areas = await listAreas(branchId);

  const { rows } = await query(
    `WITH b AS (SELECT * FROM branches WHERE id = $1),
     periods AS (
       SELECT h.name, h.open_time, h.close_time FROM branch_hours h
        WHERE h.branch_id = $1 AND h.day_of_week = EXTRACT(DOW FROM $2::date)
     ),
     slots AS (
       SELECT p.name AS service, gs AS local_start,
              (gs AT TIME ZONE b.timezone) AS start_time,
              (gs AT TIME ZONE b.timezone) + make_interval(mins => b.default_duration_minutes) AS end_time,
              (gs AT TIME ZONE b.timezone)
                + make_interval(mins => b.default_duration_minutes + b.turnaround_buffer_minutes) AS occupied_until,
              b.min_notice_minutes
         FROM b, periods p,
              generate_series($2::date + p.open_time,
                              $2::date + p.close_time - make_interval(mins => b.default_duration_minutes),
                              make_interval(mins => b.slot_interval_minutes)) AS gs
     )
     SELECT s.service, to_char(s.local_start, 'HH24:MI') AS time, s.start_time, s.end_time,
            s.start_time >= now() + make_interval(mins => s.min_notice_minutes) AS bookable_time,
            (SELECT count(*)::int FROM (${FREE_TABLE_SQL('$1', 's.start_time', 's.occupied_until', '$3', null, '$4')}) ft) AS free_tables,
            (SELECT COALESCE(json_object_agg(fa.area, fa.n), '{}'::json)
               FROM (SELECT f.area, count(*)::int AS n
                       FROM (${FREE_TABLE_SQL('$1', 's.start_time', 's.occupied_until', '$3')}) f GROUP BY f.area) fa) AS by_area
       FROM slots s
      ORDER BY s.local_start`,
    [branchId, date, partySize, area]
  );

  return {
    branchId: branch.id,
    restaurantName: branch.restaurant_name,
    branchName: branch.name,
    date,
    partySize,
    durationMinutes: branch.default_duration_minutes,
    timezone: branch.timezone,
    confirmation: branch.auto_confirm ? 'automatic' : 'staff_approval',
    isOpen: rows.length > 0,
    areas,
    area,
    slots: rows.map((r) => ({
      service: r.service,
      time: r.time,
      startTime: r.start_time,
      endTime: r.end_time,
      available: r.bookable_time && r.free_tables > 0,
      tablesLeft: r.free_tables,
      tablesByArea: r.by_area,
      reason: !r.bookable_time ? 'too_soon' : r.free_tables === 0 ? 'fully_booked' : null,
    })),
  };
}

// Validates that date + time is a real slot inside a service period with enough notice.
// Returns { start_time, end_time, occupied_until }. Use inside a transaction.
async function resolveSlot(db, branch, date, time) {
  const { rows } = await db.query(
    `SELECT ($2::date + $3::time) AT TIME ZONE b.timezone AS start_time,
            (($2::date + $3::time) AT TIME ZONE b.timezone) + make_interval(mins => b.default_duration_minutes) AS end_time,
            (($2::date + $3::time) AT TIME ZONE b.timezone)
               + make_interval(mins => b.default_duration_minutes + b.turnaround_buffer_minutes) AS occupied_until,
            (($2::date + $3::time) AT TIME ZONE b.timezone) >= now() + make_interval(mins => b.min_notice_minutes) AS enough_notice,
            EXISTS (
              SELECT 1 FROM branch_hours h
               WHERE h.branch_id = b.id AND h.day_of_week = EXTRACT(DOW FROM $2::date)
                 AND $3::time >= h.open_time
                 AND ($2::date + $3::time) + make_interval(mins => b.default_duration_minutes) <= $2::date + h.close_time
                 AND (EXTRACT(EPOCH FROM ($3::time - h.open_time))::int / 60) % b.slot_interval_minutes = 0
            ) AS valid_slot
       FROM branches b WHERE b.id = $1`,
    [branch.id, date, time]
  );
  const s = rows[0];
  if (!s.valid_slot) {
    throw new AppError(400, 'The restaurant is not taking bookings at that time', [{ field: 'time', message: 'Choose one of the available times' }]);
  }
  if (!s.enough_notice) {
    throw new AppError(400, `Bookings must be made at least ${branch.min_notice_minutes} minutes in advance`, [{ field: 'time', message: 'This time is too soon' }]);
  }
  return s;
}

// Smallest free active table that fits the party for an exact interval.
async function findFreeTable(db, branchId, startTime, occupiedUntil, partySize, excludeReservationId = null, area = null) {
  const { rows } = await db.query(
    `${FREE_TABLE_SQL('$1', '$2', '$3', '$4', '$5', '$6')} ORDER BY t.capacity, t.label LIMIT 1`,
    [branchId, startTime, occupiedUntil, partySize, excludeReservationId, area]
  );
  return rows[0] || null;
}

// All free tables for an interval (used for the "Assign table" list)
async function listFreeTables(db, branchId, startTime, occupiedUntil, partySize, excludeReservationId = null) {
  const { rows } = await db.query(
    `${FREE_TABLE_SQL('$1', '$2', '$3', '$4', '$5')} ORDER BY t.capacity, t.label`,
    [branchId, startTime, occupiedUntil, partySize, excludeReservationId]
  );
  return rows;
}

module.exports = {
  COMMITTED_STATUSES,
  getBookableBranch,
  checkBookingRules,
  getAvailability,
  listAreas,
  resolveSlot,
  findFreeTable,
  listFreeTables,
};