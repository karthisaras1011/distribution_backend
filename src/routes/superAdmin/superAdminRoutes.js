// routes/employee/index.js
const express = require('express');
const { dashBoardCompany, dashBoardCustomer, dashBoardSales, dashCompanySales, dashBoardRecentYearsSales } = require('../../controllers/superAdmin/superAdminController');
const router = express.Router();
 
 
 
// Mount all employee routes
router.get('/dashboard-company', dashBoardCompany);
router.get('/dashboard-customer', dashBoardCustomer);
router.get('/dashboard-sales', dashBoardSales);
router.get('/dashboard-recentYear-sales', dashBoardRecentYearsSales);
router.post('/dashboard-company-sales', dashCompanySales);
 
module.exports = router;