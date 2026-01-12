const express = require('express');
const router = express.Router();
const multer = require('multer');
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const { getMaterialsData, exportAll, searchExport, materialsImport } = require('../../controllers/admin/materials_ebs_Controller');

// Configure multer for file upload with optimizations
const storage = multer.memoryStorage();
const upload = multer({ 
  storage: storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
        file.mimetype === 'application/vnd.ms-excel' ||
        file.mimetype === 'application/vnd.ms-excel.sheet.macroEnabled.12') {
      cb(null, true);
    } else {
      cb(new Error('Only Excel files are allowed'), false);
    }
  },
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB limit for large files
  }
});

// Get all materials with pagination and search
router.get('/get/data', authenticate, isAdmin, getMaterialsData);

// // Export all materials
router.get('/exportAll', authenticate, isAdmin, exportAll);

// // Company based export
router.get('/search/export', authenticate, isAdmin, searchExport);

// // Import materials from Excel
router.post('/upload', authenticate, isAdmin, upload.single('file'), materialsImport);

module.exports = router;