const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const { getData, currentExport, exportAll, updateCover,deleteCover} = require('../../controllers/admin/inwardCoverController');

// Admin Inward cover API
router.get('/get', authenticate, isAdmin, getData);

router.get('/export/current', authenticate, isAdmin, currentExport);

router.get('/export/all', authenticate, isAdmin, exportAll);

router.put('/update', authenticate, isAdmin, updateCover);

router.delete('/delete', authenticate, isAdmin, deleteCover);




module.exports = router;
