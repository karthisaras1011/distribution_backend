const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const { getAdmins, statusUpdate, updateAdmin, insertAdmin, deleteAdmin} = require('../../controllers/admin/manageAdminController');

router.get('/get', authenticate, isAdmin, getAdmins);
router.put('/status', authenticate, isAdmin, statusUpdate);
router.put('/update', authenticate, isAdmin, updateAdmin);
router.post('/insert', authenticate, isAdmin, insertAdmin);
router.delete('/delete', authenticate, isAdmin, deleteAdmin);

module.exports = router;