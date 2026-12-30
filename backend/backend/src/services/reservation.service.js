const AppError = require('../utils/AppError');

// Allowed status changes (report 8.11). Anything not listed is rejected.
const TRANSITIONS = {
  pending:   ['confirmed', 'rejected', 'cancelled'],
  confirmed: ['seated', 'cancelled', 'no_show'],
  seated:    ['completed'],
  rejected:  [],
  cancelled: [],
  completed: [],
  no_show:   [],
};

const STATUS_LABEL = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  seated: 'Seated',
  completed: 'Completed',
  no_show: 'No-show',
};

function assertTransition(from, to) {
  if (from === to) throw new AppError(409, `This reservation is already ${STATUS_LABEL[to].toLowerCase()}`);
  if (!TRANSITIONS[from]?.includes(to)) {
    throw new AppError(409, `A ${STATUS_LABEL[from]} reservation cannot be changed to ${STATUS_LABEL[to]}`);
  }
}

// SQL expression for the next booking reference: RSV-0001, RSV-0002, ...
const NEXT_REFERENCE_SQL = `'RSV-' || lpad(nextval('reservation_ref_seq')::text, 4, '0')`;

function fmt12(hhmm) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

// Writes status history + a customer notification. Call inside a transaction.
async function recordStatusChange(db, { reservation, fromStatus, toStatus, actorId, reason, note }) {
  await db.query(
    `INSERT INTO reservation_status_history (reservation_id, from_status, to_status, actor_id, reason)
     VALUES ($1, $2, $3, $4, $5)`,
    [reservation.id, fromStatus, toStatus, actorId, reason || note || null]
  );

  const { rows } = await db.query(
    `SELECT r.reference, r.party_size, rest.name AS restaurant,
            to_char(r.start_time AT TIME ZONE b.timezone, 'HH24:MI') AS time
       FROM reservations r JOIN branches b ON b.id = r.branch_id JOIN restaurants rest ON rest.id = b.restaurant_id
      WHERE r.id = $1`,
    [reservation.id]
  );
  const x = rows[0];
  const what = `${x.reference} for ${x.party_size} guest${x.party_size === 1 ? '' : 's'} at ${fmt12(x.time)}`;
  const messages = {
    pending:   [`Request received`, `${x.reference} was sent to ${x.restaurant}.`],
    confirmed: [`Reservation confirmed`, `${x.restaurant} accepted ${what}.`],
    rejected:  [`Request declined`, `${x.restaurant} could not accept ${x.reference}.${reason ? ` Reason: ${reason}` : ''}`],
    cancelled: [`Reservation cancelled`, `${x.reference} at ${x.restaurant} has been cancelled.${reason ? ` Reason: ${reason}` : ''}`],
    seated:    [`You have been seated`, `Welcome to ${x.restaurant}. Enjoy your meal.`],
    completed: [`Thank you for visiting`, `${x.reference} at ${x.restaurant} is complete.`],
    no_show:   [`Marked as no-show`, `${x.reference} at ${x.restaurant} was marked as a no-show.`],
  };
  const [title, message] = note ? ['Reservation updated', `${what} at ${x.restaurant}. ${note}`] : messages[toStatus];

  await db.query(
    `INSERT INTO notifications (user_id, reservation_id, title, message) VALUES ($1, $2, $3, $4)`,
    [reservation.customer_id, reservation.id, title, message]
  );
}

// Shared SELECT used to return reservations in a consistent shape
const RESERVATION_SELECT = `
  SELECT r.id, r.reference, r.status, r.party_size, r.special_request, r.status_reason,
         r.start_time, r.end_time, r.occupied_until, r.created_at, r.customer_id, r.table_id, r.seating_area,
         to_char(r.start_time AT TIME ZONE b.timezone, 'YYYY-MM-DD') AS local_date,
         to_char(r.start_time AT TIME ZONE b.timezone, 'HH24:MI')    AS local_time,
         to_char(r.end_time   AT TIME ZONE b.timezone, 'HH24:MI')    AS local_end_time,
         (SELECT h.name FROM branch_hours h
           WHERE h.branch_id = r.branch_id
             AND h.day_of_week = EXTRACT(DOW FROM (r.start_time AT TIME ZONE b.timezone))
             AND (r.start_time AT TIME ZONE b.timezone)::time >= h.open_time
             AND (r.start_time AT TIME ZONE b.timezone)::time <  h.close_time
           ORDER BY h.open_time LIMIT 1) AS service,
         b.id AS branch_id, b.name AS branch_name, b.city AS branch_city, b.address, b.phone AS branch_phone,
         b.cancellation_cutoff_hours, b.auto_confirm, b.timezone,
         rest.id AS restaurant_id, rest.name AS restaurant_name, rest.image_url,
         t.label AS table_label, t.capacity AS table_capacity, t.area AS table_area,
         u.full_name AS customer_name, u.email AS customer_email, u.phone AS customer_phone
    FROM reservations r
    JOIN branches b       ON b.id = r.branch_id
    JOIN restaurants rest ON rest.id = b.restaurant_id
    JOIN users u          ON u.id = r.customer_id
    LEFT JOIN dining_tables t ON t.id = r.table_id`;

function formatReservation(row, { includeCustomer = false } = {}) {
  const cutoff = new Date(new Date(row.start_time).getTime() - row.cancellation_cutoff_hours * 3600 * 1000);
  const open = ['pending', 'confirmed'].includes(row.status) && new Date() <= cutoff;
  const out = {
    id: row.id,
    reference: row.reference,
    status: row.status,
    statusLabel: STATUS_LABEL[row.status],
    statusReason: row.status_reason,
    restaurant: { id: row.restaurant_id, name: row.restaurant_name, imageUrl: row.image_url },
    branch: { id: row.branch_id, name: row.branch_name, city: row.branch_city, address: row.address, phone: row.branch_phone },
    confirmation: row.auto_confirm ? 'automatic' : 'staff_approval',
    date: row.local_date,
    time: row.local_time,
    endTime: row.local_end_time,
    service: row.service,
    startTime: row.start_time,
    partySize: row.party_size,
    table: row.table_label,
    tableCapacity: row.table_capacity,
    seatingArea: row.seating_area,  // what the customer asked for (null = no preference)
    tableArea: row.table_area,      // where the assigned table is
    specialRequest: row.special_request,
    canCancel: open,
    canEdit: open,
    cancelBefore: cutoff,
    createdAt: row.created_at,
  };
  if (includeCustomer) {
    out.customer = { id: row.customer_id, name: row.customer_name, email: row.customer_email, phone: row.customer_phone };
  }
  return out;
}

module.exports = {
  TRANSITIONS,
  STATUS_LABEL,
  assertTransition,
  NEXT_REFERENCE_SQL,
  recordStatusChange,
  RESERVATION_SELECT,
  formatReservation,
};