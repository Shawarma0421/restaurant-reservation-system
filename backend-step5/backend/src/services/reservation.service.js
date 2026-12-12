const crypto = require('crypto');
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

// Booking reference: 8 characters, no look-alike letters (0/O, 1/I/L)
const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function generateReference() {
  let ref = '';
  for (let i = 0; i < 8; i++) ref += REF_ALPHABET[crypto.randomInt(REF_ALPHABET.length)];
  return ref;
}

// Writes status history + a customer notification. Call inside a transaction.
async function recordStatusChange(db, { reservation, fromStatus, toStatus, actorId, reason }) {
  await db.query(
    `INSERT INTO reservation_status_history (reservation_id, from_status, to_status, actor_id, reason)
     VALUES ($1, $2, $3, $4, $5)`,
    [reservation.id, fromStatus, toStatus, actorId, reason || null]
  );

  const messages = {
    pending:   `Your booking ${reservation.reference} has been received and is awaiting confirmation from the restaurant.`,
    confirmed: `Your booking ${reservation.reference} is confirmed.`,
    rejected:  `Sorry, your booking ${reservation.reference} could not be accepted.${reason ? ` Reason: ${reason}` : ''}`,
    cancelled: `Your booking ${reservation.reference} has been cancelled.${reason ? ` Reason: ${reason}` : ''}`,
    seated:    `Welcome! You have been seated for booking ${reservation.reference}.`,
    completed: `Thank you for dining with us. Booking ${reservation.reference} is complete.`,
    no_show:   `Booking ${reservation.reference} was marked as a no-show.`,
  };

  await db.query(
    `INSERT INTO notifications (user_id, reservation_id, title, message)
     VALUES ($1, $2, $3, $4)`,
    [reservation.customer_id, reservation.id, `Booking ${STATUS_LABEL[toStatus]}`, messages[toStatus]]
  );
}

// Shared SELECT used to return reservations in a consistent shape
const RESERVATION_SELECT = `
  SELECT r.id, r.reference, r.status, r.party_size, r.special_request, r.status_reason,
         r.start_time, r.end_time, r.created_at, r.customer_id,
         to_char(r.start_time AT TIME ZONE b.timezone, 'YYYY-MM-DD') AS local_date,
         to_char(r.start_time AT TIME ZONE b.timezone, 'HH24:MI')    AS local_time,
         to_char(r.end_time   AT TIME ZONE b.timezone, 'HH24:MI')    AS local_end_time,
         b.id AS branch_id, b.name AS branch_name, b.address, b.phone AS branch_phone,
         b.cancellation_cutoff_hours,
         rest.id AS restaurant_id, rest.name AS restaurant_name,
         t.label AS table_label,
         u.full_name AS customer_name, u.email AS customer_email, u.phone AS customer_phone
    FROM reservations r
    JOIN branches b       ON b.id = r.branch_id
    JOIN restaurants rest ON rest.id = b.restaurant_id
    JOIN users u          ON u.id = r.customer_id
    LEFT JOIN dining_tables t ON t.id = r.table_id`;

function formatReservation(row, { includeCustomer = false } = {}) {
  const cutoff = new Date(new Date(row.start_time).getTime() - row.cancellation_cutoff_hours * 3600 * 1000);
  const out = {
    id: row.id,
    reference: row.reference,
    status: row.status,
    statusLabel: STATUS_LABEL[row.status],
    statusReason: row.status_reason,
    restaurant: { id: row.restaurant_id, name: row.restaurant_name },
    branch: { id: row.branch_id, name: row.branch_name, address: row.address, phone: row.branch_phone },
    date: row.local_date,
    time: row.local_time,
    endTime: row.local_end_time,
    startTime: row.start_time,
    partySize: row.party_size,
    table: row.table_label,
    specialRequest: row.special_request,
    canCancel: ['pending', 'confirmed'].includes(row.status) && new Date() <= cutoff,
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
  generateReference,
  recordStatusChange,
  RESERVATION_SELECT,
  formatReservation,
};
