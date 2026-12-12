const { Router } = require('express');
const validate = require('../middleware/validate');
const c = require('../controllers/restaurant.controller');
const s = require('../validators/restaurant.schemas');

// Public routes: customers can browse without signing in.
const restaurants = Router();
restaurants.get('/', validate({ query: s.searchQuery }), c.listRestaurants);
restaurants.get('/filters', c.getFilters);
restaurants.get('/:id', validate({ params: s.idParams }), c.getRestaurant);

const branches = Router();
branches.get('/:branchId', validate({ params: s.branchParams }), c.getBranch);
branches.get(
  '/:branchId/availability',
  validate({ params: s.branchParams, query: s.availabilityQuery }),
  c.getBranchAvailability
);

module.exports = { restaurants, branches };
