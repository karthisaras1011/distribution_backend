const express = require('express');
const router = express.Router();
const { authenticate, isEmployee } = require('../../middlewares/authMiddleware');
const { getInvoiceData,deleteInvoice, AddSales} = require('../../controllers/employee/salesController');

// Get all companies (simplified without pagination)
router.get('/getInvoiceData', authenticate, isEmployee, getInvoiceData);

router.post('/add-sales',authenticate,isEmployee,AddSales);

router.delete('/deleteInvoice', authenticate, isEmployee, deleteInvoice);

module.exports = router;
