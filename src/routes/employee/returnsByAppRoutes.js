const express = require('express');
const router = express.Router();
const { authenticate, isEmployee } = require('../../middlewares/authMiddleware');
const { getReturnsData, updateReturnsData } = require('../../controllers/employee/returnsByAppController');

// Get all customers
router.get('/get', authenticate, isEmployee, getReturnsData);

// Update return approval
router.put('/update/:returnId', authenticate, isEmployee, updateReturnsData);

module.exports = router;