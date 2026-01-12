
const pool = require('../../config/db');
const {v4: uuid} = require('uuid')
// Helper function to generate next company ID
const getNextCompanyId = async () => {
  try {
    const [result] = await pool.query(`
      SELECT MAX(CAST(SUBSTRING(reference_company_id, 2) AS UNSIGNED)) as max_id 
      FROM company_table 
      WHERE reference_company_id REGEXP '^C[0-9]+$'
    `);
    
    const nextId = (result[0]?.max_id || 0) + 1;
    return `C${nextId}`;
  } catch (error) {
    console.error('Error generating next company ID:', error);
    // Fallback query
    const [fallback] = await pool.query(
      'SELECT reference_company_id FROM company_table ORDER BY id DESC LIMIT 1'
    );
    
    if (fallback.length === 0) return 'C1';
    
    const lastId = fallback[0].reference_company_id;
    if (lastId && lastId.startsWith('C')) {
      const idNum = parseInt(lastId.substring(1));
      return `C${isNaN(idNum) ? 1 : idNum + 1}`;
    }
    
    return 'C1';
  }
};

// Get all companies
const getAllCompanies = async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM company_table WHERE delete_status = 0 ORDER BY id DESC'
    );
    
    res.json({
      success: true,
      company: rows
    });
  } catch (error) {
    console.error('Error fetching companies:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Check company name duplicate
const checkCompanyName = async (req, res) => {
  try {
    const { name } = req.query;
    
    const [rows] = await pool.query(
      'SELECT * FROM company_table WHERE company_name = ? AND delete_status = 0',
      [name]
    );
    
    res.json({ exists: rows.length > 0 });
  } catch (error) {
    console.error('Error checking company name:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Check reference ID duplicate
const checkReferenceId = async (req, res) => {
  try {
    const { ref } = req.query;
    
    const [rows] = await pool.query(
      'SELECT * FROM company_table WHERE reference_id = ? AND delete_status = 0',
      [ref]
    );
    
    res.json({ exists: rows.length > 0 });
  } catch (error) {
    console.error('Error checking reference ID:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Create new company
const createCompany = async (req, res) => {
  try {
    const { 
      company_name, 
      company_email, 
      product_type, 
      reference_id, 
      company_mobile, 
      company_status 
    } = req.body;

    
    // Generate company_id on backend
    const reference_company_id = await getNextCompanyId();
    const company_id = `${reference_id}_${uuid().split('-')[0]}`
 
    const [result] = await pool.query(
      'INSERT INTO company_table SET ?',
      { 
        reference_company_id, 
        company_name, 
        company_email, 
        product_type, 
        reference_id, 
        company_mobile, 
        company_id,
        company_status,
        delete_status: 0
      }
    );


    res.status(201).json({
      success: true,
      message: 'Company created successfully',
      reference_company_id: reference_company_id,
      id: result.insertId
    });
  } catch (error) {
    console.error('Error creating company:', error);
    
    // Handle duplicate errors
    if (error.code === 'ER_DUP_ENTRY') {
      if (error.sqlMessage.includes('company_name')) {
        return res.status(400).json({
          success: false,
          message: 'Company name already exists',
          field: 'company_name'
        });
      } else if (error.sqlMessage.includes('reference_id')) {
        return res.status(400).json({
          success: false,
          message: 'Reference ID already exists',
          field: 'reference_id'
        });
      }
    }
    
    res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

// Update company
const updateCompany = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      company_name,
      product_type,
      company_email,
      company_status,
      reference_id,
      company_mobile
    } = req.body;

    // Check if company exists
    const [existing] = await pool.query(
      'SELECT * FROM company_table WHERE id = ? AND delete_status = 0',
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Company not found'
      });
    }

    await pool.query(
      `UPDATE company_table
       SET 
         company_name = ?,
         product_type = ?,
         company_email = ?,
         company_status = ?,
         reference_id = ?,
         company_mobile = ?
       WHERE id = ?`,
      [company_name, product_type, company_email, company_status, reference_id, company_mobile, id]
    );

    res.json({
      success: true,
      message: 'Company updated successfully'
    });

  } catch (error) {
    console.error('Error updating company:', error);
    
    // Handle duplicate errors
    if (error.code === 'ER_DUP_ENTRY') {
      if (error.sqlMessage.includes('company_name')) {
        return res.status(400).json({
          success: false,
          message: 'Company name already exists',
          field: 'company_name'
        });
      } else if (error.sqlMessage.includes('reference_id')) {
        return res.status(400).json({
          success: false,
          message: 'Reference ID already exists',
          field: 'reference_id'
        });
      }
    }
    
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Soft delete company
const deleteCompany = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if company exists
    const [existing] = await pool.query(
      'SELECT * FROM company_table WHERE id = ? AND delete_status = 0',
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Company not found'
      });
    }

    const companyName = existing[0].company_name;

    // Soft delete in company_table
    await pool.query(
      'UPDATE company_table SET delete_status = 1, company_status = 0 WHERE id = ?',
      [id]
    );

    // Update related data entries
    await pool.query(
      'UPDATE data SET delete_status = 1 WHERE company_id = ?',
      [companyName]
    );

    res.status(200).json({
      success: true,
      message: 'Company deleted successfully'
    });

  } catch (error) {
    console.error('Error deleting company:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete company'
    });
  }
};

// Toggle company status
const toggleCompanyStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (status !== 0 && status !== 1) {
      return res.status(400).json({
        success: false,
        message: 'Status must be 0 (inactive) or 1 (active)'
      });
    }

    // Check if company exists
    const [company] = await pool.query(
      'SELECT * FROM company_table WHERE id = ? AND delete_status = 0',
      [id]
    );

    if (company.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Company not found'
      });
    }

    await pool.query(
      'UPDATE company_table SET company_status = ? WHERE id = ?',
      [status, id]
    );

    res.json({
      success: true,
      message: `Company status updated to ${status === 1 ? 'active' : 'inactive'}`
    });

  } catch (error) {
    console.error('Error toggling company status:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get next company ID
const getNextCompanyIdController = async (req, res) => {
  try {
    const nextId = await getNextCompanyId();
    res.json({ 
      success: true,
      nextCompanyId: nextId 
    });
  } catch (error) {
    console.error('Error getting next company ID:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate next company ID'
    });
  }
};

// Toggle booking status - FIXED VERSION
const toggleBookingStatus = async (req, res) => {
  try {
    console.log("Toggle booking status body:", req.body);

    const { id, status } = req.body;

    // Validation
    if (!id || status === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Company ID and status are required'
      });
    }

    if (status !== 0 && status !== 1) {
      return res.status(400).json({
        success: false,
        message: 'Status must be 0 (disabled) or 1 (enabled)'
      });
    }

    // Check if company exists
    const [company] = await pool.query(
      'SELECT company_id FROM company_table WHERE company_id = ? AND delete_status = 0',
      [id]
    );

    if (company.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Company not found'
      });
    }

    const companyId = company[0].company_id;

    console.log("Value check:", status, companyId);

    // Update booking_status
    const [updateResult] = await pool.query(
      'UPDATE company_table SET booking_status = ? WHERE company_id = ?',
      [status, companyId]
    );
    
    // Optional: check if update actually happened
    if (updateResult.affectedRows === 0) {
      console.log("Not Update");
      
      return res.status(400).json({
        success: false,
        message: 'Booking status not updated'
      });
    }

    const statusText = status === 1 ? 'enabled' : 'disabled';

    return res.json({
      success: true,
      message: `Booking status ${statusText} successfully`,
      data: {
        companyId,
        bookingStatus: status,
        statusText
      }
    });

  } catch (error) {
    console.error('Error toggling booking status:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};


module.exports = {
  getAllCompanies,
  checkCompanyName,
  checkReferenceId,
  createCompany,
  updateCompany,
  deleteCompany,
  toggleCompanyStatus,
  getNextCompanyIdController,
  toggleBookingStatus
};