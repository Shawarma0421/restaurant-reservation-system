// Resets the database to a known demo state (report 10.8).
// WARNING: deletes ALL existing data. Use only in development.
const bcrypt = require('bcryptjs');
const { pool, withTransaction } = require('./pool');
const { nodeEnv } = require('../config/env');

const DEMO_PASSWORD = 'Password123';

async function seed() {
  if (nodeEnv === 'production') throw new Error('Refusing to seed in production');
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await withTransaction(async (db) => {
    await db.query(`
      TRUNCATE audit_events, notifications, reservation_status_history, reservations,
               dining_tables, branch_hours, branch_staff, branches, restaurants,
               password_reset_tokens, users
      RESTART IDENTITY CASCADE`);

    // ---- Users (one per role + extras for access tests) ----
    const users = [
      ['System Admin',     'admin@demo.com',     'admin'],
      ['Maya Manager',     'manager@demo.com',   'manager'],
      ['Sam Staff',        'staff@demo.com',     'staff'],
      ['Other Manager',    'manager2@demo.com',  'manager'],
      ['Ali Customer',     'customer@demo.com',  'customer'],
      ['Siti Customer',    'customer2@demo.com', 'customer'],
    ];
    const ids = {};
    for (const [name, email, role] of users) {
      const { rows } = await db.query(
        `INSERT INTO users (full_name, email, phone, password_hash, role)
         VALUES ($1, $2, '012-3456789', $3, $4) RETURNING id`,
        [name, email, hash, role]
      );
      ids[email] = rows[0].id;
    }

    // ---- Restaurants & branches ----
    const restaurants = [
      ['Nasi Lemak House', 'Malaysian', 'Classic Malaysian favourites.', [
        ['Bukit Bintang', 'Jalan Bukit Bintang, KL', 'Kuala Lumpur', true],
      ]],
      ['Pasta Fresca', 'Italian', 'Handmade pasta and wood-fired pizza.', [
        ['Bangsar', 'Jalan Telawi, Bangsar', 'Kuala Lumpur', false],
        ['Petaling Jaya', 'SS2, Petaling Jaya', 'Petaling Jaya', false],
      ]],
    ];

    const branchIds = [];
    for (const [name, cuisine, desc, branches] of restaurants) {
      const r = await db.query(
        `INSERT INTO restaurants (name, cuisine, description, status)
         VALUES ($1, $2, $3, 'active') RETURNING id`,
        [name, cuisine, desc]
      );
      for (const [bName, address, city, autoConfirm] of branches) {
        const b = await db.query(
          `INSERT INTO branches (restaurant_id, name, address, city, auto_confirm)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [r.rows[0].id, bName, address, city, autoConfirm]
        );
        branchIds.push(b.rows[0].id);
      }
    }

    // ---- Opening hours: every day, lunch 11:00-15:00 and dinner 18:00-22:00 ----
    for (const branchId of branchIds) {
      for (let day = 0; day <= 6; day++) {
        await db.query(
          `INSERT INTO branch_hours (branch_id, day_of_week, open_time, close_time)
           VALUES ($1, $2, '11:00', '15:00'), ($1, $2, '18:00', '22:00')`,
          [branchId, day]
        );
      }
    }

    // ---- Tables ----
    const layout = [['T1', 2], ['T2', 2], ['T3', 4], ['T4', 4], ['T5', 6], ['T6', 8]];
    for (const branchId of branchIds) {
      for (const [label, capacity] of layout) {
        await db.query(
          'INSERT INTO dining_tables (branch_id, label, capacity) VALUES ($1, $2, $3)',
          [branchId, label, capacity]
        );
      }
    }

    // ---- Staff assignments ----
    // manager@ and staff@ -> branch 1 (Nasi Lemak House)
    // manager2@          -> branches 2 & 3 (Pasta Fresca)
    await db.query(
      `INSERT INTO branch_staff (user_id, branch_id) VALUES ($1, $3), ($2, $3), ($4, $5), ($4, $6)`,
      [ids['manager@demo.com'], ids['staff@demo.com'], branchIds[0],
       ids['manager2@demo.com'], branchIds[1], branchIds[2]]
    );
  });

  console.log('Seed complete. All demo accounts use password:', DEMO_PASSWORD);
  console.log('  admin@demo.com | manager@demo.com | staff@demo.com | manager2@demo.com');
  console.log('  customer@demo.com | customer2@demo.com');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
