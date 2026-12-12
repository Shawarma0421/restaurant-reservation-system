const { Router } = require('express');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const c = require('../controllers/admin.controller');
const s = require('../validators/admin.schemas');

// System administrator only (report 2.4)
const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/users', validate({ query: s.listUsersQuery }), c.listUsers);
router.post('/users', validate({ body: s.createUserSchema }), c.createUser);
router.patch('/users/:id', validate({ params: s.idParams, body: s.updateUserSchema }), c.updateUser);
router.put('/users/:id/branches', validate({ params: s.idParams, body: s.branchAssignSchema }), c.assignBranches);

router.get('/restaurants', validate({ query: s.listRestaurantsQuery }), c.listRestaurants);
router.post('/restaurants', validate({ body: s.createRestaurantSchema }), c.createRestaurant);
router.patch('/restaurants/:id', validate({ params: s.idParams, body: s.updateRestaurantSchema }), c.updateRestaurant);
router.post('/restaurants/:id/branches', validate({ params: s.idParams, body: s.createBranchSchema }), c.createBranch);
router.patch('/branches/:id', validate({ params: s.idParams, body: s.updateBranchStatusSchema }), c.updateBranchStatus);

router.get('/audit', validate({ query: s.auditQuery }), c.listAudit);

module.exports = router;
