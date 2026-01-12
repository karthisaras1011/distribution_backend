const express = require('express');
const router = express.Router();
const multer = require('multer');
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const {
  getNextCustomerId,
  checkDuplicateCustomerName,
  createCustomer,
  getCustomers,
  updateCustomerStatus,
  updateAppDeliveryStatus,
  getCustomerCompanies,
  searchCompaniesByName,
  checkUniqueIdExists,
  addCustomerCompany,
  removeCustomerCompany,
  updateCustomer,
  deleteCustomer,
  exportCustomers,
  getCompaniesList,
  getRoutes,
  bulkInsertUpdateCustomers,
  bulkUpdateCustomers
} = require('../../controllers/admin/customerController');
const { body, param, query } = require('express-validator');

// Customer validation rules
const customerValidationRules = [
  body('customer_name').notEmpty().withMessage('Customer name is required')
    .isLength({ max: 100 }).withMessage('Name must be less than 100 characters'),
  body('customer_email').isEmail().withMessage('Valid email is required')
    .isLength({ max: 100 }).withMessage('Email must be less than 100 characters'),
  body('customer_mobile').isLength({ min: 10, max: 10 }).withMessage('Mobile must be 10 digits')
    .isNumeric().withMessage('Mobile must contain only numbers'),
  body('address_line1').notEmpty().withMessage('Address line 1 is required')
    .isLength({ max: 200 }).withMessage('Address must be less than 200 characters'),
  body('address_line2').optional().isLength({ max: 200 }).withMessage('Address must be less than 200 characters'),
  body('address_line3').optional().isLength({ max: 200 }).withMessage('Address must be less than 200 characters'),
  body('customer_city').notEmpty().withMessage('City is required')
    .isLength({ max: 50 }).withMessage('City must be less than 50 characters'),
  body('customer_pincode').isLength({ min: 6, max: 6 }).withMessage('Pincode must be 6 digits')
    .isNumeric().withMessage('Pincode must contain only numbers'),
  // body('GSTIN')
  //   .notEmpty().withMessage('GSTIN is required')
  //   .isLength({ min: 15, max: 15 }).withMessage('GSTIN must be exactly 15 characters')
  //   .matches(/^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{15}$/).withMessage('Invalid GSTIN format (e.g. 22AAAAA0000A1Z5)'),
  body('purchase_product_type').isIn(['PHARMA', 'ELECTRICAL', 'ELECTRONICS'])
    .withMessage('Invalid product type')
];

// Query parameter validation for getCustomers
const customerQueryValidation = [
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  query('pageSize').optional().isInt({ min: 1, max: 100 }).withMessage('Page size must be between 1-100'),
  query('sortBy').optional().isIn(['customer_id', 'customer_name', 'customer_email', 'customer_city', 'purchase_product_type', 'created_at'])
    .withMessage('Invalid sort field'),
  query('sortOrder').optional().isIn(['ASC', 'DESC']).withMessage('Sort order must be ASC or DESC'),
  query('status').optional().isIn(['active', 'inactive', '']).withMessage('Invalid status filter'),
  query('productType').optional().isIn(['PHARMA', 'ELECTRICAL', 'ELECTRONICS', '']).withMessage('Invalid product type filter')
];

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const validFileTypes = [
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/octet-stream'
    ];
    
    const isValidFile = validFileTypes.includes(file.mimetype) || 
                       ['.xls', '.xlsx'].some(ext => file.originalname.endsWith(ext));
    
    if (isValidFile) {
      cb(null, true);
    } else {
      cb(new Error('Only Excel files (.xls, .xlsx) are allowed'), false);
    }
  }
});

// Customer ID generation
router.get(
  '/nextCustomerId',
  authenticate,
  isAdmin,
  getNextCustomerId
);

// Get customers with pagination and filters
router.get(
  '/getCustomers',
  authenticate,
  customerQueryValidation,
  getCustomers
);

// Create new customer
router.post(
  '/',
  authenticate,
  isAdmin,
  customerValidationRules,
  createCustomer
);

// Check Customer Exist or Not
router.get(
  '/check-name',
  authenticate,
  isAdmin,
  [
    query('name').notEmpty().withMessage('Customer name is required'),
    query('customerId').optional().isString()
  ],
  checkDuplicateCustomerName
);

// Update customer status
router.patch(
  '/:customerId/status',
  authenticate,
  isAdmin,
  [
    param('customerId').notEmpty().withMessage('Customer ID is required'),
    body('status').isBoolean().withMessage('Status must be a boolean value')
  ],
  updateCustomerStatus
);

// Update app delivery status
router.patch(
  '/:customerId/app-delivery',
  authenticate,
  isAdmin,
  [
    param('customerId').notEmpty().withMessage('Customer ID is required'),
    body('status').isBoolean().withMessage('Status must be a boolean value')
  ],
  updateAppDeliveryStatus
);

// Get customer's companies
router.get(
  '/:customerId/companies',
  authenticate,
  isAdmin,
  [
    param('customerId').notEmpty().withMessage('Customer ID is required')
  ],
  getCustomerCompanies
);

// Search companies by name
router.get(
  '/search-companies',
  authenticate,
  isAdmin,
  [
    query('name').notEmpty().withMessage('Company name is required')
  ],
  searchCompaniesByName
);

// Check if unique ID exists
router.get(
  '/check-unique-id',
  authenticate,
  isAdmin,
  [
    query('uniqueId').notEmpty().withMessage('Unique ID is required')
  ],
  checkUniqueIdExists
);

// Add company to customer
router.post(
  '/:customerId/companies',
  authenticate,
  isAdmin,
  [
    param('customerId').notEmpty().withMessage('Customer ID is required'),
    body('company_name').notEmpty().withMessage('Company name is required'),
    body('unique_id').notEmpty().withMessage('Unique ID is required')
  ],
  addCustomerCompany
);

// Remove company from customer
router.delete(
  '/:customerId/companies/:uniqueId',
  authenticate,
  isAdmin,
  [
    param('customerId').notEmpty().withMessage('Customer ID is required'),
    param('uniqueId').notEmpty().withMessage('Unique ID is required')
  ],
  removeCustomerCompany
);

// Update customer
router.put(
  '/:customerId',
  authenticate,
  isAdmin,
  [
    param('customerId').notEmpty().withMessage('Customer ID is required'),
    ...customerValidationRules
  ],
  updateCustomer
);

// Delete customer
router.delete(
  '/deleteCustomer/:customerId',
  authenticate,
  isAdmin,
  [
    param('customerId').notEmpty().withMessage('Customer ID is required')
  ],
  deleteCustomer
);

// Add this route to your customerRoutes.js
router.get(
  '/export',
  authenticate,
  isAdmin,
  [
    query('company').notEmpty().withMessage('Company name is required')
  ],
  exportCustomers
);

router.get(
  '/companies',
  authenticate,
  isAdmin,
  getCompaniesList
);

// Bulk update customers route
router.post(
  '/bulk-update',
  authenticate,
  isAdmin,
  upload.single('file'),
  (err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({
        success: false,
        message: err.message,
        code: err.code
      });
    } else if (err) {
      return res.status(400).json({
        success: false,
        message: err.message
      });
    }
    next();
  },
  bulkUpdateCustomers
);

// Customer ID generation
router.get(
  '/get/routes',
  authenticate,
  isAdmin,
  getRoutes
);


// Bulk Insert & update customers route
router.post(
  '/bulk/insert/update',
  authenticate,
  isAdmin,
  upload.single('file'),
  (err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({
        success: false,
        message: err.message,
        code: err.code
      });
    } else if (err) {
      return res.status(400).json({
        success: false,
        message: err.message
      });
    }
    next();
  },
  bulkInsertUpdateCustomers
);


module.exports = router;