const { Router } = require('express');
const { query } = require('../db/pool');
const { authenticate, authorize } = require('../middleware/auth');

const router = Router();

router.get('/health', async (req, res) => {
  await query('SELECT 1');
  res.json({ status: 'ok', database: 'connected', time: new Date().toISOString() });
});

router.use('/auth', require('./auth.routes'));

const restaurantRoutes = require('./restaurant.routes');
router.use('/restaurants', restaurantRoutes.restaurants);
router.use('/branches', restaurantRoutes.branches);

const reservationRoutes = require('./reservation.routes');
router.use('/reservations', reservationRoutes.reservations);
router.use('/notifications', reservationRoutes.notifications);

router.use('/staff', require('./staff.routes'));

// Temporary role-check routes for testing Step 2 (remove later)
router.get('/test/customer', authenticate, authorize('customer'), (req, res) => res.json({ ok: true, role: req.user.role }));
router.get('/test/staff',    authenticate, authorize('staff', 'manager'), (req, res) => res.json({ ok: true, role: req.user.role }));
router.get('/test/manager',  authenticate, authorize('manager'), (req, res) => res.json({ ok: true, role: req.user.role }));
router.get('/test/admin',    authenticate, authorize('admin'), (req, res) => res.json({ ok: true, role: req.user.role }));

module.exports = router;
