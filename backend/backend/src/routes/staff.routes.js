const { Router } = require('express');
const validate = require('../middleware/validate');
const { authenticate, authorize, requireBranchAccess } = require('../middleware/auth');
const c = require('../controllers/staff.controller');
const s = require('../validators/staff.schemas');

// Restaurant-side routes. Staff and managers only see branches they are assigned to;
// admin can see all branches (report 2.4).
const router = Router();
router.use(authenticate, authorize('staff', 'manager', 'admin'));

router.get('/branches', c.myBranches);

// Everything below is scoped to one branch and checked by requireBranchAccess
const branch = Router({ mergeParams: true });
branch.use(requireBranchAccess('branchId'));

branch.get('/reservations', validate({ params: s.branchParams, query: s.listQuery }), c.listBranchReservations);
branch.get('/reservations/:reference', validate({ params: s.branchRefParams }), c.getBranchReservation);
branch.patch(
  '/reservations/:reference/status',
  validate({ params: s.branchRefParams, body: s.statusSchema }),
  c.updateReservationStatus
);
branch.patch(
  '/reservations/:reference/table',
  validate({ params: s.branchRefParams, body: s.tableSchema }),
  c.reassignTable
);
branch.get('/tables/schedule', validate({ params: s.branchParams, query: s.dateQuery }), c.tableSchedule);

router.use('/branches/:branchId', branch);

module.exports = router;
