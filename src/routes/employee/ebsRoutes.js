const express = require('express');
const router = express.Router();
const { authenticate, isEmployee } = require('../../middlewares/authMiddleware');
const { getData, exportToExcel, exportToPDF} = require('../../controllers/employee/ebsController');

// Get all companies (simplified without pagination)
router.get(
  '/getData',
  authenticate,
  isEmployee,
  getData
);

router.get(
  '/export/pdf',
  authenticate,
  isEmployee,
  exportToPDF
);

router.get(
  '/export/excel',
  authenticate,
  isEmployee,
  exportToExcel
);


module.exports = router;
