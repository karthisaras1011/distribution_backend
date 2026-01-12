const express = require('express');
const router = express.Router();
const { 
  login, 
  logout, 
  getUserType, 
  setCompanySession,
  getCompanySession,
  clearCompanySession
} = require('../controllers/authController');

router.post('/login', login);
router.post('/logout', logout);
router.post('/set-company', setCompanySession);
router.post('/clear-company', clearCompanySession);
router.get('/company', getCompanySession);
router.get('/user-type', getUserType);

module.exports = router;