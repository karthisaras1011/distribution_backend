const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const { getEmployees, getCompanies, getCustomers, getLRUpdates, getReturns, getCovers} = require('../../controllers/admin/dashboardController');

router.get('/employees', authenticate, isAdmin, getEmployees);
router.get('/companies', authenticate, isAdmin, getCompanies);
router.get('/customers', authenticate, isAdmin, getCustomers);
router.get('/lr', authenticate, isAdmin, getLRUpdates);
router.get('/returns', authenticate, isAdmin, getReturns);
router.get('/cover', authenticate, isAdmin, getCovers);

module.exports = router;