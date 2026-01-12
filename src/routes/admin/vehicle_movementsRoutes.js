const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const {  getVehicles} = require('../../controllers/admin/vehicle_movementsController');

router.get('/get', authenticate, isAdmin, getVehicles);

module.exports = router;