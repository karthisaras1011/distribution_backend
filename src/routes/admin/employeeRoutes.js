const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const { getEmployee, updateEmployee, insertEmployee, deleteEmployee, statusEmployee, getDesignations, createDesignation,
  updateDesignation, deleteDesignation} = require('../../controllers/admin/employeeController');

router.get('/get', authenticate, isAdmin, getEmployee);
router.put('/update', authenticate, isAdmin, updateEmployee);
router.put('/status', authenticate, isAdmin, statusEmployee);
router.post('/insert', authenticate, isAdmin, insertEmployee);
router.delete('/delete', authenticate, isAdmin, deleteEmployee);

// Designation
router.get('/get/desig', authenticate, isAdmin, getDesignations);
router.post('/insert/desig', authenticate, isAdmin, createDesignation);
router.put('/update/desig', authenticate, isAdmin, updateDesignation);
router.delete('/delete/desig', authenticate, isAdmin, deleteDesignation);



module.exports = router;