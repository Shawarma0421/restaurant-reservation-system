const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config/env');
const { query } = require('../db/pool');
const AppError = require('../utils/AppError');

// Verifies the Bearer token and loads the CURRENT user from the database.
// Role and active status come from the DB, never from the browser (report 10.9).
async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new AppError(401, 'Authentication required'));
  }

  let payload;
  try {
    payload = jwt.verify(token, jwtSecret);
  } catch {
    return next(new AppError(401, 'Invalid or expired session. Please sign in again.'));
  }

  const { rows } = await query(
    `SELECT id, full_name, email, phone, role, is_active
       FROM users WHERE id = $1`,
    [payload.sub]
  );
  const user = rows[0];
  if (!user) return next(new AppError(401, 'Account no longer exists'));
  if (!user.is_active) return next(new AppError(403, 'Account is suspended'));

  // Staff and managers: load the branches they are assigned to
  if (user.role === 'staff' || user.role === 'manager') {
    const res2 = await query('SELECT branch_id FROM branch_staff WHERE user_id = $1', [user.id]);
    user.branchIds = res2.rows.map((r) => r.branch_id);
  } else {
    user.branchIds = [];
  }

  req.user = user;
  next();
}

// Allows only the listed roles. Usage: authorize('manager', 'admin')
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new AppError(401, 'Authentication required'));
    if (!roles.includes(req.user.role)) {
      return next(new AppError(403, 'You do not have permission to perform this action'));
    }
    next();
  };
}

// Checks that staff/manager is assigned to the branch in the URL (:branchId).
// Admin may access all branches. Usage: requireBranchAccess('branchId')
function requireBranchAccess(paramName = 'branchId') {
  return (req, res, next) => {
    const branchId = Number(req.params[paramName]);
    if (!Number.isInteger(branchId)) return next(new AppError(400, 'Invalid branch id'));
    if (req.user.role === 'admin') return next();
    if (!req.user.branchIds.includes(branchId)) {
      // 404 instead of 403 so other restaurants' data is not revealed
      return next(new AppError(404, 'Branch not found'));
    }
    next();
  };
}

module.exports = { authenticate, authorize, requireBranchAccess };
