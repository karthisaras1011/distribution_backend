const pool = require("../config/db");
const jwt = require('jsonwebtoken');
const { query } = require('../utils/dbQuery');
const JWT_SECRET = process.env.JWT_SECRET || "babykrish";

const login = async (req, res) => {
  const { userId, password: plainTextPassword, userType } = req.body;
  
  try {
    if (!userId || !plainTextPassword || !userType) {
      return res.status(400).json({ 
        success: false, 
        message: "Missing credentials" 
      });
    }

    const normalizedUserType = userType.toLowerCase();
    if (!['admin', 'employee'].includes(normalizedUserType)) {
      return res.status(400).json({ 
        success: false, 
        message: "Invalid user type" 
      });
    }

    const table = normalizedUserType === 'admin' ? 'admin_table' : 'employee_table';
    const idField = normalizedUserType === 'admin' ? 'admin_id' : 'employee_id';
    const nameField = normalizedUserType === 'admin' ? 'admin_name' : 'employee_name';
    const passwordField = normalizedUserType === 'admin' ? 'admin_password' : 'employee_password';
    const statusField = normalizedUserType === 'admin' ? 'admin_status' : 'employee_status';
    const encodedPassword = Buffer.from(plainTextPassword).toString('base64');

    const sql = `SELECT * FROM ${table} WHERE ${idField} = ? AND ${passwordField} = ?`;
    const results = await query(sql, [userId, encodedPassword]);

    if (results.length === 0) {
      return res.status(401).json({ 
        success: false, 
        message: "Invalid credentials or user type" 
      });
    }

    const user = results[0];
    
    if (user[statusField] !== 1 && user.super_admin_status !== 1) {
      return res.status(403).json({
        success: false,
        message: "Your account is deactivated. Please contact administrator."
      });
    }

    const token = jwt.sign(
      { 
        userId: user[idField],
        userType: user?.super_admin_status ? "super_admin" : normalizedUserType,
        userName: user[nameField],
        superAdmin: user?.super_admin_status
      }, 
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      secure: true,
      sameSite: 'None',
      maxAge: 8 * 3600000
    });

    // For employees, initialize empty company session
    if (normalizedUserType === 'employee') {
      req.session.company = null;
    }

    res.json({ 
      success: true,
      userType: user?.super_admin_status ? "super_admin" : normalizedUserType,
      userName: user[nameField],
      requiresCompany: normalizedUserType === 'employee'
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ 
      success: false, 
      message: "Internal server error" 
    });
  }
};

const logout = (req, res) => {
  res.clearCookie('token');
  req.session.destroy();
  res.json({ success: true });
};

const getUserType = (req, res) => {
  const token = req.cookies.token;
  
  if (!token) {
    return res.json({ 
      success: false, 
      message: "No token provided" 
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
     res.json({ 
      success: true,
      userType: decoded.userType,
      userId: decoded.userId,
      userName: decoded.userName,
      superAdmin: decoded.superAdmin,
      company: req.session.company || null
    });
  } catch (err) {
    res.json({ 
      success: false, 
      message: "Invalid token" 
    });
  }
};

const setCompanySession = async (req, res) => {

  try {
    const { companyId } = req.body;
      console.log("SetComp: ",companyId);
    const [company] = await query(
      `SELECT company_id, company_name, product_type FROM company_table 
       WHERE company_id = ? AND company_status = 1 AND delete_status = 0`,
      [companyId]
    );

    if (!company) {
      return res.status(404).json({ 
        success: false, 
        message: "Company not found or inactive" 
      });
    }

      req.session.company = {
        id: company.company_id,
        name: company.company_name,
        type: company.product_type
      };
console.log("Set ses: ",req.session.company);

    res.json({ 
      success: true,
      company: req.session.company
    });
  } catch (error) {
    console.error('Company session error:', error);
    res.status(500).json({ 
      success: false, 
      message: "Error setting company session" 
    });
  }
};

const getCompanySession = (req, res) => {
  console.log("hi getbabe",req.session);
  
  res.json({
    success: true,
    company: req.session.company || null
  });
};

const clearCompanySession = (req, res) => {
  console.log("hi baby");
  
  req.session.company = null;
  res.json({ success: true });
};


// Get all companies for Company Login
const getAllCompanies = async (req, res) => {
  try {
    const queryStr = `
      SELECT 
      company_id, company_name, product_type
      FROM company_table
      WHERE company_status = 1 AND delete_status = 0
      ORDER BY company_name;
    `;

    const companies = await query(queryStr); // Use your existing query function
    res.json({
      success: true,
      data: companies // Changed from 'company' to 'data'
    });

  } catch (error) {
    console.error('Error fetching companies:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};


module.exports = { 
  login, 
  logout, 
  getUserType, 
  setCompanySession,
  getCompanySession,
  clearCompanySession,
  getAllCompanies
};