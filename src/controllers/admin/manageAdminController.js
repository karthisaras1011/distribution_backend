const pool = require('../../config/db');

// Get Admin details  
const getAdmins = async (req, res) => {
  try {
    const query = `
      SELECT no_of_data, admin_id, admin_name, admin_password, admin_status 
      FROM admin_table
    `;
    
    const [rows] = await pool.execute(query);
    
    // Decode base64 passwords
    const adminsWithDecodedPassword = rows.map(admin => ({
      ...admin,
      admin_password: Buffer.from(admin.admin_password, 'base64').toString('utf8')
    }));
    
    res.json({
      success: true,
      admins: adminsWithDecodedPassword
    });
  } catch (error) {
    console.error('Error fetching admins:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const statusUpdate = async (req, res) => {
  const { admin_status, no_of_data, admin_id } = req.body;

  try {
    // Validate required fields
    if (admin_status === undefined || !no_of_data || !admin_id) {
      return res.status(400).json({
        success: false,
        message: 'admin_status, no_of_data, and admin_id are required'
      });
    }

    // Validate admin_status is a number (0 or 1)
    if (admin_status !== 0 && admin_status !== 1) {
      return res.status(400).json({
        success: false,
        message: 'admin_status must be 0 or 1'
      });
    }

    const query = `
      UPDATE admin_table 
      SET admin_status = ? 
      WHERE no_of_data = ? AND admin_id = ?
    `;

    const [result] = await pool.execute(query, [admin_status, no_of_data, admin_id]);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Admin not found or no changes made'
      });
    }

    res.json({
      success: true,
      message: 'Admin status updated successfully',
      data: {
        no_of_data,
        admin_id,
        admin_status
      }
    });

  } catch (error) {
    console.error('Error updating admin status:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const updateAdmin = async (req, res) => {
  const { no_of_data, admin_id, admin_password, admin_name } = req.body;
  console.log(' no_of_data, admin_id, admin_password, admin_name',req.body);
  
  
  try {
    // Validate required fields
    if (!no_of_data || !admin_id) {
      return res.status(400).json({
        success: false,
        message: 'no_of_data and admin_id are required'
      });
    }

    // Check if at least one field to update is provided
    if (!admin_password && !admin_name) {
      return res.status(400).json({
        success: false,
        message: 'At least one field to update (admin_password or admin_name) is required'
      });
    }

    // First, check if the admin_id already exists for a different record
    const checkQuery = 'SELECT no_of_data FROM admin_table WHERE admin_id = ? AND no_of_data != ?';
    const [existingAdmin] = await pool.execute(checkQuery, [admin_id, no_of_data]);

    if (existingAdmin.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Admin ID already exists'
      });
    }

    // Build dynamic query based on provided fields
    let query = 'UPDATE admin_table SET ';
    const params = [];
    const updates = [];

    // Always update admin_id since it's provided and validated
    updates.push('admin_id = ?');
    params.push(admin_id);

    if (admin_name) {
      updates.push('admin_name = ?');
      params.push(admin_name);
    }

    if (admin_password) {
      // Encode password to base64 before storing
      const encodedPassword = Buffer.from(admin_password).toString('base64');
      updates.push('admin_password = ?');
      params.push(encodedPassword);
    }

    query += updates.join(', ') + ' WHERE no_of_data = ?';
    params.push(no_of_data);

    const [result] = await pool.execute(query, params);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Admin not found'
      });
    }

    res.json({
      success: true,
      message: 'Admin updated successfully',
      data: {
        no_of_data,
        admin_id,
        admin_name: admin_name || 'unchanged',
        password_updated: !!admin_password
      }
    });

  } catch (error) {
    console.error('Error updating admin:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const insertAdmin = async (req, res) => {
  const { admin_id, admin_password, admin_name } = req.body;
  console.log(req.body);
  
  
  try {
    // Validate required fields
    if (!admin_id || !admin_password || !admin_name) {
      return res.status(400).json({
        success: false,
        message: 'admin_id, admin_password, and admin_name are required'
      });
    }

    // Check if admin_id already exists
    const checkQuery = 'SELECT admin_id FROM admin_table WHERE admin_id = ?';
    const [existingAdmin] = await pool.execute(checkQuery, [admin_id]);

    if (existingAdmin.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Admin ID already exists'
      });
    }

    // Encode password to base64
    const encodedPassword = Buffer.from(admin_password).toString('base64');

    // Insert new admin (no_of_data is auto-increment)
    const insertQuery = `
      INSERT INTO admin_table (admin_id, admin_name, admin_password) 
      VALUES (?, ?, ?)
    `;
    
    const [result] = await pool.execute(insertQuery, [
      admin_id,
      admin_name,
      encodedPassword
    ]);


    res.status(201).json({
      success: true,
      message: 'Admin created successfully',
      data: admin_id
    });

  } catch (error) {
    console.error('Error inserting admin:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const deleteAdmin = async (req, res) => {
  const { no_of_data, admin_id } = req.body;
  console.log( no_of_data, admin_id,req.body);
  
  
  try {
    // Validate required fields
    if (!no_of_data || !admin_id) {
      return res.status(400).json({
        success: false,
        message: 'no_of_data and admin_id are required'
      });
    }

    // First, check if the admin exists
    const checkQuery = 'SELECT no_of_data, admin_id FROM admin_table WHERE no_of_data = ? AND admin_id = ?';
    const [existingAdmin] = await pool.execute(checkQuery, [no_of_data, admin_id]);

    if (existingAdmin.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Admin not found'
      });
    }

    // Delete the admin
    const deleteQuery = 'DELETE FROM admin_table WHERE no_of_data = ? AND admin_id = ?';
    const [result] = await pool.execute(deleteQuery, [no_of_data, admin_id]);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Admin not found or already deleted'
      });
    }

    res.json({
      success: true,
      message: 'Admin deleted successfully',
      data: admin_id
    });

  } catch (error) {
    console.error('Error deleting admin:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};
module.exports = {
  getAdmins,
  statusUpdate,
  updateAdmin,
  insertAdmin,
  deleteAdmin
};