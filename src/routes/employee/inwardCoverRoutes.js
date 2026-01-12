const express = require('express');
const   router = express.Router();
const { authenticate, isEmployee } = require('../../middlewares/authMiddleware');
const { postData, getData, currentExport, exportAll} = require('../../controllers/employee/inwardCoverController');

// Employee Inward cover API
router.post('/insert', authenticate, isEmployee, postData);

router.get('/get', authenticate, isEmployee, getData);

router.get('/export/current', authenticate, isEmployee, currentExport);

router.get('/export/all', authenticate, isEmployee, exportAll);



module.exports = router;


    