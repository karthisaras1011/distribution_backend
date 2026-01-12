const pool = require('../../config/db');

// Get all case
const getCase = async (req, res) => {
  console.log("Hi dude: ",req.query);
  
  try {
    // Get query parameters
    const {
      page = 1,
      limit = 10,
      startDate,
      endDate,
      search,
      hasBoxes // 'true' or 'false' to filter by no_of_boxes presence
    } = req.query;

    // Calculate offset for pagination
    const offset = (page - 1) * limit;

    // Base query
    let baseQuery = `
      SELECT
        lr.sales_id,
        lr.invoice_no,
        cu.customer_name,
        c.company_name,
        lr.invoice_date,
        lr.no_of_boxes AS no_of_cases,
        lr.warehouse_id AS warehouse_person
      FROM lrupdate_table lr
      LEFT JOIN customer_table cu ON lr.customer_id = cu.customer_id
      LEFT JOIN company_table c ON lr.company_id = c.company_id
    `;

    // WHERE conditions array
    const whereConditions = [];
    const queryParams = [];

    // Date filter
    if (startDate && endDate) {
      whereConditions.push(`lr.invoice_date BETWEEN ? AND ?`);
      queryParams.push(startDate, endDate);
    } else if (startDate) {
      whereConditions.push(`lr.invoice_date >= ?`);
      queryParams.push(startDate);
    } else if (endDate) {
      whereConditions.push(`lr.invoice_date <= ?`);
      queryParams.push(endDate);
    }

    // No of boxes filter
    if (hasBoxes === 'true') {
      whereConditions.push(`lr.no_of_boxes IS NOT NULL AND lr.no_of_boxes > 0`);
    } else if (hasBoxes === 'false') {
      whereConditions.push(`(lr.no_of_boxes IS NULL OR lr.no_of_boxes = 0)`);
    }

    // Search filter
    if (search) {
      const searchCondition = `
        (lr.invoice_no LIKE ? OR 
         cu.customer_name LIKE ? OR 
         c.company_name LIKE ? OR 
         lr.warehouse_id LIKE ?)
      `;
      whereConditions.push(searchCondition);
      const searchParam = `%${search}%`;
      // Add search param for each field (4 times)
      queryParams.push(searchParam, searchParam, searchParam, searchParam);
    }

    // Add WHERE clause if conditions exist
    if (whereConditions.length > 0) {
      baseQuery += ` WHERE ${whereConditions.join(' AND ')}`;
    }

    // Add ORDER BY and pagination
    baseQuery += ` ORDER BY lr.no_of_data DESC LIMIT ? OFFSET ?`;
    queryParams.push(parseInt(limit), parseInt(offset));

    // Execute main query
    const [cases] = await pool.execute(baseQuery, queryParams);

    // Count query for total records
    let countQuery = `
      SELECT COUNT(*) as total
      FROM lrupdate_table lr
      LEFT JOIN customer_table cu ON lr.customer_id = cu.customer_id
      LEFT JOIN company_table c ON lr.company_id = c.company_id
    `;

    const countParams = [];

    // Add same WHERE conditions for count query (without search params duplication)
    if (whereConditions.length > 0) {
      // Rebuild conditions for count query to avoid parameter duplication
      const countWhereConditions = [];
      
      if (startDate && endDate) {
        countWhereConditions.push(`lr.invoice_date BETWEEN ? AND ?`);
        countParams.push(startDate, endDate);
      } else if (startDate) {
        countWhereConditions.push(`lr.invoice_date >= ?`);
        countParams.push(startDate);
      } else if (endDate) {
        countWhereConditions.push(`lr.invoice_date <= ?`);
        countParams.push(endDate);
      }

      if (hasBoxes === 'true') {
        countWhereConditions.push(`lr.no_of_boxes IS NOT NULL AND lr.no_of_boxes > 0`);
      } else if (hasBoxes === 'false') {
        countWhereConditions.push(`(lr.no_of_boxes IS NULL OR lr.no_of_boxes = 0)`);
      }

      if (search) {
        const searchCondition = `
          (lr.invoice_no LIKE ? OR 
           cu.customer_name LIKE ? OR 
           c.company_name LIKE ? OR 
           lr.warehouse_id LIKE ?)
        `;
        countWhereConditions.push(searchCondition);
        const searchParam = `%${search}%`;
        countParams.push(searchParam, searchParam, searchParam, searchParam);
      }

      countQuery += ` WHERE ${countWhereConditions.join(' AND ')}`;
    }

    const [countResult] = await pool.execute(countQuery, countParams);
    const total = countResult[0].total;
    const totalPages = Math.ceil(total / limit);

    res.json({
      success: true,
      data: cases,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages
      }
    });

  } catch (error) {
    console.error('Error fetching cases:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching cases',
      error: error.message
    });
  }
};

// Update Case
// Update Case
const updateCase = async (req, res) => {
  try {
    const { sales_id } = req.query;
    const {  
      no_of_boxes, 
      warehouse_id 
    } = req.body;

    console.log(' sales_id ', sales_id );
    

    // Validate required fields
    if (!sales_id) {
      return res.status(400).json({
        success: false,
        message: 'Case ID is required'
      });
    }

    const updateFields = [];
    const updateParams = [];

 
    if (no_of_boxes !== undefined) {
      updateFields.push('no_of_boxes = ?');
      updateParams.push(no_of_boxes);
    }
    if (warehouse_id !== undefined) {
      updateFields.push('warehouse_id = ?');
      updateParams.push(warehouse_id);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No fields to update'
      });
    }

    updateParams.push(sales_id);

    const updateQuery = `
      UPDATE lrupdate_table 
      SET ${updateFields.join(', ')} 
      WHERE sales_id = ?
    `;

    const [result] = await pool.execute(updateQuery, updateParams);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Case not found'
      });
    }

    res.json({
      success: true,
      message: 'Case updated successfully',
      data: {
        sales_id,
        affectedRows: result.affectedRows
      }
    });

  } catch (error) {
    console.error('Error updating case:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating case',
      error: error.message
    });
  }
};

// Get Warehouse Person List
const getWarehouse = async (req, res) => {
  try {
    const query = `
      SELECT 
        employee_name
      FROM employee
      WHERE designation = 'Warehouse Person'
        AND status = 1
    `;

    const [rows] = await pool.execute(query); 

    res.json({
      success: true,
      data: rows
    });

  } catch (error) {
    console.error("Error fetching warehouse persons:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching warehouse persons",
      error: error.message
    });
  }
};

module.exports = {
  getCase,
  updateCase,
  getWarehouse
};