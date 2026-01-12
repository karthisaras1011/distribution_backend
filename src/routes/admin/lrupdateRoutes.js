const express = require('express');
const router = express.Router();
const { authenticate, isAdmin} = require('../../middlewares/authMiddleware');
const { getLrData, getLrCurrentPageExport, getLrExport, deleteLrUpdate, updateLrupdate} = require('../../controllers/admin/lrupdateController');

// Get all companies (simplified without pagination)
router.get(
  '/get/lr',
  authenticate,
  isAdmin,
  getLrData
);

router.get(
  '/current/export',
  authenticate,
  isAdmin,
  getLrCurrentPageExport
)

router.get(
  '/full/export',
  authenticate,
  isAdmin,
  getLrExport
)

router.delete(
  '/delete',
  authenticate,
  isAdmin,
  deleteLrUpdate
)

router.put(
  '/update',
  authenticate,
  isAdmin,
  updateLrupdate
)


module.exports = router;
