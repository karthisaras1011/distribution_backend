const express = require('express');
const router = express.Router();
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
const { getEmployees, statusUpdateEmployee, updateEmployee, insertEmployee, deleteEmployee, statusUpdateShipment} = require('../../controllers/admin/manageEmployeesController');

router.get('/get', authenticate, isAdmin, getEmployees);
router.put('/status', authenticate, isAdmin, statusUpdateEmployee);
router.put('/shipment/status', authenticate, isAdmin, statusUpdateShipment);
router.put('/update', authenticate, isAdmin, updateEmployee);
router.post('/insert', authenticate, isAdmin, insertEmployee);
router.delete('/delete', authenticate, isAdmin, deleteEmployee);

module.exports = router;