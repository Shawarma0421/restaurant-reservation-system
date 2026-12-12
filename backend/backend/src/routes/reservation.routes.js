const { Router } = require('express');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const c = require('../controllers/reservation.controller');
const s = require('../validators/reservation.schemas');

// Customer reservations
const reservations = Router();
reservations.use(authenticate, authorize('customer'));

reservations.post('/', validate({ body: s.createReservationSchema }), c.createReservation);
reservations.get('/my', validate({ query: s.myReservationsQuery }), c.listMyReservations);
reservations.get('/my/:reference', validate({ params: s.referenceParams }), c.getMyReservation);
reservations.patch('/my/:reference', validate({ params: s.referenceParams, body: s.editReservationSchema }), c.editMyReservation);
reservations.post(
  '/my/:reference/cancel',
  validate({ params: s.referenceParams, body: s.cancelSchema }),
  c.cancelMyReservation
);

// Notifications (any signed-in user)
const notifications = Router();
notifications.use(authenticate);
notifications.get('/', c.listNotifications);
notifications.post('/read-all', c.markAllNotificationsRead);
notifications.patch('/:id/read', validate({ params: s.notificationParams }), c.markNotificationRead);

module.exports = { reservations, notifications };