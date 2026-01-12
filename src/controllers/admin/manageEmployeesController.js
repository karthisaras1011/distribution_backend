const pool = require('../../config/db');

// Get Employee details  
const getEmployees = async (req, res) => {
  try {
    const query = `
      SELECT no_of_data, employee_id, employee_name, employee_password, employee_status, shipment_status
      FROM employee_table
    `;
    
    const [rows] = await pool.execute(query);
    
    // Decode base64 passwords
    const employeesWithDecodedPassword = rows.map(employee => ({
      ...employee,
      employee_password: Buffer.from(employee.employee_password, 'base64').toString('utf8')
    }));
    
    res.json({
      success: true,
      employees: employeesWithDecodedPassword
    });
  } catch (error) {
    console.error('Error fetching employees:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const statusUpdateEmployee = async (req, res) => {
  const { employee_status, no_of_data, employee_id } = req.body;

  try {
    // Validate required fields
    if (employee_status === undefined || !no_of_data || !employee_id) {
      return res.status(400).json({
        success: false,
        message: 'employee_status, no_of_data, and employee_id are required'
      });
    }

    // Validate employee_status is a number (0 or 1)
    if (employee_status !== 0 && employee_status !== 1) {
      return res.status(400).json({
        success: false,
        message: 'employee_status must be 0 or 1'
      });
    }

    const query = `
      UPDATE employee_table 
      SET employee_status = ? 
      WHERE no_of_data = ? AND employee_id = ?
    `;

    const [result] = await pool.execute(query, [employee_status, no_of_data, employee_id]);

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
        no_of_data,
        employee_id,
        employee_status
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

const statusUpdateShipment = async (req, res) => {
  const { shipment_status, no_of_data, employee_id } = req.body;
  console.log('love',shipment_status, no_of_data, employee_id);
  

  try {
    // Validate required fields
    if (shipment_status === undefined || !no_of_data || !employee_id) {
      return res.status(400).json({
        success: false,
        message: 'shipment_status, no_of_data, and employee_id are required'
      });
    }

    // Validate employee_status is a number (0 or 1)
    if (shipment_status !== 0 && shipment_status !== 1) {
      return res.status(400).json({
        success: false,
        message: 'shipment_status must be 0 or 1'
      });
    }

    const query = `
      UPDATE employee_table 
      SET shipment_status = ? 
      WHERE no_of_data = ? AND employee_id = ?
    `;

    const [result] = await pool.execute(query, [shipment_status, no_of_data, employee_id]);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found or no changes made'
      });
    }

    res.json({
      success: true,
      message: 'Shipment status updated successfully',
      data: {
        no_of_data,
        employee_id,
        shipment_status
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


const updateEmployee = async (req, res) => {
  const { no_of_data, employee_id, employee_password, employee_name } = req.body;
  
  try {
    // Validate required fields
    if (!no_of_data || !employee_id) {
      return res.status(400).json({
        success: false,
        message: 'no_of_data and employee_id are required'
      });
    }

    // Check if at least one field to update is provided
    if (!employee_password && !employee_name) {
      return res.status(400).json({
        success: false,
        message: 'At least one field to update (employee_password or employee_name) is required'
      });
    }

    // First, check if the employee_id already exists for a different record
    const checkQuery = 'SELECT no_of_data FROM employee_table WHERE employee_id = ? AND no_of_data != ?';
    const [existingEmployee] = await pool.execute(checkQuery, [employee_id, no_of_data]);

    if (existingEmployee.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Employee ID already exists'
      });
    }

    // Build dynamic query based on provided fields
    let query = 'UPDATE employee_table SET ';
    const params = [];
    const updates = [];

    // Always update employee_id since it's provided and validated
    updates.push('employee_id = ?');
    params.push(employee_id);

    if (employee_name) {
      updates.push('employee_name = ?');
      params.push(employee_name);
    }

    if (employee_password) {
      // Encode password to base64 before storing
      const encodedPassword = Buffer.from(employee_password).toString('base64');
      updates.push('employee_password = ?');
      params.push(encodedPassword);
    }

    query += updates.join(', ') + ' WHERE no_of_data = ?';
    params.push(no_of_data);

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
        no_of_data,
        employee_id,
        employee_name: employee_name || 'unchanged',
        password_updated: !!employee_password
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

const insertEmployee = async (req, res) => {
  const { employee_id, employee_password, employee_name } = req.body;
  
  try {
    // Validate required fields
    if (!employee_id || !employee_password || !employee_name) {
      return res.status(400).json({
        success: false,
        message: 'employee_id, employee_password, and employee_name are required'
      });
    }

    // Check if employee_id already exists
    const checkQuery = 'SELECT employee_id FROM employee_table WHERE employee_id = ?';
    const [existingEmployee] = await pool.execute(checkQuery, [employee_id]);

    if (existingEmployee.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Employee ID already exists'
      });
    }

    // Encode password to base64
    const encodedPassword = Buffer.from(employee_password).toString('base64');

    // Insert new employee (no_of_data is auto-increment)
    const insertQuery = `
      INSERT INTO employee_table (employee_id, employee_name, employee_password) 
      VALUES (?, ?, ?)
    `;
    
    const [result] = await pool.execute(insertQuery, [
      employee_id,
      employee_name,
      encodedPassword
    ]);

    res.status(201).json({
      success: true,
      message: 'Employee created successfully',
      data: employee_id
    });

  } catch (error) {
    console.error('Error inserting employee:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const deleteEmployee = async (req, res) => {
  const { no_of_data, employee_id } = req.body;
  
  try {
    // Validate required fields
    if (!no_of_data || !employee_id) {
      return res.status(400).json({
        success: false,
        message: 'no_of_data and employee_id are required'
      });
    }

    // First, check if the employee exists
    const checkQuery = 'SELECT no_of_data, employee_id FROM employee_table WHERE no_of_data = ? AND employee_id = ?';
    const [existingEmployee] = await pool.execute(checkQuery, [no_of_data, employee_id]);

    if (existingEmployee.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }

    // Delete the employee
    const deleteQuery = 'DELETE FROM employee_table WHERE no_of_data = ? AND employee_id = ?';
    const [result] = await pool.execute(deleteQuery, [no_of_data, employee_id]);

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
      data: employee_id
    });

  } catch (error) {
    console.error('Error deleting employee:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

module.exports = {
  getEmployees,
  statusUpdateEmployee,
  statusUpdateShipment,
  updateEmployee,
  insertEmployee,
  deleteEmployee
};