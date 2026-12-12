const { Router } = require('express');
const validate = require('../middleware/validate');
const { authenticate, authorize, requireBranchAccess } = require('../middleware/auth');
const c = require('../controllers/manage.controller');
const s = require('../validators/manage.schemas');

// Manager routes: settings, tables, reports and staff for the manager's own branches.
// Admin may use them for any branch.
const router = Router();
router.use(authenticate, authorize('manager', 'admin'));

const branch = Router({ mergeParams: true });
branch.use(requireBranchAccess('branchId'));

branch.get('/', validate({ params: s.branchParams }), c.getSettings);
branch.patch('/', validate({ params: s.branchParams, body: s.updateBranchSchema }), c.updateSettings);
branch.patch('/restaurant', validate({ params: s.branchParams, body: s.restaurantProfileSchema }), c.updateRestaurantProfile);
branch.put('/hours', validate({ params: s.branchParams, body: s.hoursSchema }), c.replaceHours);

branch.get('/tables', validate({ params: s.branchParams }), c.listTables);
branch.post('/tables', validate({ params: s.branchParams, body: s.createTableSchema }), c.createTable);
branch.patch('/tables/:tableId', validate({ params: s.tableParams, body: s.updateTableSchema }), c.updateTable);

branch.get('/reports', validate({ params: s.branchParams, query: s.reportQuery }), c.getReport);

branch.get('/staff', validate({ params: s.branchParams }), c.listStaff);
branch.post('/staff', validate({ params: s.branchParams, body: s.createStaffSchema }), c.createStaff);
branch.post('/staff/assign', validate({ params: s.branchParams, body: s.assignStaffSchema }), c.assignExistingStaff);
branch.delete('/staff/:userId', validate({ params: s.staffParams }), c.removeStaff);

router.use('/branches/:branchId', branch);

module.exports = router;