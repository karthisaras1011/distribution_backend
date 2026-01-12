const pool = require('../../config/db');

// Get all vehicles
const getVehicles = async (req, res) => {
  try {
    const query = `
      SELECT id, vehicle_number, type 
      FROM vehicle
      ORDER BY id
    `;
    
    const [rows] = await pool.execute(query);
    
    res.json({
      success: true,
      vehicles: rows
    });
  } catch (error) {
    console.error('Error fetching vehicles:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Update vehicle
const updateVehicle = async (req, res) => {
  const { id, vehicle_number, type } = req.body;
  
  try {
    // Validate required fields
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Vehicle ID is required'
      });
    }

    // Check if at least one field to update is provided
    if (!vehicle_number && !type) {
      return res.status(400).json({
        success: false,
        message: 'At least one field to update (vehicle_number or type) is required'
      });
    }

    // First, check if the vehicle_number already exists for a different record
    if (vehicle_number) {
      const checkQuery = 'SELECT id FROM vehicle WHERE vehicle_number = ? AND id != ?';
      const [existingVehicle] = await pool.execute(checkQuery, [vehicle_number, id]);

      if (existingVehicle.length > 0) {
        return res.status(409).json({
          success: false,
          message: 'Vehicle number already exists'
        });
      }
    }

    // Build dynamic query based on provided fields
    let query = 'UPDATE vehicle SET ';
    const params = [];
    const updates = [];

    if (vehicle_number) {
      updates.push('vehicle_number = ?');
      params.push(vehicle_number);
    }

    if (type) {
      updates.push('type = ?');
      params.push(type);
    }

    query += updates.join(', ') + ' WHERE id = ?';
    params.push(id);

    const [result] = await pool.execute(query, params);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Vehicle not found'
      });
    }

    res.json({
      success: true,
      message: 'Vehicle updated successfully',
      data: {
        id,
        vehicle_number: vehicle_number || 'unchanged',
        type: type || 'unchanged'
      }
    });

  } catch (error) {
    console.error('Error updating vehicle:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Insert new vehicle
const insertVehicle = async (req, res) => {
  const { vehicle_number, type } = req.body;
  
  try {
    // Validate required fields
    if (!vehicle_number || !type) {
      return res.status(400).json({
        success: false,
        message: 'vehicle_number and type are required'
      });
    }

    // Check if vehicle_number already exists
    const checkQuery = 'SELECT id FROM vehicle WHERE vehicle_number = ?';
    const [existingVehicle] = await pool.execute(checkQuery, [vehicle_number]);

    if (existingVehicle.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Vehicle number already exists'
      });
    }

    // Insert new vehicle (id is auto-increment)
    const insertQuery = `
      INSERT INTO vehicle (vehicle_number, type) 
      VALUES (?, ?)
    `;
    
    const [result] = await pool.execute(insertQuery, [
      vehicle_number,
      type
    ]);

    res.status(201).json({
      success: true,
      message: 'Vehicle created successfully',
      data: {
        id: result.insertId,
        vehicle_number,
        type
      }
    });

  } catch (error) {
    console.error('Error inserting vehicle:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Delete vehicle
const deleteVehicle = async (req, res) => {
  const { id } = req.body;
  
  try {
    // Validate required fields
    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Vehicle ID is required'
      });
    }

    // First, check if the vehicle exists
    const checkQuery = 'SELECT id, vehicle_number FROM vehicle WHERE id = ?';
    const [existingVehicle] = await pool.execute(checkQuery, [id]);

    if (existingVehicle.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Vehicle not found'
      });
    }

    // Delete the vehicle
    const deleteQuery = 'DELETE FROM vehicle WHERE id = ?';
    const [result] = await pool.execute(deleteQuery, [id]);

    // Check if any row was affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Vehicle not found or already deleted'
      });
    }

    res.json({
      success: true,
      message: 'Vehicle deleted successfully',
      data: {
        id: id,
        vehicle_number: existingVehicle[0].vehicle_number
      }
    });

  } catch (error) {
    console.error('Error deleting vehicle:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

module.exports = {
  getVehicles,
  updateVehicle,
  insertVehicle,
  deleteVehicle
};