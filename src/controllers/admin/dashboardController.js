const pool = require('../../config/db');

// Get all case
// Get all employees count
const getEmployees = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT COUNT(*) as total_count FROM employee_table');
    const totalCount = rows[0].total_count;
    
    res.json({
      success: true,
      total_count: totalCount,
      message: `Total employees: ${totalCount}`
    });
  } catch (error) {
    console.error('Error fetching employee count:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching employee count',
      error: error.message
    });
  }
};

const getCompanies = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT COUNT(*) as total_count FROM company_table');
    const totalCount = rows[0].total_count;
    
    res.json({
      success: true,
      total_count: totalCount,
      message: `Total companies: ${totalCount}`
    });
  } catch (error) {
    console.error('Error fetching company count:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching company count',
      error: error.message
    });
  }
};

const getCustomers = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT COUNT(*) as total_count FROM customer_table');
    const totalCount = rows[0].total_count;
    
    res.json({
      success: true,
      total_count: totalCount,
      message: `Total customers: ${totalCount}`
    });
  } catch (error) {
    console.error('Error fetching customer count:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching customer count',
      error: error.message
    });
  }
};

// Get all LR updates count
const getLRUpdates = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT COUNT(*) as total_count FROM lrupdate_table');
    const totalCount = rows[0].total_count;
    
    res.json({
      success: true,
      total_count: totalCount,
      message: `Total LR updates: ${totalCount}`
    });
  } catch (error) {
    console.error('Error fetching LR updates count:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching LR updates count',
      error: error.message
    });
  }
};
// Get all returns count
const getReturns = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT COUNT(*) as total_count FROM returns_table');
    const totalCount = rows[0].total_count;
    
    res.json({
      success: true,
      total_count: totalCount,
      message: `Total returns: ${totalCount}`
    });
  } catch (error) {
    console.error('Error fetching returns count:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching returns count',
      error: error.message
    });
  }
};

// Get all covers count
const getCovers = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT COUNT(*) as total_count FROM cover_table');
    const totalCount = rows[0].total_count;
    
    res.json({
      success: true,
      total_count: totalCount,
      message: `Total covers: ${totalCount}`
    });
  } catch (error) {
    console.error('Error fetching covers count:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching covers count',
      error: error.message
    });
  }
};

module.exports = {
  getEmployees,
  getCompanies,
  getCustomers,
  getLRUpdates,
  getReturns,
  getCovers
};