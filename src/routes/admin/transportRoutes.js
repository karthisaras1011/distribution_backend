const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const { getTransport, updateTransport, insertTransport, deleteTransport} = require('../../controllers/admin/transportController');

router.get('/get', authenticate, isAdmin, getTransport);
router.put('/update', authenticate, isAdmin, updateTransport);
router.post('/insert', authenticate, isAdmin, insertTransport);
router.delete('/delete', authenticate, isAdmin, deleteTransport);

module.exports = router;