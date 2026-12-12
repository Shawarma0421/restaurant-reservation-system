const { query } = require('../db/pool');
const AppError = require('../utils/AppError');

// Statuses that occupy a table (must match the no_table_overlap constraint)
const HOLDING_STATUSES = ['pending', 'confirmed', 'seated'];

// Loads an active branch of an active restaurant with its booking rules.
async function getBookableBranch(branchId, db = { query }) {
  const { rows } = await db.query(
    `SELECT b.*, r.name AS restaurant_name,
            (now() AT TIME ZONE b.timezone)::date AS today_local
       FROM branches b
       JOIN restaurants r ON r.id = b.restaurant_id
      WHERE b.id = $1 AND b.is_active AND r.status = 'active'`,
    [branchId]
  );
  if (!rows[0]) throw new AppError(404, 'Restaurant branch not found');
  return rows[0];
}

// Checks the date and party size against the branch's booking rules.
function checkBookingRules(branch, date, partySize) {
  const today = toDateString(branch.today_local);
  const last = addDays(today, branch.booking_window_days);

  if (date < today) throw new AppError(400, 'Please choose today or a future date', [{ field: 'date', message: 'Date is in the past' }]);
  if (date > last) {
    throw new AppError(400, `Bookings open up to ${branch.booking_window_days} days in advance`, [
      { field: 'date', message: `Choose a date on or before ${last}` },
    ]);
  }
  if (partySize > branch.max_party_size) {
    throw new AppError(400, `This restaurant accepts online bookings for up to ${branch.max_party_size} guests`, [
      { field: 'partySize', message: `Maximum party size is ${branch.max_party_size}` },
    ]);
  }
}

// Returns every slot for the date with how many suitable tables are free.
// Times are calculated in the branch's own timezone.
async function getAvailability(branchId, date, partySize) {
  const branch = await getBookableBranch(branchId);
  checkBookingRules(branch, date, partySize);

  const { rows } = await query(
    `WITH b AS (
       SELECT * FROM branches WHERE id = $1
     ),
     periods AS (
       SELECT h.open_time, h.close_time
         FROM branch_hours h
        WHERE h.branch_id = $1
          AND h.day_of_week = EXTRACT(DOW FROM $2::date)
     ),
     slots AS (
       SELECT gs AS local_start,
              (gs AT TIME ZONE b.timezone) AS start_time,
              (gs AT TIME ZONE b.timezone) + make_interval(mins => b.default_duration_minutes) AS end_time,
              (gs AT TIME ZONE b.timezone)
                + make_interval(mins => b.default_duration_minutes + b.turnaround_buffer_minutes) AS occupied_until,
              b.min_notice_minutes
         FROM b, periods p,
              generate_series(
                $2::date + p.open_time,
                $2::date + p.close_time - make_interval(mins => b.default_duration_minutes),
                make_interval(mins => b.slot_interval_minutes)
              ) AS gs
     )
     SELECT to_char(s.local_start, 'HH24:MI') AS time,
            s.start_time, s.end_time,
            s.start_time >= now() + make_interval(mins => s.min_notice_minutes) AS bookable_time,
            (SELECT count(*)::int
               FROM dining_tables t
              WHERE t.branch_id = $1 AND t.is_active AND t.capacity >= $3
                AND NOT EXISTS (
                  SELECT 1 FROM reservations r
                   WHERE r.table_id = t.id
                     AND r.status = ANY($4::reservation_status[])
                     AND tstzrange(r.start_time, r.occupied_until, '[)')
                         && tstzrange(s.start_time, s.occupied_until, '[)')
                )) AS free_tables
       FROM slots s
      ORDER BY s.local_start`,
    [branchId, date, partySize, HOLDING_STATUSES]
  );

  return {
    branchId: branch.id,
    restaurantName: branch.restaurant_name,
    branchName: branch.name,
    date,
    partySize,
    durationMinutes: branch.default_duration_minutes,
    timezone: branch.timezone,
    isOpen: rows.length > 0,
    slots: rows.map((r) => ({
      time: r.time,
      startTime: r.start_time,
      endTime: r.end_time,
      available: r.bookable_time && r.free_tables > 0,
      reason: !r.bookable_time ? 'too_soon' : r.free_tables === 0 ? 'fully_booked' : null,
    })),
  };
}

// Finds the smallest free table that fits the party for an exact interval.
// Used when creating/confirming a reservation (Step 4). Pass a transaction client.
async function findFreeTable(db, branchId, startTime, occupiedUntil, partySize, excludeReservationId = null) {
  const { rows } = await db.query(
    `SELECT t.id, t.label, t.capacity
       FROM dining_tables t
      WHERE t.branch_id = $1 AND t.is_active AND t.capacity >= $4
        AND NOT EXISTS (
          SELECT 1 FROM reservations r
           WHERE r.table_id = t.id
             AND r.status = ANY($5::reservation_status[])
             AND ($6::int IS NULL OR r.id <> $6)
             AND tstzrange(r.start_time, r.occupied_until, '[)') && tstzrange($2, $3, '[)')
        )
      ORDER BY t.capacity, t.label
      LIMIT 1`,
    [branchId, startTime, occupiedUntil, partySize, HOLDING_STATUSES, excludeReservationId]
  );
  return rows[0] || null;
}

function toDateString(d) {
  if (typeof d === 'string') return d.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

module.exports = { HOLDING_STATUSES, getBookableBranch, checkBookingRules, getAvailability, findFreeTable };
