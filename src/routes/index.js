const express = require('express');
const router = express.Router();
const authRoutes = require('./authRoutes');
const adminRoutes = require('./admin');
const employeeRoutes = require('./employee');
const superAdminRoutes = require('./superAdmin/superAdminRoutes');


router.use('/auth', authRoutes);
router.use('/admin', adminRoutes);
router.use('/employee', employeeRoutes);

router.use('/super-admin', superAdminRoutes);

// Test route
router.get('/', (req, res) => {
    res.send('Pharma Backend API is running');
});

module.exports = router;