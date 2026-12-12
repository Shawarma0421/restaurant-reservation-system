const { Router } = require('express');
const { query } = require('../db/pool');

const router = Router();

router.get('/health', async (req, res) => {
  await query('SELECT 1');
  res.json({ status: 'ok', database: 'connected', time: new Date().toISOString() });
});

// Step 2 — accounts
router.use('/auth', require('./auth.routes'));

// Step 3 — public restaurant discovery
const restaurantRoutes = require('./restaurant.routes');
router.use('/restaurants', restaurantRoutes.restaurants);
router.use('/branches', restaurantRoutes.branches);

// Step 4 — customer reservations + notifications
const reservationRoutes = require('./reservation.routes');
router.use('/reservations', reservationRoutes.reservations);
router.use('/notifications', reservationRoutes.notifications);

// Step 5 — staff / manager daily operations
router.use('/staff', require('./staff.routes'));

// Step 6 — manager configuration & reports, admin
router.use('/manage', require('./manage.routes'));
router.use('/admin', require('./admin.routes'));

module.exports = router;
