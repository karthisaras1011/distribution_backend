const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const { getReturnsData, exportCurrentPage, exportAllData, deleteReturn, updateReturn, insertCredit, deleteCredit} = require('../../controllers/admin/returnsController');

// Get all companies
router.get('/get-data', authenticate, isAdmin, getReturnsData);

router.get('/export/current',authenticate, isAdmin, exportCurrentPage);

router.get('/export/all',authenticate, isAdmin, exportAllData); 

router.delete('/delete',authenticate, isAdmin, deleteReturn); 

router.put('/update', authenticate, isAdmin, updateReturn);

router.post('/insert/credit', authenticate, isAdmin, insertCredit);

router.delete('/delete/credit', authenticate, isAdmin, deleteCredit);


module.exports = router;
    