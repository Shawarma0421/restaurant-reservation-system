// Safely create a development account for any role.
// Usage:
//   npm run create-user -- --email hana2@example.com --name "Hana Two" --role staff --branch 1 --password Secret123
// Roles: customer | staff | manager | admin. --branch can be repeated or comma-separated (staff/manager only).
// Refuses to run when NODE_ENV=production.
const bcrypt = require('bcryptjs');
const { pool, withTransaction } = require('./pool');
const { nodeEnv } = require('../config/env');

function args() {
  const out = { branch: [] };
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i += 2) {
    const key = a[i].replace(/^--/, '');
    if (key === 'branch') out.branch.push(...String(a[i + 1]).split(',').map(Number));
    else out[key] = a[i + 1];
  }
  return out;
}

async function main() {
  if (nodeEnv === 'production') throw new Error('Refusing to create development accounts in production');
  const { email, name, role, password, branch } = args();
  const roles = ['customer', 'staff', 'manager', 'admin'];
  if (!email || !name || !roles.includes(role) || !password) {
    throw new Error('Required: --email --name --role (customer|staff|manager|admin) --password [--branch 1,2]');
  }
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error('Password must be at least 8 characters with a letter and a number');
  }
  if (branch.length && !['staff', 'manager'].includes(role)) throw new Error('Only staff and managers can have branches');

  const hash = await bcrypt.hash(password, 10);
  await withTransaction(async (db) => {
    const { rows } = await db.query(
      'INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, LOWER($2), $3, $4) RETURNING id',
      [name, email, hash, role]
    );
    for (const b of branch) await db.query('INSERT INTO branch_staff (user_id, branch_id) VALUES ($1, $2)', [rows[0].id, b]);
  });
  console.log(`Created ${role} account ${email}${branch.length ? ` for branch(es) ${branch.join(', ')}` : ''}`);
}

main()
  .catch((err) => { console.error('Could not create user:', err.message); process.exitCode = 1; })
  .finally(() => pool.end());