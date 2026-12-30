// Resets the database to the sample data shown in the UI design (report 10.8).
// WARNING: deletes ALL existing data. Development only. The app never depends on these records.
const bcrypt = require('bcryptjs');
const { pool, withTransaction } = require('./pool');
const { nodeEnv } = require('../config/env');

const DEMO_PASSWORD = 'Password123';
const TZ = 'Asia/Kuala_Lumpur';

// ---------- Sample records (edit freely) ----------
const USERS = [
  { key: 'admin',  name: 'Platform admin', email: 'admin@example.com',  role: 'admin' },
  { key: 'rina',   name: 'Rina Cheng',     email: 'rina@example.com',   role: 'manager', branches: ['grove'] },
  { key: 'hana',   name: 'Hana Lee',       email: 'hana@example.com',   role: 'staff',   branches: ['grove'] },
  { key: 'imran',  name: 'Imran Omar',     email: 'imran@example.com',  role: 'staff',   branches: ['grove'] },
  { key: 'arjun',  name: 'Arjun Nair',     email: 'arjun@example.com',  role: 'manager', branches: ['juniper', 'ember'] },
  { key: 'amina',  name: 'Amina Rahman',   email: 'amina@example.com',  role: 'customer', phone: '+60 12 000 0142' },
  { key: 'daniel', name: 'Daniel Tan',     email: 'daniel@example.com', role: 'customer', phone: '+60 12 000 0177' },
  { key: 'nadia',  name: 'Nadia Ismail',   email: 'nadia@example.com',  role: 'customer', phone: '+60 13 000 0219' },
  { key: 'farah',  name: 'Farah Lee',      email: 'farah@example.com',  role: 'customer', phone: '+60 16 000 0388' },
  { key: 'demo',   name: 'Demo Account',   email: 'demo@example.com',   role: 'customer', active: false },
];

const ALL_WEEK = [0, 1, 2, 3, 4, 5, 6];
const RESTAURANTS = [
  {
    key: 'grove', name: 'The Grove Kitchen', cuisine: 'Modern Malaysian',
    description: 'Seasonal Malaysian cooking in a relaxed neighbourhood dining room.',
    image: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4',
    branch: { name: 'Bangsar', city: 'Kuala Lumpur', address: 'Jalan Telawi 3, Bangsar', phone: '+60 3 2201 0248', autoConfirm: false, maxParty: 6 },
    // Tue–Sun, Monday closed
    hours: [[[2, 3, 4, 5, 6, 0], 'Lunch', '12:00', '15:00'], [[2, 3, 4, 5, 6, 0], 'Dinner', '18:00', '22:00']],
    tables: [['T02', 2], ['T03', 4], ['T04', 4], ['T05', 6], ['T06', 4], ['T08', 6, false]],
  },
  {
    key: 'juniper', name: 'Juniper Table', cuisine: 'Contemporary Asian',
    description: 'Pan-Asian small plates and a long bar in the heart of the city.',
    image: 'https://images.unsplash.com/photo-1552566626-52f8b828add9',
    branch: { name: 'Bukit Bintang', city: 'Kuala Lumpur', address: 'Jalan Bukit Bintang 88', phone: '+60 3 2110 0400', autoConfirm: true, maxParty: 8 },
    hours: [[ALL_WEEK, 'Lunch', '11:30', '14:30'], [ALL_WEEK, 'Dinner', '17:30', '22:30']],
    tables: [['T01', 2], ['T02', 2], ['T03', 4], ['T04', 4], ['T05', 6], ['T06', 8]],
  },
  {
    key: 'ember', name: 'Ember & Clay', cuisine: 'Grill',
    description: 'Wood-fired grill and clay-pot dishes with views over Mont Kiara.',
    image: 'https://images.unsplash.com/photo-1559339352-11d035aa65de',
    branch: { name: 'Mont Kiara', city: 'Kuala Lumpur', address: 'Jalan Kiara 5, Mont Kiara', phone: '+60 3 6201 0090', autoConfirm: true, maxParty: 8 },
    hours: [[[0, 6], 'Lunch', '12:00', '15:00'], [[0, 1, 3, 4, 5, 6], 'Dinner', '17:00', '23:00']], // closed Tuesday
    tables: [['T01', 2], ['T02', 4], ['T03', 4], ['T04', 6], ['T05', 8]],
  },
];

// Deterministic pseudo-random numbers so the sample report is the same every time
let rngState = 248;
const rand = () => { rngState = (rngState * 1103515245 + 12345) % 2147483648; return rngState / 2147483648; };
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

const addDays = (d, n) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const dow = (d) => new Date(`${d}T00:00:00Z`).getUTCDay();
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

async function seed() {
  if (nodeEnv === 'production') throw new Error('Refusing to seed in production');
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await withTransaction(async (db) => {
    await db.query(`
      TRUNCATE audit_events, notifications, reservation_status_history, reservations,
               dining_tables, branch_hours, branch_staff, branches, restaurants,
               password_reset_tokens, users
      RESTART IDENTITY CASCADE`);

    const userId = {};
    for (const u of USERS) {
      const { rows } = await db.query(
        `INSERT INTO users (full_name, email, phone, password_hash, role, is_active) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [u.name, u.email, u.phone || null, hash, u.role, u.active !== false]
      );
      userId[u.key] = rows[0].id;
    }

    const branchId = {};
    const tableId = {}; // `${branchKey}:${label}` -> id
    const tablesOf = {};
    for (const r of RESTAURANTS) {
      const rr = await db.query(
        `INSERT INTO restaurants (name, cuisine, description, image_url, status) VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
        [r.name, r.cuisine, r.description, r.image]
      );
      const b = r.branch;
      const br = await db.query(
        `INSERT INTO branches (restaurant_id, name, address, city, phone, timezone, auto_confirm, max_party_size,
                               booking_window_days, default_duration_minutes, slot_interval_minutes,
                               cancellation_cutoff_hours, no_show_grace_minutes, min_notice_minutes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 30, 90, 30, 2, 15, 60) RETURNING id`,
        [rr.rows[0].id, b.name, b.address, b.city, b.phone, TZ, b.autoConfirm, b.maxParty]
      );
      const id = br.rows[0].id;
      branchId[r.key] = id;
      for (const [days, name, open, close] of r.hours) {
        for (const d of days) {
          await db.query('INSERT INTO branch_hours (branch_id, day_of_week, name, open_time, close_time) VALUES ($1, $2, $3, $4, $5)', [id, d, name, open, close]);
        }
      }
      tablesOf[r.key] = [];
      const AREAS = ['Main dining room', 'Window', 'Outdoor terrace']; // three seating areas per branch
      for (const [n, [label, capacity, active = true]] of r.tables.entries()) {
        const t = await db.query('INSERT INTO dining_tables (branch_id, label, capacity, is_active, area) VALUES ($1, $2, $3, $4, $5) RETURNING id', [id, label, capacity, active, AREAS[n % 3]]);
        tableId[`${r.key}:${label}`] = t.rows[0].id;
        if (active) tablesOf[r.key].push({ id: t.rows[0].id, label, capacity, busy: {} });
      }
    }

    for (const u of USERS) {
      for (const bk of u.branches || []) {
        await db.query('INSERT INTO branch_staff (user_id, branch_id) VALUES ($1, $2)', [userId[u.key], branchId[bk]]);
      }
    }

    // ---------- Reservations ----------
    const { rows: [{ today }] } = await db.query(`SELECT to_char(now() AT TIME ZONE $1, 'YYYY-MM-DD') AS today`, [TZ]);
    // Sample service day: today, or tomorrow if The Grove Kitchen is closed today (Monday)
    const serviceDate = dow(today) === 1 ? addDays(today, 1) : today;

    async function addReservation({ ref, branch, customer, date, time, party, status, table, createdBy, reason }) {
      const { rows } = await db.query(
        `INSERT INTO reservations (reference, customer_id, branch_id, table_id, party_size, start_time, end_time, occupied_until, status, status_reason, created_at)
         VALUES ($1, $2, $3, $4, $5,
                 ($6::date + $7::time) AT TIME ZONE $9,
                 (($6::date + $7::time) AT TIME ZONE $9) + interval '90 minutes',
                 (($6::date + $7::time) AT TIME ZONE $9) + interval '90 minutes',
                 $8, $10, LEAST(now(), (($6::date + $7::time) AT TIME ZONE $9) - interval '2 days'))
         RETURNING id`,
        [ref, userId[customer], branchId[branch], table || null, party, date, time, status, TZ, reason || null]
      );
      const id = rows[0].id;
      const steps = status === 'pending' ? ['pending'] : ['rejected', 'cancelled'].includes(status) ? ['pending', status]
        : status === 'confirmed' ? ['pending', 'confirmed'] : status === 'seated' ? ['pending', 'confirmed', 'seated']
        : status === 'completed' ? ['pending', 'confirmed', 'seated', 'completed'] : ['pending', 'confirmed', 'no_show'];
      let prev = null;
      for (const s of steps) {
        await db.query(
          'INSERT INTO reservation_status_history (reservation_id, from_status, to_status, actor_id, reason) VALUES ($1, $2, $3, $4, $5)',
          [id, prev, s, s === 'pending' ? userId[customer] : userId[createdBy || 'hana'], ['rejected', 'cancelled'].includes(s) ? reason : null]
        );
        prev = s;
      }
      return id;
    }

    // Seven days of history at The Grove Kitchen (for the reservation report)
    const slots = ['12:00', '12:30', '13:00', '13:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30'];
    const customers = ['amina', 'daniel', 'nadia', 'farah'];
    let refNo = 100;
    for (let back = 7; back >= 1; back--) {
      const date = addDays(serviceDate, -back);
      if (dow(date) === 1) continue; // closed Mondays
      const tables = tablesOf.grove.map((t) => ({ ...t, busy: [] }));
      const count = 8 + Math.floor(rand() * 5);
      for (let i = 0; i < count; i++) {
        const time = pick(slots.slice(rand() < 0.3 ? 0 : 4)); // dinner is busier
        const party = 1 + Math.floor(rand() * 5);
        const roll = rand();
        let status = roll < 0.08 ? 'cancelled' : roll < 0.12 ? 'rejected' : roll < 0.15 ? 'no_show' : 'completed';
        let table = null;
        if (['completed', 'no_show'].includes(status)) {
          const s = toMin(time);
          const t = tables.filter((x) => x.capacity >= party).sort((a, b) => a.capacity - b.capacity)
            .find((x) => x.busy.every(([a, b]) => s + 90 <= a || s >= b));
          if (!t) status = 'rejected';
          else { t.busy.push([s, s + 90]); table = t.id; }
        }
        await addReservation({
          ref: `RSV-${String(refNo++).padStart(4, '0')}`, branch: 'grove', customer: pick(customers), date, time, party, status, table,
          reason: status === 'rejected' ? 'Fully booked for this time' : status === 'cancelled' ? 'Change of plans' : null,
        });
      }
    }

    // Amina's earlier visit to Juniper Table
    await addReservation({ ref: 'RSV-0201', branch: 'juniper', customer: 'amina', date: addDays(serviceDate, -9), time: '19:30', party: 2, status: 'completed', table: tableId['juniper:T02'], createdBy: 'arjun' });

    // The sample service shown in the design (UI pages 8–9)
    await addReservation({ ref: 'RSV-0236', branch: 'grove', customer: 'farah',  date: serviceDate, time: '18:00', party: 3, status: 'completed', table: tableId['grove:T03'] });
    await addReservation({ ref: 'RSV-0243', branch: 'grove', customer: 'nadia',  date: serviceDate, time: '18:30', party: 4, status: 'seated',    table: tableId['grove:T06'] });
    await addReservation({ ref: 'RSV-0246', branch: 'grove', customer: 'daniel', date: serviceDate, time: '19:00', party: 2, status: 'confirmed', table: tableId['grove:T02'] });
    const pendingId = await addReservation({ ref: 'RSV-0248', branch: 'grove', customer: 'amina', date: serviceDate, time: '19:00', party: 4, status: 'pending' });

    await db.query(
      `INSERT INTO notifications (user_id, reservation_id, title, message) VALUES ($1, $2, 'Request received', 'RSV-0248 was sent to The Grove Kitchen.')`,
      [userId.amina, pendingId]
    );
    await db.query(`SELECT setval('reservation_ref_seq', 248)`);
  });

  console.log(`Seed complete. All sample accounts use password: ${DEMO_PASSWORD}`);
  console.log('  Customer:  amina@example.com   (also daniel@, nadia@, farah@; demo@ is suspended)');
  console.log('  Staff:     hana@example.com    (The Grove Kitchen · Bangsar)');
  console.log('  Manager:   rina@example.com    (The Grove Kitchen · Bangsar)');
  console.log('  Manager:   arjun@example.com   (Juniper Table, Ember & Clay)');
  console.log('  Admin:     admin@example.com');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());