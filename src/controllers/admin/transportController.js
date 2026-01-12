const pool = require('../../config/db');

// Get all transport services
const getTransport = async (req, res) => {
  try {
    const query = `
      SELECT no_of_data, transport_name 
      FROM transport_table
      ORDER BY no_of_data
    `;
    
    const [rows] = await pool.execute(query);
    
    res.json({
      success: true,
      transports: rows
    });
  } catch (error) {
    console.error('Error fetching transport services:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Update transport service
const updateTransport = async (req, res) => {
  const { no_of_data, transport_name } = req.body;
  
  try {
    // Validate required fields
    if (!no_of_data) {
      return res.status(400).json({
        success: false,
        message: 'Transport ID (no_of_data) is required'
      });
    }

    // Check if transport_name is provided
    if (!transport_name) {
      return res.status(400).json({
        success: false,
        message: 'Transport name is required for update'
      });
    }

    // First, check if the transport_name already exists for a different record
    const checkQuery = 'SELECT no_of_data FROM transport_table WHERE transport_name = ? AND no_of_data != ?';
    const [existingTransport] = await pool.execute(checkQuery, [transport_name, no_of_data]);

    if (existingTransport.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Transport name already exists'
      });
    }

    // Update transport service
    const updateQuery = 'UPDATE transport_table SET transport_name = ? WHERE no_of_data = ?';
    const [result] = await pool.execute(updateQuery, [transport_name, no_of_data]);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Transport service not found'
      });
    }

    res.json({
      success: true,
      message: 'Transport service updated successfully',
      data: {
        no_of_data,
        transport_name
      }
    });

  } catch (error) {
    console.error('Error updating transport service:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Insert new transport service
const insertTransport = async (req, res) => {
  const { transport_name } = req.body;
  
  try {
    // Validate required fields
    if (!transport_name) {
      return res.status(400).json({
        success: false,
        message: 'Transport name is required'
      });
    }

    // Check if transport_name already exists
    const checkQuery = 'SELECT no_of_data FROM transport_table WHERE transport_name = ?';
    const [existingTransport] = await pool.execute(checkQuery, [transport_name]);

    if (existingTransport.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Transport name already exists'
      });
    }

    // Insert new transport service (no_of_data is auto-increment)
    const insertQuery = `
      INSERT INTO transport_table (transport_name) 
      VALUES (?)
    `;
    
    const [result] = await pool.execute(insertQuery, [transport_name]);

    res.status(201).json({
      success: true,
      message: 'Transport service created successfully',
      data: {
        no_of_data: result.insertId,
        transport_name
      }
    });

  } catch (error) {
    console.error('Error inserting transport service:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Delete transport service
const deleteTransport = async (req, res) => {
    console.log('na varen',req.body);
  const { no_of_data } = req.body;

  
  
  try {
    // Validate required fields
    if (!no_of_data) {
      return res.status(400).json({
        success: false,
        message: 'Transport ID (no_of_data) is required'
      });
    }

    // First, check if the transport service exists
    const checkQuery = 'SELECT no_of_data, transport_name FROM transport_table WHERE no_of_data = ?';
    const [existingTransport] = await pool.execute(checkQuery, [no_of_data]);

    if (existingTransport.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Transport service not found'
      });
    }

    // Delete the transport service
    const deleteQuery = 'DELETE FROM transport_table WHERE no_of_data = ?';
    const [result] = await pool.execute(deleteQuery, [no_of_data]);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Transport service not found or already deleted'
      });
    }

    res.json({
      success: true,
      message: 'Transport service deleted successfully',
      data: {
        no_of_data: no_of_data,
        transport_name: existingTransport[0].transport_name
      }
    });

  } catch (error) {
    console.error('Error deleting transport service:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

module.exports = { 
  getTransport, 
  updateTransport, 
  insertTransport, 
  deleteTransport
};