const express = require('express');
const { AddRoutingController, GetRoutingController, EditRoutingController, DeleteRoutingController } = require('../../controllers/admin/routingController');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authenticate, isAdmin } = require('../../middlewares/authMiddleware');
 
// Simplified validation rules
const RoutingVaidation = [
  body('data.route_name').notEmpty().isString().withMessage('Routing name is required'),
  body('data.routing_days').notEmpty().isArray({min:1}).withMessage('Routing routing_days is required and minimum length is 1'),
];
const EditRoutingVaidation = [
  body('data.route_name').optional().isString().withMessage('Routing name is required'),
  body('data.routing_id').notEmpty().isString().withMessage('Routing name is required'),
  body('data.routing_days').optional().isArray({min:1}).withMessage('Routing name is required and minimum length is 1'),
];
const DeleteRoutingVaidation = [
  body('data.routing_id').notEmpty().isString().withMessage('Routing name is required'),
];
 
 
router.post('/add-routes',authenticate,isAdmin,RoutingVaidation, AddRoutingController);
router.patch('/edit-routes',authenticate,isAdmin,EditRoutingVaidation, EditRoutingController);
router.patch('/delete-routes',authenticate,isAdmin,DeleteRoutingVaidation, DeleteRoutingController);
router.get('/get-routes',authenticate,isAdmin, GetRoutingController);
// router.get('/dashboard-transport', dashBoardTransport);
 
module.exports = router;