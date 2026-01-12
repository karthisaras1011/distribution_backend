const express = require('express');
const   router = express.Router();
const { authenticate, isEmployee } = require('../../middlewares/authMiddleware');
const { getCustomers, getTransport, getBoxNo, insertReturns,getReturnsData, exportCurrentPage, exportAllData } = require('../../controllers/employee/returnsController');

// Get all customers
router.get('/customers', authenticate, getCustomers);
// Get all transport
router.get('/transport', authenticate, getTransport);
// Get auto-generated box number
router.get('/boxno', authenticate, isEmployee,getBoxNo);
// Create new return
router.post('/insert', authenticate, isEmployee,insertReturns);


// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

router.get('/get-data', authenticate, isEmployee, getReturnsData);

router.get('/export/current',authenticate, isEmployee, exportCurrentPage);

router.get('/export/all',authenticate, isEmployee, exportAllData); 


module.exports = router; 