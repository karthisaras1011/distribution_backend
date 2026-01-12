const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const {
  getAllCompanies,
  checkCompanyName,
  checkReferenceId,
  createCompany,
  updateCompany,
  deleteCompany,
  toggleCompanyStatus,
  getNextCompanyIdController,
  toggleBookingStatus
  
} = require('../../controllers/admin/companyController');
const { body, param, query } = require('express-validator');

// Simplified validation rules
const companyValidationRules = [
  body('company_name').notEmpty().withMessage('Company name is required'),
  body('product_type').notEmpty().withMessage('Product type is required'),
  body('company_email').isEmail().withMessage('Valid email is required'),
  body('reference_id').notEmpty().withMessage('Reference ID is required'),
  body('company_status').optional().isInt({ min: 0, max: 1 }).withMessage('Status must be 0 or 1'),
  body('company_mobile')
    .isInt().withMessage('Mobile must be a number')
    .isLength({ min: 10, max: 10 }).withMessage('Mobile must be 10 digits')
];

// Get all companies
router.get(
  '/getCompanyTable',
  authenticate,
  isAdmin,
  getAllCompanies
);

// Get next company ID
router.get(
  '/next-company-id',
  authenticate,
  isAdmin,
  getNextCompanyIdController
);

// Duplicate check endpoints
router.get(
  '/check-name',
  authenticate,
  isAdmin,
  [
    query('name').notEmpty().withMessage('Name parameter is required')
  ],
  checkCompanyName
);

router.get(
  '/check-ref',
  authenticate,
  isAdmin,
  [
    query('ref').notEmpty().withMessage('Reference parameter is required')
  ],
  checkReferenceId
);

// Create new company
router.post(
  '/addCompany',
  authenticate,
  isAdmin,
  companyValidationRules,
  createCompany
);

// Update company
router.put(
  '/updateCompany/:id',
  authenticate,
  isAdmin,
  [
    param('id').isInt().withMessage('Invalid company ID'),
    ...companyValidationRules
  ],
  updateCompany
);

// Delete company (using status change to 0)
router.delete(
  '/deleteCompany/:id',
  authenticate,
  isAdmin,
  [
    param('id').isInt().withMessage('Invalid company ID')
  ],
  deleteCompany
);

// Toggle company status
router.patch(
  '/:id/status',
  authenticate,
  isAdmin,
  [
    param('id').isInt().withMessage('Invalid company ID'),
    body('status')
      .isInt({ min: 0, max: 1 })
      .withMessage('Status must be 0 (inactive) or 1 (active)')
  ],
  toggleCompanyStatus
);

// Toggle booking status - CORRECTED ENDPOINT
router.patch('/booking', authenticate, isAdmin, toggleBookingStatus);

module.exports = router;