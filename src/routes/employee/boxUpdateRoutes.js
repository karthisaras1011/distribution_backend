const express = require('express');
const router = express.Router();
const { authenticate, isEmployee } = require('../../middlewares/authMiddleware');
const { getData, exportGetData, updateReturns, insertCredit, deleteReturns,getEbs, batchSearch, insertEbs, updateEbs, deleteEbs} = require('../../controllers/employee/boxUpdateController');

// Get all companies (simplified without pagination)
router.get('/get', authenticate, isEmployee, getData);
router.get('/export/box', authenticate, isEmployee, exportGetData);
router.put('/update', authenticate, isEmployee, updateReturns);
router.post('/insert/credit', authenticate, isEmployee, insertCredit);
router.delete('/delete', authenticate, isEmployee, deleteReturns);


router.get('/batch/search', authenticate, isEmployee, batchSearch);

// EBS Edit   (get & insert salable = 0)
router.get('/get/ebs', authenticate, isEmployee, getEbs);
router.post('/insert/ebs', authenticate, isEmployee, insertEbs);
router.put('/update/ebs', authenticate, isEmployee, updateEbs);
router.delete('/delete/ebs', authenticate, isEmployee, deleteEbs);

// Salable Edit   (get & insert salable = 1)
router.get('/get/salable', authenticate, isEmployee, getEbs);   
router.post('/insert/salable', authenticate, isEmployee, insertEbs);
router.put('/update/salable', authenticate, isEmployee, updateEbs);
router.delete('/delete/salable', authenticate, isEmployee, deleteEbs);
module.exports = router;
