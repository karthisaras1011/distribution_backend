const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const { 
  createIssue, 
  getAllIssues, 
  getIssueById,
  
  deleteIssue 
} = require('../../controllers/admin/faqController');
const upload = require('../../middlewares/upload');

// Routes
router.post('/insert', authenticate, isAdmin, upload.single('screenshot'), createIssue);
router.get('/issues', authenticate, isAdmin, getAllIssues);
router.get('/issues/:id', authenticate, isAdmin, getIssueById);

router.delete('/issues/:id', authenticate, isAdmin, deleteIssue);

module.exports = router;