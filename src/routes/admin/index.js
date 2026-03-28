// routes/admin/index.js
const express = require('express');
const router = express.Router();

// Import all admin route files
const companyRoutes = require('./companyRoutes');
const customerRoutes = require('./customerRoutes');
const returnsRoutes = require('./returnsRoutes');
const materials_ebs_Routes = require('./materials_ebs_Routes');
const inwardCoverRoutes = require('./inwardCoverRoutes');
const lrupdateRoutes = require('./lrupdateRoutes');
const manageAdminRoutes = require('./manageAdminRoutes');
const manageEmployeesRoutes = require('./manageEmployeesRoutes');
const routingRoutes = require('./routingRoutes');
const vehicleRoutes = require('./vehicleRoutes');
const employeeRoutes = require('./employeeRoutes');
const transportRoutes = require('./transportRoutes');
const vehicle_movementsRoutes = require('./vehicle_movementsRoutes');
const caseUpdateRoutes = require('./caseUpdateRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const faqRoutes = require('./faqRoutes');

// Mount all admin routes
router.use('/company', companyRoutes);
router.use('/customer', customerRoutes);
router.use('/returns', returnsRoutes);
router.use('/materials', materials_ebs_Routes);
router.use('/inward/cover', inwardCoverRoutes);
router.use('/lrupdate', lrupdateRoutes);
router.use('/manage/admin', manageAdminRoutes);
router.use('/manage/employees', manageEmployeesRoutes);
router.use('/vehicle', vehicleRoutes);
router.use('/routes', routingRoutes);
router.use('/employee', employeeRoutes);
router.use('/transport', transportRoutes);
router.use('/movements', vehicle_movementsRoutes);
router.use('/case/update', caseUpdateRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/faq', faqRoutes);

module.exports = router;