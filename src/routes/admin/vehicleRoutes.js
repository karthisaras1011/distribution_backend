const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const {  getVehicles,
  updateVehicle,
  insertVehicle,
  deleteVehicle} = require('../../controllers/admin/vehicleController');

router.get('/get', authenticate, isAdmin, getVehicles);
router.put('/update', authenticate, isAdmin, updateVehicle);
router.post('/insert', authenticate, isAdmin, insertVehicle);
router.delete('/delete', authenticate, isAdmin, deleteVehicle);

module.exports = router;