const pool = require('../../config/db');

// Helper function to decode base64 password
const decodePassword = (encodedPassword) => {
  try {
    if (!encodedPassword) return '';
    return Buffer.from(encodedPassword, 'base64').toString('utf8');
  } catch (error) {
    console.error('Error decoding password:', error);
    return '';
  }
};

// Get all employees
const getEmployee = async (req, res) => {
  try {
    // First get all employees
    const employeeQuery = `
      SELECT 
        id, 
        employee_name, 
        company_id, 
        designation, 
        city, 
        mobile_no, 
        alternate_no, 
        licence_no, 
        status, 
        tracking_status,
        password
      FROM employee
      ORDER BY id
    `;
    
    const [employees] = await pool.execute(employeeQuery);
    
    // Extract all company IDs from all employees
    const allCompanyIds = new Set();
    employees.forEach(employee => {
      try {
        if (employee.company_id) {
          // Parse the JSON array and extract company IDs
          const companyArray = JSON.parse(employee.company_id);
          companyArray.forEach(companyId => {
            // Remove any quotes and trim the company ID
            const cleanCompanyId = companyId.replace(/["']/g, '').trim();
            if (cleanCompanyId) {
              allCompanyIds.add(cleanCompanyId);
            }
          });
        }
      } catch (e) {
        console.error('Error parsing company_id for employee:', employee.id, e);
      }
    });
    
    // Get company names for all company IDs
    let companyMap = new Map();
    if (allCompanyIds.size > 0) {
      const companyIdsArray = Array.from(allCompanyIds);
      const placeholders = companyIdsArray.map(() => '?').join(',');
      
      const companyQuery = `
        SELECT company_id, company_name 
        FROM company_table 
        WHERE company_id IN (${placeholders})
      `;
      
      const [companies] = await pool.execute(companyQuery, companyIdsArray);
      companies.forEach(company => {
        companyMap.set(company.company_id, company.company_name);
      });
    }
    
    // Process employees with decoded passwords and company object
    const processedEmployees = employees.map(employee => {
      const companies = {};
      
      try {
        if (employee.company_id) {
          const companyArray = JSON.parse(employee.company_id);
          companyArray.forEach(companyId => {
            const cleanCompanyId = companyId.replace(/["']/g, '').trim();
            if (cleanCompanyId && companyMap.has(cleanCompanyId)) {
              companies[cleanCompanyId] = companyMap.get(cleanCompanyId);
            } else if (cleanCompanyId) {
              // If company not found in database, use company ID as name
              companies[cleanCompanyId] = cleanCompanyId;
            }
          });
        }
      } catch (e) {
        console.error('Error processing company_id for employee:', employee.id, e);
      }
      
      return {
        id: employee.id,
        employee_name: employee.employee_name,
        company_id: employee.company_id,
        companies: companies, // This will be like: { "SRI_1a115588": "Sri Rathna Specialities", "TES_568f20be": "Testing" }
        designation: employee.designation,
        city: employee.city,
        mobile_no: employee.mobile_no,
        alternate_no: employee.alternate_no,
        licence_no: employee.licence_no,
        status: employee.status,
        tracking_status: employee.tracking_status,
        password: decodePassword(employee.password)
      };
    });
    
    res.json({
      success: true,
      employees: processedEmployees
    });
  } catch (error) {
    console.error('Error fetching employees:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Update employee
const updateEmployee = async (req, res) => {
  const { 
    id, 
    employee_name, 
    company_id, 
    designation, 
    city, 
    mobile_no, 
    alternate_no, 
    licence_no, 
    status, 
    tracking_status,
    password 
  } = req.body;
  
  try {
    // Validate required fields
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Employee ID is required'
      });
    }

    // Check if at least one field to update is provided
    if (!employee_name && !company_id && !designation && !city && !mobile_no && 
        !alternate_no && !licence_no && status === undefined && !tracking_status && !password) {
      return res.status(400).json({
        success: false,
        message: 'At least one field to update is required'
      });
    }

    // Check if mobile_no already exists for a different employee
    if (mobile_no) {
      const checkQuery = 'SELECT id FROM employee WHERE mobile_no = ? AND id != ?';
      const [existingEmployee] = await pool.execute(checkQuery, [mobile_no, id]);

      if (existingEmployee.length > 0) {
        return res.status(409).json({
          success: false,
          message: 'Mobile number already exists'
        });
      }
    }

    // Build dynamic query based on provided fields
    let query = 'UPDATE employee SET ';
    const params = [];
    const updates = [];

    if (employee_name) {
      updates.push('employee_name = ?');
      params.push(employee_name);
    }

    if (company_id !== undefined) {
      updates.push('company_id = ?');
      params.push(company_id);
    }

    if (designation) {
      updates.push('designation = ?');
      params.push(designation);
    }

    if (city) {
      updates.push('city = ?');
      params.push(city);
    }

    if (mobile_no) {
      updates.push('mobile_no = ?');
      params.push(mobile_no);
    }

    if (alternate_no !== undefined) {
      updates.push('alternate_no = ?');
      params.push(alternate_no);
    }

    if (licence_no !== undefined) {
      updates.push('licence_no = ?');
      params.push(licence_no);
    }

    if (status !== undefined) {
      updates.push('status = ?');
      params.push(status);
    }

    if (tracking_status !== undefined) {
      updates.push('tracking_status = ?');
      params.push(tracking_status);
    }

    if (password) {
      // Encode password to base64 before storing
      const encodedPassword = Buffer.from(password).toString('base64');
      updates.push('password = ?');
      params.push(encodedPassword);
    }

    query += updates.join(', ') + ' WHERE id = ?';
    params.push(id);

    const [result] = await pool.execute(query, params);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }

    res.json({
      success: true,
      message: 'Employee updated successfully',
      data: {
        id,
        employee_name: employee_name || 'unchanged',
        designation: designation || 'unchanged',
        city: city || 'unchanged',
        mobile_no: mobile_no || 'unchanged'
      }
    });

  } catch (error) {
    console.error('Error updating employee:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Insert new employee
const insertEmployee = async (req, res) => {
  const { 
    employee_name, 
    company_id, 
    designation, 
    city, 
    mobile_no, 
    alternate_no, 
    licence_no, 
    status, 
    tracking_status,
    password 
  } = req.body;
  
  try {
    // Validate required fields
    if (!employee_name || !designation || !city || !mobile_no || !password) {
      return res.status(400).json({
        success: false,
        message: 'employee_name, designation, city, mobile_no, and password are required'
      });
    }

    // Check if mobile_no already exists
    const checkQuery = 'SELECT id FROM employee WHERE mobile_no = ?';
    const [existingEmployee] = await pool.execute(checkQuery, [mobile_no]);

    if (existingEmployee.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Mobile number already exists'
      });
    }

    // Encode password to base64 before storing
    const encodedPassword = Buffer.from(password).toString('base64');

    // Insert new employee
    const insertQuery = `
      INSERT INTO employee (
        employee_name, company_id, designation, city, mobile_no, 
        alternate_no, licence_no, status, tracking_status, password
      ) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    const [result] = await pool.execute(insertQuery, [
      employee_name,
      company_id || null,
      designation,
      city,
      mobile_no,
      alternate_no || null,
      licence_no || null,
      status !== undefined ? status : 1, // Default to active status
      tracking_status || null,
      encodedPassword
    ]);

    res.status(201).json({
      success: true,
      message: 'Employee created successfully',
      data: {
        id: result.insertId,
        employee_name,
        designation,
        city,
        mobile_no,
        status: status !== undefined ? status : 1
      }
    });

  } catch (error) {
    console.error('Error inserting employee:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Delete employee
const deleteEmployee = async (req, res) => {
  const { id } = req.body;
  
  try {
    // Validate required fields
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Employee ID is required'
      });
    }

    // First, check if the employee exists
    const checkQuery = 'SELECT id, employee_name, mobile_no FROM employee WHERE id = ?';
    const [existingEmployee] = await pool.execute(checkQuery, [id]);

    if (existingEmployee.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }

    // Delete the employee
    const deleteQuery = 'DELETE FROM employee WHERE id = ?';
    const [result] = await pool.execute(deleteQuery, [id]);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found or already deleted'
      });
    }

    res.json({
      success: true,
      message: 'Employee deleted successfully',
      data: {
        id: id,
        employee_name: existingEmployee[0].employee_name,
        mobile_no: existingEmployee[0].mobile_no
      }
    });

  } catch (error) {
    console.error('Error deleting employee:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Update employee status
const statusEmployee = async (req, res) => {
  const { status, id } = req.body;

  try {
    // Validate required fields
    if (status === undefined || !id) {
      return res.status(400).json({
        success: false,
        message: 'status and employee id are required'
      });
    }

    // Validate status is a number (0 or 1)
    if (status !== 0 && status !== 1) {
      return res.status(400).json({
        success: false,
        message: 'status must be 0 or 1'
      });
    }

    const query = `
      UPDATE employee 
      SET status = ? 
      WHERE id = ?
    `;

    const [result] = await pool.execute(query, [status, id]);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found or no changes made'
      });
    }

    res.json({
      success: true,
      message: 'Employee status updated successfully',
      data: {
        id,
        status
      }
    });

  } catch (error) {
    console.error('Error updating employee status:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get all designations
const getDesignations = async (req, res) => {
  try {
    const query = `
      SELECT 
        id, 
        designation
      FROM designation_table 
      ORDER BY designation ASC
    `;
    
    const [designations] = await pool.execute(query);
    
    res.json({
      success: true,
      data: designations,
      total: designations.length
    });
  } catch (error) {
    console.error('Error fetching designations:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};


// Create new designation
const createDesignation = async (req, res) => {
  const { designation } = req.body;
  
  try {
    // Validate required fields
    if (!designation || designation.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Designation name is required'
      });
    }

    const designationName = designation.trim();

    // Check if designation already exists (case insensitive)
    const checkQuery = `
      SELECT id FROM designation_table 
      WHERE LOWER(designation) = LOWER(?)
    `;
    
    const [existingDesignations] = await pool.execute(checkQuery, [designationName]);

    if (existingDesignations.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Designation already exists'
      });
    }

    // Insert new designation
    const insertQuery = `
      INSERT INTO designation_table (designation) 
      VALUES (?)
    `;
    
    const [result] = await pool.execute(insertQuery, [designationName]);

    res.status(201).json({
      success: true,
      message: 'Designation created successfully',
      data: {
        id: result.insertId,
        designation: designationName
      }
    });

  } catch (error) {
    console.error('Error creating designation:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Update designation
const updateDesignation = async (req, res) => {
 
  const { designation,id } = req.body;
  
  try {
    // Validate required fields
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Designation ID is required'
      });
    }

    if (!designation || designation.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Designation name is required'
      });
    }

    const designationName = designation.trim();

    // Check if designation exists
    const checkQuery = 'SELECT id FROM designation_table WHERE id = ?';
    const [existingDesignations] = await pool.execute(checkQuery, [id]);

    if (existingDesignations.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Designation not found'
      });
    }

    // Check if designation name already exists for a different ID (case insensitive)
    const duplicateQuery = `
      SELECT id FROM designation_table 
      WHERE LOWER(designation) = LOWER(?) AND id != ?
    `;
    
    const [duplicateDesignations] = await pool.execute(duplicateQuery, [designationName, id]);

    if (duplicateDesignations.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Designation name already exists'
      });
    }

    // Update designation
    const updateQuery = `
      UPDATE designation_table 
      SET designation = ? 
      WHERE id = ?
    `;
    
    const [result] = await pool.execute(updateQuery, [designationName, id]);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Designation not found or no changes made'
      });
    }

    res.json({
      success: true,
      message: 'Designation updated successfully',
      data: {
        id: parseInt(id),
        designation: designationName
      }
    });

  } catch (error) {
    console.error('Error updating designation:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Delete designation
const deleteDesignation = async (req, res) => {
  const { id } = req.body;
  
  
  try {
    // Validate required fields
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Designation ID is required'
      });
    }

    // First, check if the designation exists
    const checkQuery = `
      SELECT id, designation 
      FROM designation_table 
      WHERE id = ?
    `;
    
    const [existingDesignations] = await pool.execute(checkQuery, [id]);

    if (existingDesignations.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Designation not found'
      });
    }

    // Check if designation is being used in employee table
    const checkUsageQuery = `
      SELECT id FROM employee 
      WHERE designation = ? 
      LIMIT 1
    `;
    
    const [usageResults] = await pool.execute(checkUsageQuery, [existingDesignations[0].designation]);

    if (usageResults.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete designation. It is currently assigned to employees.'
      });
    }

    // Delete the designation
    const deleteQuery = 'DELETE FROM designation_table WHERE id = ?';
    const [result] = await pool.execute(deleteQuery, [id]);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Designation not found or already deleted'
      });
    }

    res.json({
      success: true,
      message: 'Designation deleted successfully',
      data: {
        id: parseInt(id),
        designation: existingDesignations[0].designation
      }
    });

  } catch (error) {
    console.error('Error deleting designation:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

module.exports = {
  getEmployee, 
  updateEmployee, 
  insertEmployee, 
  deleteEmployee, 
  statusEmployee,
  getDesignations,
  createDesignation,
  updateDesignation,
  deleteDesignation
};