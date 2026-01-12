const express = require('express');
const router = express.Router();
const { authenticate, isEmployee } = require('../../middlewares/authMiddleware');
const { getAllCompanies} = require('../../controllers/authController');

// Get all companies (simplified without pagination)
router.get(
  '/getCompanyTable',
  authenticate,
  isEmployee,
  getAllCompanies
);
module.exports = router;