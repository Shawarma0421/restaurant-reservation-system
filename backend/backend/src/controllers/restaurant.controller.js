const { query } = require('../db/pool');
const AppError = require('../utils/AppError');
const { getAvailability } = require('../services/availability.service');

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// GET /api/restaurants?search=&cuisine=&city=&page=&limit=   (FR-03, US-03)
async function listRestaurants(req, res) {
  const { search, cuisine, city, page, limit } = req.validated.query;
  const offset = (page - 1) * limit;

  const where = [`r.status = 'active'`, `EXISTS (SELECT 1 FROM branches b WHERE b.restaurant_id = r.id AND b.is_active)`];
  const params = [];

  if (search) {
    params.push(`%${search}%`);
    where.push(`(r.name ILIKE $${params.length} OR r.cuisine ILIKE $${params.length})`);
  }
  if (cuisine) {
    params.push(cuisine);
    where.push(`LOWER(r.cuisine) = LOWER($${params.length})`);
  }
  if (city) {
    params.push(city);
    where.push(`EXISTS (SELECT 1 FROM branches b WHERE b.restaurant_id = r.id AND b.is_active
                         AND LOWER(b.city) = LOWER($${params.length}))`);
  }

  const whereSql = where.join(' AND ');

  const countResult = await query(`SELECT count(*)::int AS total FROM restaurants r WHERE ${whereSql}`, params);

  const { rows } = await query(
    `SELECT r.id, r.name, r.cuisine, r.description, r.image_url AS "imageUrl",
            COALESCE(json_agg(json_build_object('id', b.id, 'name', b.name, 'city', b.city)
                     ORDER BY b.name) FILTER (WHERE b.id IS NOT NULL), '[]') AS branches
       FROM restaurants r
       LEFT JOIN branches b ON b.restaurant_id = r.id AND b.is_active
      WHERE ${whereSql}
      GROUP BY r.id
      ORDER BY r.name
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  );

  const total = countResult.rows[0].total;
  res.json({
    data: rows,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

// GET /api/restaurants/filters  — values for the cuisine/city dropdowns
async function getFilters(req, res) {
  const cuisines = await query(
    `SELECT DISTINCT cuisine FROM restaurants
      WHERE status = 'active' AND cuisine IS NOT NULL ORDER BY cuisine`
  );
  const cities = await query(
    `SELECT DISTINCT b.city FROM branches b JOIN restaurants r ON r.id = b.restaurant_id
      WHERE r.status = 'active' AND b.is_active AND b.city IS NOT NULL ORDER BY b.city`
  );
  res.json({
    cuisines: cuisines.rows.map((r) => r.cuisine),
    cities: cities.rows.map((r) => r.city),
  });
}

// GET /api/restaurants/:id   (FR-04, US-04)
async function getRestaurant(req, res) {
  const { id } = req.validated.params;

  const { rows } = await query(
    `SELECT id, name, cuisine, description, image_url AS "imageUrl" FROM restaurants WHERE id = $1 AND status = 'active'`,
    [id]
  );
  if (!rows[0]) throw new AppError(404, 'Restaurant not found');

  const branches = await query(
    `SELECT id FROM branches WHERE restaurant_id = $1 AND is_active ORDER BY name`,
    [id]
  );
  const branchDetails = await Promise.all(branches.rows.map((b) => loadBranch(b.id)));

  res.json({ ...rows[0], branches: branchDetails });
}

// GET /api/branches/:branchId
async function getBranch(req, res) {
  const branch = await loadBranch(req.validated.params.branchId);
  if (!branch) throw new AppError(404, 'Restaurant branch not found');
  res.json(branch);
}

// GET /api/branches/:branchId/availability?date=YYYY-MM-DD&partySize=2   (FR-04, US-05)
async function getBranchAvailability(req, res) {
  const { branchId } = req.validated.params;
  const { date, partySize, area } = req.validated.query;
  res.json(await getAvailability(branchId, date, partySize, area || null));
}

// Public branch info: details, opening hours and the booking rules customers need to know.
async function loadBranch(branchId) {
  const { rows } = await query(
    `SELECT b.id, b.restaurant_id, r.name AS restaurant_name, r.cuisine,
            b.name, b.address, b.city, b.phone, b.timezone,
            b.auto_confirm, b.default_duration_minutes, b.booking_window_days,
            b.min_notice_minutes, b.max_party_size, b.cancellation_cutoff_hours
       FROM branches b
       JOIN restaurants r ON r.id = b.restaurant_id
      WHERE b.id = $1 AND b.is_active AND r.status = 'active'`,
    [branchId]
  );
  const b = rows[0];
  if (!b) return null;

  const hours = await query(
    `SELECT day_of_week, name, to_char(open_time, 'HH24:MI') AS open, to_char(close_time, 'HH24:MI') AS close
       FROM branch_hours WHERE branch_id = $1 ORDER BY day_of_week, open_time`,
    [branchId]
  );

  const openingHours = DAY_NAMES.map((day, i) => ({
    dayOfWeek: i,
    day,
    periods: hours.rows.filter((h) => h.day_of_week === i).map((h) => ({ name: h.name, open: h.open, close: h.close })),
  }));

  return {
    id: b.id,
    restaurantId: b.restaurant_id,
    restaurantName: b.restaurant_name,
    cuisine: b.cuisine,
    name: b.name,
    address: b.address,
    city: b.city,
    phone: b.phone,
    timezone: b.timezone,
    openingHours,
    bookingPolicy: {
      confirmation: b.auto_confirm ? 'automatic' : 'staff_approval',
      durationMinutes: b.default_duration_minutes,
      bookingWindowDays: b.booking_window_days,
      minNoticeMinutes: b.min_notice_minutes,
      maxPartySize: b.max_party_size,
      cancellationCutoffHours: b.cancellation_cutoff_hours,
    },
  };
}

module.exports = { listRestaurants, getFilters, getRestaurant, getBranch, getBranchAvailability };