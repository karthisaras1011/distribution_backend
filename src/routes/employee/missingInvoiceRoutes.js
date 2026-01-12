const express = require('express');
const router = express.Router();
const { authenticate, isEmployee } = require('../../middlewares/authMiddleware');
const { getMissing} = require('../../controllers/employee/missingInvoiceController');

// Get all companies (simplified without pagination)
router.get('/invoices/get', authenticate, isEmployee, getMissing);


module.exports = router;
