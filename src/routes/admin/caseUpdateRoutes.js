const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const { getCase, updateCase, getWarehouse} = require('../../controllers/admin/caseUpdateController');

router.get('/get', authenticate, isAdmin, getCase);
router.put('/update', authenticate, isAdmin, updateCase);
router.get('/warehouse', authenticate, isAdmin, getWarehouse);

module.exports = router;