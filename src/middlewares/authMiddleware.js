const jwt = require('jsonwebtoken');
const { query } = require('../utils/dbQuery');
const JWT_SECRET = process.env.JWT_SECRET || "babykrish";

const authenticate = async (req, res, next) => {
  // Skip authentication for login and logout routes
  if (req.path === '/auth/login' || req.path === '/auth/logout') {
    return next();
  }

  try {
    const token = req.cookies.token;
    
    if (!token) {
      return res.status(401).json({ 
        success: false, 
        message: "No token provided" 
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    
    const table = decoded.userType === 'admin' ? 'admin_table' : 'employee_table';
    const idField = decoded.userType === 'admin' ? 'admin_id' : 'employee_id';
    
    const sql = `SELECT * FROM ${table} WHERE ${idField} = ?`;
    const [user] = await query(sql, [decoded.userId]);
    
    if (!user) {
      return res.status(401).json({ 
        success: false, 
        message: "User not found" 
      });
    }
    
    req.user = {
      id: user[idField],
      type: decoded.userType,
      name: decoded.userName
    };
    
    next();
  } catch (error) {
    console.error('Authentication error:', error);
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ 
        success: false, 
        message: "Token expired" 
      });
    }
    
    res.status(401).json({ 
      success: false, 
      message: "Please authenticate" 
    });
  }
};

const isAdmin = (req, res, next) => {
  if (req.user.type !== 'admin') {
    return res.status(403).json({ 
      success: false, 
      message: "Access denied. Admin privileges required." 
    });
  }
  next();
};

const isEmployee = (req, res, next) => {
  if (req.user.type !== 'employee') {
    return res.status(403).json({ 
      success: false, 
      message: "Access denied. Employee privileges required." 
    });
  }
  next();
};

const isAdminOrEmployee = (req, res, next) => {
  if (!['admin', 'employee'].includes(req.user.type)) {
    return res.status(403).json({ 
      success: false, 
      message: "Access denied. Admin or employee privileges required." 
    });
  }
  next();
};

module.exports = { 
  authenticate, 
  isAdmin, 
  isEmployee,
  isAdminOrEmployee 
};