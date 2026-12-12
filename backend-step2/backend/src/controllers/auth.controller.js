const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query, withTransaction } = require('../db/pool');
const { jwtSecret, jwtExpiresIn, nodeEnv } = require('../config/env');
const AppError = require('../utils/AppError');
const { logAudit } = require('../services/audit.service');

const SALT_ROUNDS = 10;
const RESET_TOKEN_MINUTES = 30;

// Dashboard each role is sent to after login (FR-02)
const DASHBOARD = {
  customer: '/customer',
  staff: '/staff',
  manager: '/manager',
  admin: '/admin',
};

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: jwtExpiresIn });
}

function publicUser(u) {
  return {
    id: u.id,
    fullName: u.full_name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    branchIds: u.branchIds || [],
  };
}

const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

// POST /api/auth/register  — public sign-up always creates a CUSTOMER (FR-01)
async function register(req, res) {
  const { fullName, email, phone, password } = req.validated.body;
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const { rows } = await query(
    `INSERT INTO users (full_name, email, phone, password_hash, role)
     VALUES ($1, $2, $3, $4, 'customer')
     RETURNING id, full_name, email, phone, role`,
    [fullName, email, phone || null, passwordHash]
  ).catch((err) => {
    if (err.code === '23505') throw new AppError(409, 'An account with this email already exists');
    throw err;
  });

  const user = rows[0];
  await logAudit({ actorId: user.id, action: 'user.register', entityType: 'user', entityId: user.id, ip: req.ip });

  res.status(201).json({
    token: signToken(user),
    user: publicUser(user),
    redirectTo: DASHBOARD[user.role],
  });
}

// POST /api/auth/login
async function login(req, res) {
  const { email, password } = req.validated.body;

  const { rows } = await query(
    `SELECT id, full_name, email, phone, role, is_active, password_hash
       FROM users WHERE LOWER(email) = $1`,
    [email]
  );
  const user = rows[0];

  // Same message for wrong email or wrong password (don't reveal which accounts exist)
  const ok = user && (await bcrypt.compare(password, user.password_hash));
  if (!ok) {
    await logAudit({ action: 'auth.login_failed', entityType: 'user', entityId: user?.id ?? null, details: { email }, ip: req.ip });
    throw new AppError(401, 'Incorrect email or password');
  }
  if (!user.is_active) throw new AppError(403, 'This account has been suspended. Please contact support.');

  if (user.role === 'staff' || user.role === 'manager') {
    const r = await query('SELECT branch_id FROM branch_staff WHERE user_id = $1', [user.id]);
    user.branchIds = r.rows.map((x) => x.branch_id);
  }

  await logAudit({ actorId: user.id, action: 'auth.login', entityType: 'user', entityId: user.id, ip: req.ip });

  res.json({
    token: signToken(user),
    user: publicUser(user),
    redirectTo: DASHBOARD[user.role],
  });
}

// GET /api/auth/me
async function me(req, res) {
  res.json({ user: publicUser(req.user), redirectTo: DASHBOARD[req.user.role] });
}

// PATCH /api/auth/me
async function updateProfile(req, res) {
  const { fullName, phone } = req.validated.body;
  const { rows } = await query(
    `UPDATE users
        SET full_name = COALESCE($1, full_name),
            phone     = CASE WHEN $2::boolean THEN $3 ELSE phone END
      WHERE id = $4
      RETURNING id, full_name, email, phone, role`,
    [fullName ?? null, phone !== undefined, phone ?? null, req.user.id]
  );
  res.json({ user: publicUser({ ...rows[0], branchIds: req.user.branchIds }) });
}

// POST /api/auth/change-password
async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.validated.body;
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);

  if (!(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
    throw new AppError(400, 'Current password is incorrect', [
      { field: 'currentPassword', message: 'Current password is incorrect' },
    ]);
  }

  const hash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);
  await logAudit({ actorId: req.user.id, action: 'auth.password_changed', entityType: 'user', entityId: req.user.id, ip: req.ip });

  res.json({ message: 'Password updated' });
}

// POST /api/auth/forgot-password
// No email service yet: in development the reset token is returned in the response.
async function forgotPassword(req, res) {
  const { email } = req.validated.body;
  const { rows } = await query('SELECT id FROM users WHERE LOWER(email) = $1 AND is_active', [email]);

  const response = { message: 'If that email is registered, a reset link has been sent.' };

  if (rows[0]) {
    const token = crypto.randomBytes(32).toString('hex');
    await query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() + make_interval(mins => $3))`,
      [rows[0].id, hashToken(token), RESET_TOKEN_MINUTES]
    );
    await logAudit({ actorId: rows[0].id, action: 'auth.password_reset_requested', entityType: 'user', entityId: rows[0].id, ip: req.ip });
    if (nodeEnv === 'development') response.devResetToken = token;
  }

  res.json(response);
}

// POST /api/auth/reset-password
async function resetPassword(req, res) {
  const { token, newPassword } = req.validated.body;
  const hash = await bcrypt.hash(newPassword, SALT_ROUNDS);

  await withTransaction(async (client) => {
    const { rows } = await client.query(
      `UPDATE password_reset_tokens
          SET used_at = now()
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        RETURNING user_id`,
      [hashToken(token)]
    );
    if (!rows[0]) throw new AppError(400, 'This reset link is invalid or has expired');

    await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, rows[0].user_id]);
    await logAudit({ actorId: rows[0].user_id, action: 'auth.password_reset', entityType: 'user', entityId: rows[0].user_id, ip: req.ip }, client);
  });

  res.json({ message: 'Password has been reset. You can now sign in.' });
}

module.exports = { register, login, me, updateProfile, changePassword, forgotPassword, resetPassword };
