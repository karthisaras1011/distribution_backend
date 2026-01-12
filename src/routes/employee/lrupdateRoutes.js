const express = require('express');
const router = express.Router();
const { authenticate, isEmployee } = require('../../middlewares/authMiddleware');
const { getLrData, getLrCurrentPageExport, getLrExport, deleteLrUpdate, updateLrupdate, clubInvoiceLr, caseUpdate} = require('../../controllers/employee/lrupdateController');

// Get all companies (simplified without pagination)
router.get('/getLrUpdateData', authenticate, isEmployee, getLrData);

router.get('/get-lr-currentpage-export', authenticate, isEmployee, getLrCurrentPageExport);

router.get('/get-lr-full-export', authenticate, isEmployee, getLrExport);

router.delete('/delete-lrpdate', authenticate, isEmployee, deleteLrUpdate);

router.put('/update-lrupdate-data', authenticate, isEmployee, updateLrupdate);

router.put('/club', authenticate, isEmployee, clubInvoiceLr);

router.put('/case/update', authenticate, isEmployee, caseUpdate);

module.exports = router;
