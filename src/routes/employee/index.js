// routes/employee/index.js
const express = require('express');
const router = express.Router();

// Import all employee route files
const companyLoginRoutes = require('./companyLoginRoutes');
const salesRoutes = require('./salesRoutes');
const lrupdateRoutes = require('./lrupdateRoutes');
const ebs = require('./ebsRoutes');
const returnRoutes= require('./returnsRoutes');
const returnByAppRoutes= require('./returnsByAppRoutes');
const boxUpdateRoutes= require('./boxUpdateRoutes');
const inwardCoverRoutes= require('./inwardCoverRoutes');
const salableRoutes= require('./salableRoutes');
const missingInvoiceRoutes= require('./missingInvoiceRoutes');



// Mount all employee routes
router.use('/companies-login', companyLoginRoutes);
router.use('/sales', salesRoutes);
router.use('/lrupdate', lrupdateRoutes);
router.use('/ebs', ebs);
router.use('/return', returnRoutes);
router.use('/returns/byapp', returnByAppRoutes);
router.use('/box_update', boxUpdateRoutes);
router.use('/inward/cover', inwardCoverRoutes);
router.use('/salable', salableRoutes);
router.use('/missing', missingInvoiceRoutes);


module.exports = router;