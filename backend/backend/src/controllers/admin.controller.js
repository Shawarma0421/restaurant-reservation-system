const bcrypt = require('bcryptjs');
const { query, withTransaction } = require('../db/pool');
const AppError = require('../utils/AppError');
const { logAudit } = require('../services/audit.service');

const BRANCH_ROLES = ['staff', 'manager'];

function formatUser(u) {
  return {
    id: u.id,
    fullName: u.full_name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    isActive: u.is_active,
    branches: u.branches || [],
    createdAt: u.created_at,
  };
}

const USER_SELECT = `
  SELECT u.id, u.full_name, u.email, u.phone, u.role, u.is_active, u.created_at,
         COALESCE(json_agg(json_build_object('id', b.id, 'name', b.name, 'restaurant', r.name)
                  ORDER BY r.name, b.name) FILTER (WHERE b.id IS NOT NULL), '[]') AS branches
    FROM users u
    LEFT JOIN branch_staff bs ON bs.user_id = u.id
    LEFT JOIN branches b ON b.id = bs.branch_id
    LEFT JOIN restaurants r ON r.id = b.restaurant_id`;

async function loadUser(db, id) {
  const { rows } = await db.query(`${USER_SELECT} WHERE u.id = $1 GROUP BY u.id`, [id]);
  return rows[0] || null;
}

async function setBranches(db, userId, branchIds) {
  if (branchIds.length) {
    const found = await db.query('SELECT id FROM branches WHERE id = ANY($1::int[])', [branchIds]);
    if (found.rows.length !== new Set(branchIds).size) throw new AppError(400, 'One or more branches do not exist');
  }
  await db.query('DELETE FROM branch_staff WHERE user_id = $1', [userId]);
  for (const branchId of new Set(branchIds)) {
    await db.query('INSERT INTO branch_staff (user_id, branch_id) VALUES ($1, $2)', [userId, branchId]);
  }
}

// ---------------- Users (US-14) ----------------

// GET /api/admin/users?role=&status=&search=&page=&limit=
async function listUsers(req, res) {
  const { role, status, search, page, limit } = req.validated.query;
  const where = ['TRUE'];
  const params = [];
  if (role) { params.push(role); where.push(`u.role = $${params.length}`); }
  if (status) where.push(status === 'active' ? 'u.is_active' : 'NOT u.is_active');
  if (search) {
    params.push(`%${search}%`);
    where.push(`(u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`);
  }
  const whereSql = where.join(' AND ');

  const count = await query(`SELECT count(*)::int AS total FROM users u WHERE ${whereSql}`, params);
  const { rows } = await query(
    `${USER_SELECT} WHERE ${whereSql} GROUP BY u.id ORDER BY u.created_at DESC, u.id DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]
  );

  const total = count.rows[0].total;
  res.json({ data: rows.map(formatUser), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}

// POST /api/admin/users  — create any role (e.g. a restaurant manager)
async function createUser(req, res) {
  const { fullName, email, phone, password, role, branchIds } = req.validated.body;
  if (branchIds.length && !BRANCH_ROLES.includes(role)) {
    throw new AppError(400, 'Only staff and managers can be assigned to branches');
  }
  const hash = await bcrypt.hash(password, 10);

  const user = await withTransaction(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [fullName, email, phone || null, hash, role]
    ).catch((err) => {
      if (err.code === '23505') throw new AppError(409, 'An account with this email already exists');
      throw err;
    });
    await setBranches(db, rows[0].id, branchIds);
    await logAudit({ actorId: req.user.id, action: 'admin.user_create', entityType: 'user', entityId: rows[0].id, details: { email, role, branchIds }, ip: req.ip }, db);
    return loadUser(db, rows[0].id);
  });

  res.status(201).json({ user: formatUser(user) });
}

// PATCH /api/admin/users/:id  — change role, suspend/reactivate, edit name/phone
async function updateUser(req, res) {
  const { id } = req.validated.params;
  const { reason, ...changes } = req.validated.body;

  if (id === req.user.id && (changes.isActive === false || (changes.role && changes.role !== 'admin'))) {
    throw new AppError(400, 'You cannot suspend your own account or remove your own admin role');
  }

  const user = await withTransaction(async (db) => {
    const before = await db.query('SELECT id, role, is_active FROM users WHERE id = $1 FOR UPDATE', [id]);
    if (!before.rows[0]) throw new AppError(404, 'User not found');

    await db.query(
      `UPDATE users
          SET full_name = COALESCE($2, full_name),
              phone     = CASE WHEN $3::boolean THEN $4 ELSE phone END,
              role      = COALESCE($5::user_role, role),
              is_active = COALESCE($6, is_active)
        WHERE id = $1`,
      [id, changes.fullName ?? null, changes.phone !== undefined, changes.phone ?? null, changes.role ?? null, changes.isActive ?? null]
    );

    // Customers and admins are not tied to a branch
    if (changes.role && !BRANCH_ROLES.includes(changes.role)) {
      await db.query('DELETE FROM branch_staff WHERE user_id = $1', [id]);
    }

    const prev = before.rows[0];
    const ROLE_NAME = { customer: 'Customer', staff: 'Restaurant Staff', manager: 'Restaurant Manager', admin: 'System Administrator' };
    if (changes.isActive !== undefined && changes.isActive !== prev.is_active) {
      await logAudit({
        actorId: req.user.id, action: changes.isActive ? 'admin.user_reactivate' : 'admin.user_suspend', entityType: 'user', entityId: id,
        details: { from: prev.is_active ? 'Active' : 'Suspended', to: changes.isActive ? 'Active' : 'Suspended', reason: reason || null }, ip: req.ip,
      }, db);
    }
    if (changes.role && changes.role !== prev.role) {
      await logAudit({
        actorId: req.user.id, action: 'admin.user_role_change', entityType: 'user', entityId: id,
        details: { from: ROLE_NAME[prev.role], to: ROLE_NAME[changes.role], reason: reason || null }, ip: req.ip,
      }, db);
    }
    if (changes.fullName !== undefined || changes.phone !== undefined) {
      await logAudit({ actorId: req.user.id, action: 'admin.user_update', entityType: 'user', entityId: id, details: { changes }, ip: req.ip }, db);
    }

    return loadUser(db, id);
  });

  res.json({ user: formatUser(user) });
}

// PUT /api/admin/users/:id/branches  — set which branches a staff member / manager works at
async function assignBranches(req, res) {
  const { id } = req.validated.params;
  const { branchIds } = req.validated.body;

  const user = await withTransaction(async (db) => {
    const { rows } = await db.query('SELECT role FROM users WHERE id = $1', [id]);
    if (!rows[0]) throw new AppError(404, 'User not found');
    if (!BRANCH_ROLES.includes(rows[0].role)) throw new AppError(400, 'Only staff and managers can be assigned to branches');

    await setBranches(db, id, branchIds);
    await logAudit({ actorId: req.user.id, action: 'admin.user_branches', entityType: 'user', entityId: id, details: { branchIds }, ip: req.ip }, db);
    return loadUser(db, id);
  });

  res.json({ user: formatUser(user) });
}

// ---------------- Restaurants & branches ----------------

// GET /api/admin/restaurants?status=&search=  — includes pending and suspended
async function listRestaurants(req, res) {
  const { status, search } = req.validated.query;
  const params = [];
  const where = ['TRUE'];
  if (status) { params.push(status); where.push(`r.status = $${params.length}`); }
  if (search) { params.push(`%${search}%`); where.push(`r.name ILIKE $${params.length}`); }

  const { rows } = await query(
    `SELECT r.id, r.name, r.cuisine, r.description, r.status, r.created_at, r.image_url,
            COALESCE(json_agg(json_build_object('id', b.id, 'name', b.name, 'city', b.city, 'isActive', b.is_active)
                     ORDER BY b.name) FILTER (WHERE b.id IS NOT NULL), '[]') AS branches
       FROM restaurants r LEFT JOIN branches b ON b.restaurant_id = r.id
      WHERE ${where.join(' AND ')}
      GROUP BY r.id ORDER BY r.name`,
    params
  );
  res.json({
    data: rows.map((r) => ({
      id: r.id, name: r.name, cuisine: r.cuisine, description: r.description, imageUrl: r.image_url, status: r.status, branches: r.branches, createdAt: r.created_at,
    })),
  });
}

// POST /api/admin/restaurants  — register a restaurant
async function createRestaurant(req, res) {
  const { name, cuisine, description, status, imageUrl } = req.validated.body;
  const { rows } = await query(
    `INSERT INTO restaurants (name, cuisine, description, status, image_url) VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, cuisine, description, status, image_url AS "imageUrl"`,
    [name, cuisine || null, description || null, status, imageUrl || null]
  );
  await logAudit({ actorId: req.user.id, action: 'admin.restaurant_create', entityType: 'restaurant', entityId: rows[0].id, details: { name, status }, ip: req.ip });
  res.status(201).json({ restaurant: rows[0] });
}

// PATCH /api/admin/restaurants/:id  — edit or approve/suspend.
// Suspending hides it from customers; existing bookings stay visible to authorised users (report 10.8).
async function updateRestaurant(req, res) {
  const { id } = req.validated.params;
  const c = req.validated.body;
  const { rows } = await query(
    `UPDATE restaurants
        SET name        = COALESCE($2, name),
            cuisine     = CASE WHEN $3::boolean THEN $4 ELSE cuisine END,
            description = CASE WHEN $5::boolean THEN $6 ELSE description END,
            status      = COALESCE($7::restaurant_status, status),
            image_url   = CASE WHEN $8::boolean THEN $9 ELSE image_url END
      WHERE id = $1 RETURNING id, name, cuisine, description, status, image_url AS "imageUrl"`,
    [id, c.name ?? null, c.cuisine !== undefined, c.cuisine ?? null, c.description !== undefined, c.description ?? null, c.status ?? null,
     c.imageUrl !== undefined, c.imageUrl ?? null]
  );
  if (!rows[0]) throw new AppError(404, 'Restaurant not found');
  await logAudit({ actorId: req.user.id, action: 'admin.restaurant_update', entityType: 'restaurant', entityId: id, details: { ...c, ...(c.status && { to: c.status }) }, ip: req.ip });
  res.json({ restaurant: rows[0] });
}

// POST /api/admin/restaurants/:id/branches  — add a branch (manager then sets hours/tables)
async function createBranch(req, res) {
  const { id } = req.validated.params;
  const b = req.validated.body;
  const exists = await query('SELECT 1 FROM restaurants WHERE id = $1', [id]);
  if (!exists.rows[0]) throw new AppError(404, 'Restaurant not found');

  const { rows } = await query(
    `INSERT INTO branches (restaurant_id, name, address, city, phone, timezone)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, restaurant_id, name, address, city, phone, timezone, is_active`,
    [id, b.name, b.address || null, b.city || null, b.phone || null, b.timezone]
  );
  await logAudit({ actorId: req.user.id, action: 'admin.branch_create', entityType: 'branch', entityId: rows[0].id, details: { restaurantId: id, name: b.name }, ip: req.ip });
  const nb = rows[0];
  res.status(201).json({
    branch: { id: nb.id, restaurantId: nb.restaurant_id, name: nb.name, address: nb.address, city: nb.city, phone: nb.phone, timezone: nb.timezone, isActive: nb.is_active },
    nextStep: 'Assign a manager, then set opening hours and tables under /api/manage/branches/' + nb.id,
  });
}

// PATCH /api/admin/branches/:id  — activate / deactivate a branch
async function updateBranchStatus(req, res) {
  const { id } = req.validated.params;
  const { isActive } = req.validated.body;
  const { rows } = await query('UPDATE branches SET is_active = $2 WHERE id = $1 RETURNING id, name, is_active', [id, isActive]);
  if (!rows[0]) throw new AppError(404, 'Branch not found');
  await logAudit({ actorId: req.user.id, action: isActive ? 'admin.branch_activate' : 'admin.branch_deactivate', entityType: 'branch', entityId: id, ip: req.ip });
  res.json({ branch: { id: rows[0].id, name: rows[0].name, isActive: rows[0].is_active } });
}

// ---------------- Audit log (FR-14, US-16) ----------------

// GET /api/admin/audit?action=&actorId=&entityType=&from=&to=&page=&limit=
async function listAudit(req, res) {
  const { action, actorId, entityType, from, to, page, limit } = req.validated.query;
  const params = [];
  const where = ['TRUE'];
  if (action) { params.push(`${action}%`); where.push(`a.action ILIKE $${params.length}`); }
  if (actorId) { params.push(actorId); where.push(`a.actor_id = $${params.length}`); }
  if (entityType) { params.push(entityType); where.push(`a.entity_type = $${params.length}`); }
  if (from) { params.push(from); where.push(`a.created_at >= $${params.length}::date`); }
  if (to) { params.push(to); where.push(`a.created_at < $${params.length}::date + 1`); }
  const whereSql = where.join(' AND ');

  const count = await query(`SELECT count(*)::int AS total FROM audit_events a WHERE ${whereSql}`, params);
  const { rows } = await query(
    `SELECT a.id, a.action, a.entity_type, a.entity_id, a.details, a.ip_address, a.created_at,
            u.id AS actor_id, u.full_name AS actor_name, u.role AS actor_role
       FROM audit_events a LEFT JOIN users u ON u.id = a.actor_id
      WHERE ${whereSql}
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]
  );

  const total = count.rows[0].total;
  res.json({
    data: rows.map((a) => ({
      id: a.id,
      action: a.action,
      entity: { type: a.entity_type, id: a.entity_id },
      actor: a.actor_id ? { id: a.actor_id, name: a.actor_name, role: a.actor_role } : null,
      details: a.details,
      ip: a.ip_address,
      at: a.created_at,
    })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

module.exports = {
  listUsers,
  createUser,
  updateUser,
  assignBranches,
  listRestaurants,
  createRestaurant,
  updateRestaurant,
  createBranch,
  updateBranchStatus,
  listAudit,
};