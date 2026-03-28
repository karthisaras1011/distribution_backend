const pool = require("../../config/db");
const ExcelJS = require("exceljs");

const getData = async (req, res) => {
  console.log("Nan Vanten: ", req.body);

  const {
    page = 1,
    limit = 50,
    search = '',
    returnId = ''
  } = req.query;

  // Get company_id from query, body or headers
  const companyId = req.query.company_id || req.body.company_id || req.headers['company_id'];
  console.log("Company:", companyId);

  if (!companyId) {
    return res.status(400).json({
      success: false,
      message: 'Company ID is required'
    });
  }

  const offset = (page - 1) * limit;

  try {
    // WHERE CLAUSE BUILDER
    let whereClause = 'WHERE r.company_id = ?';
    let queryParams = [companyId];
    let countParams = [companyId];

    if (returnId) {
      // Exact match for return_id
      whereClause += ' AND r.return_id = ?';
      queryParams.push(returnId);
      countParams.push(returnId);
    } else if (search) {
      // Build search LIKE pattern
      const searchPattern = `%${search}%`;

      whereClause += ` AND (
        r.return_id LIKE ? OR 
        cust.customer_name LIKE ? OR 
        c.company_name LIKE ? OR 
        r.courier_no LIKE ? OR 
        r.box_no LIKE ? OR
        r.claim_no LIKE ?
      )`;

      // 6 search fields
      queryParams.push(
        searchPattern,
        searchPattern,
        searchPattern,
        searchPattern,
        searchPattern,
        searchPattern
      );

      countParams.push(
        searchPattern,
        searchPattern,
        searchPattern,
        searchPattern,
        searchPattern,
        searchPattern
      );
    }

    // MAIN DATA QUERY WITH JSON GROUPING
    const dataQuery = `
      SELECT 
          r.created_date,
          c.company_name,
          r.company_id,
          r.courier_no,
          cust.customer_name,
          r.customer_id,
          r.no_of_boxes,
          r.box_no,
          r.box_checked,
          r.checked_by,
          r.claim_date,
          r.booking_date,
          r.claim_no,
          r.register_no,
          r.control_no,
          r.register_date,
          r.return_id,

          -- JSON array of all credits for this return
          JSON_ARRAYAGG(
            JSON_OBJECT(
              'credit_id', cr.credit_id,
              'mra_no', cr.mra_no,
              'mra_date', cr.mra_date,
              'credit_no', cr.credit_no,
              'credit_date', cr.credit_date
            )
          ) AS credit_details

      FROM returns_table r
      LEFT JOIN credit_table cr ON r.return_id = cr.returns_id
      LEFT JOIN company_table c ON r.company_id = c.company_id
      LEFT JOIN customer_table cust ON r.customer_id = cust.customer_id
      ${whereClause}
      GROUP BY r.return_id
      ORDER BY r.no_of_data DESC
      LIMIT ? OFFSET ?
    `;

    // COUNT QUERY (do NOT join credit_table)
    const countQuery = `
      SELECT COUNT(*) AS total
      FROM returns_table r
      LEFT JOIN company_table c ON r.company_id = c.company_id
      LEFT JOIN customer_table cust ON r.customer_id = cust.customer_id
      ${whereClause}
    `;

    console.log("Data Params:", [...queryParams, parseInt(limit), offset]);
    console.log("Count Params:", countParams);

    // Execute queries
    const [dataRows] = await pool.query(dataQuery, [...queryParams, parseInt(limit), offset]);
    const [countRows] = await pool.query(countQuery, countParams);

    const total = countRows[0]?.total || 0;
    const totalPages = Math.ceil(total / limit);

    res.json({
      success: true,
      data: dataRows,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        totalItems: total,
        itemsPerPage: parseInt(limit),
        hasNext: page < totalPages,
        hasPrev: page > 1
      }
    });

  } catch (error) {
    console.error('Error fetching data:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};


const exportGetData = async (req, res) => {
  console.log("Export Get Data Request: ", req.query);

  const {
    page = 1,
    limit = 50,
    search = '',
    returnId = ''
  } = req.query;

  // Get company_id from request
  const companyId = req.query.company_id || req.body.company_id || req.headers['company_id'];
  console.log("Company ID for export: ", companyId);

  if (!companyId) {
    return res.status(400).json({
      success: false,
      message: 'Company ID is required'
    });
  }

  const offset = (page - 1) * limit;

  try {
    // Build WHERE clause based on search parameters (same as getData)
    let whereClause = 'WHERE r.company_id = ?';
    let queryParams = [companyId];

    if (returnId) {
      // Exact match for return_id with company_id
      whereClause += ' AND r.return_id = ?';
      queryParams.push(returnId);
    } else if (search) {
      // Search in multiple fields with company_id - CORRECTED: 6 fields now
      whereClause += ` AND (r.return_id LIKE ? OR 
                          cust.customer_name LIKE ? OR 
                          c.company_name LIKE ? OR 
                          r.courier_no LIKE ? OR 
                          r.box_no LIKE ? OR
                          r.claim_no LIKE ?)`;
      const searchPattern = `%${search}%`;
      // Push 6 search patterns for 6 fields
      queryParams.push(
        searchPattern, // r.return_id
        searchPattern, // cust.customer_name
        searchPattern, // c.company_name
        searchPattern, // r.courier_no
        searchPattern, // r.box_no
        searchPattern  // r.claim_no
      );
    }

    // Main data query (same as getData but with only required columns for export)
    const dataQuery = `
      SELECT 
          r.created_date,
          c.company_name,
          r.courier_no,
          cust.customer_name,
          r.no_of_boxes,
          r.box_no
      FROM returns_table r
      LEFT JOIN company_table c ON r.company_id = c.company_id
      LEFT JOIN customer_table cust ON r.customer_id = cust.customer_id
      ${whereClause}
      ORDER BY r.no_of_data DESC
      LIMIT ? OFFSET ?
    `;

    console.log('Export Data Query:', dataQuery);
    console.log('Export Query Params:', [...queryParams, parseInt(limit), offset]);

    // Execute query
    const [dataRows] = await pool.query(dataQuery, [...queryParams, parseInt(limit), offset]);

    // Create Excel workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Returns Data');

    // Define columns
    worksheet.columns = [
      { header: 'Sno', key: 'sno', width: 8 },
      { header: 'Created', key: 'created_date', width: 12 },
      { header: 'Company name', key: 'company_name', width: 20 },
      { header: 'Courier no', key: 'courier_no', width: 15 },
      { header: 'Customer name', key: 'customer_name', width: 25 },
      { header: 'No Of Boxes', key: 'no_of_boxes', width: 12 },
      { header: 'Box no', key: 'box_no', width: 12 }
    ];

    // Style the header row
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE6E6FA' }
    };

    // Add data rows with serial numbers
    dataRows.forEach((row, index) => {
      worksheet.addRow({
        sno: index + 1,
        created_date: row.created_date ? formatDate(row.created_date) : 'N/A',
        company_name: row.company_name || 'N/A',
        courier_no: row.courier_no || 'N/A',
        customer_name: row.customer_name || 'N/A',
        no_of_boxes: row.no_of_boxes || 'N/A',
        box_no: row.box_no || 'N/A'
      });
    });

    // Set response headers for Excel file download
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=returns-data-page-${page}.xlsx`);

    // Write workbook to response
    await workbook.xlsx.write(res);
    res.end();

  } catch (error) {
    console.error('Error exporting data:', error);
    res.status(500).json({
      success: false,
      message: 'Error exporting data to Excel',
      error: error.message
    });
  }
};

// Helper function to format date as DD-MM-YYYY
const formatDate = (dateString) => {
  if (!dateString) return 'N/A';
  
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'N/A';
    
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    
    return `${day}-${month}-${year}`;
  } catch (error) {
    return 'N/A';
  }
};

const updateReturns = async (req, res) => {
  console.log("Update Returns Request: ", req.body);

  const {
    return_id,
    box_checked,
    checked_verified,
    claim_date,
    booking_date,
    claim_no,
    register_no,
    control_no,
    register_date
  } = req.body;

  // Validate required field
  if (!return_id) {
    return res.status(400).json({
      success: false,
      message: 'Return ID is required'
    });
  }

  try {
    // Build the UPDATE query with only the allowed fields
    const updateFields = [];
    const updateParams = [];

    // Only include the specified columns if provided
    if (box_checked !== undefined) {
      updateFields.push('box_checked = ?');
      updateParams.push(box_checked);
    }

    if (checked_verified !== undefined) {
      updateFields.push('checked_by = ?');
      updateParams.push(checked_verified);
    }

    if (claim_date !== undefined) {
      updateFields.push('claim_date = ?');
      updateParams.push(claim_date);
    }

    if (booking_date !== undefined) {
      updateFields.push('booking_date = ?');
      updateParams.push(booking_date);
    }

    if (claim_no !== undefined) {
      updateFields.push('claim_no = ?');
      updateParams.push(claim_no);
    }

    if (register_no !== undefined) {
      updateFields.push('register_no = ?');
      updateParams.push(register_no);
    }

    if (control_no !== undefined) {
      updateFields.push('control_no = ?');
      updateParams.push(control_no);
    }

    if (register_date !== undefined) {
      updateFields.push('register_date = ?');
      updateParams.push(register_date);
    }

    // If no valid fields to update, return error
    if (updateFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields to update. Allowed fields: box_checked, checked_by, claim_date, booking_date, claim_no, register_no, control_no, register_date'
      });
    }

    // Add updated_date timestamp
    updateFields.push('updated_date = ?');
    updateParams.push(new Date().toISOString().split('T')[0]);

    // Add WHERE condition
    updateParams.push(return_id);

    const updateQuery = `
      UPDATE returns_table 
      SET ${updateFields.join(', ')}
      WHERE return_id = ?
    `;

    console.log('Update Query:', updateQuery);
    console.log('Update Params:', updateParams);

    // Execute the update query
    const [result] = await pool.query(updateQuery, updateParams);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Return not found'
      });
    }

    res.json({
      success: true,
      message: 'Return updated successfully',
      affectedRows: result.affectedRows
    });

  } catch (error) {
    console.error('Error updating return:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

// Insert Credit
const insertCredit = async (req, res) => {
  console.log("Vanthutiya: ",req.body)
  try {
    const {
      mra_no,
      mra_date,
      credit_no,
      credit_date,
      returns_id
    } = req.body;

    // 1️⃣ Validation
    if (!returns_id) {
      return res.status(400).json({
        success: false,
        message: "returns_id is required",
      });
    }

    if (!mra_no && !credit_no) {
      return res.status(400).json({
        success: false,
        message: "Either MRA No or Credit No must be provided",
      });
    }

    // 2️⃣ Date format conversion (DD-MM-YYYY → YYYY-MM-DD)
    const formatDate = (dateStr) => {
      if (!dateStr) return null;
      const [dd, mm, yyyy] = dateStr.split('-');
      return `${yyyy}-${mm}-${dd}`;
    };

    const formattedMraDate = formatDate(mra_date);
    const formattedCreditDate = formatDate(credit_date);

    // 3️⃣ Check for duplicate MRA or Credit for same returns_id
    const [existing] = await pool.query(
      `SELECT * FROM credit_table 
       WHERE returns_id = ?
       AND (
         (credit_no IS NOT NULL AND credit_no = ?) OR 
         (mra_no IS NOT NULL AND mra_no = ?)
       )`,
      [returns_id, credit_no, mra_no]
    );

    if (existing.length > 0) {
      const duplicate = existing[0];
      if (duplicate.credit_no === credit_no && credit_no) {
        return res.status(400).json({
          success: false,
          message: `Credit No ${credit_no} already exists for Return ID ${returns_id}`,
        });
      }
      if (duplicate.mra_no === mra_no && mra_no) {
        return res.status(400).json({
          success: false,
          message: `MRA No ${mra_no} already exists for Return ID ${returns_id}`,
        });
      }
    }

    // 4️⃣ Insert record
    const [result] = await pool.query(
      `INSERT INTO credit_table (mra_no, mra_date, credit_no, credit_date, returns_id)
       VALUES (?, ?, ?, ?, ?)`,
      [mra_no || null, formattedMraDate, credit_no || null, formattedCreditDate, returns_id]
    );

    res.status(201).json({
      success: true,
      message: "Credit record inserted successfully",
      inserted_id: result.insertId,
    });

  } catch (error) {
    console.error("Error inserting credit record:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Internal server error",
    });
  }
};

const deleteReturns = async (req, res) => {
  console.log("Delete Returns Request: ", req.body);

  const { return_id } = req.body;

  // Validate required field
  if (!return_id) {
    return res.status(400).json({
      success: false,
      message: 'Return ID is required'
    });
  }

  try {
    // First, check if the return exists in the database
    const checkQuery = `
      SELECT return_id FROM returns_table 
      WHERE return_id = ?
    `;

    console.log('Check Query:', checkQuery);
    console.log('Check Params:', [return_id]);

    const [checkRows] = await pool.query(checkQuery, [return_id]);

    // If no record found, return error
    if (checkRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Return not found in database'
      });
    }

    // If record exists, proceed with deletion
    const deleteQuery = `
      DELETE FROM returns_table 
      WHERE return_id = ?
    `;

    console.log('Delete Query:', deleteQuery);
    console.log('Delete Params:', [return_id]);

    // Execute the delete query
    const [result] = await pool.query(deleteQuery, [return_id]);

    res.json({
      success: true,
      message: 'Return deleted successfully',
      affectedRows: result.affectedRows,
      deletedReturnId: return_id
    });

  } catch (error) {
    console.error('Error deleting return:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

const getEbs = async (req, res) => {
  console.log("Get EBS Request: ", req.query);

  const {
    page = 1,
    limit = 50,
    search = '',
    box_no = '',
    customer_id = '',
    salable = ''
  } = req.query;

  const companyId = req.query.company_id || req.body.company_id || req.headers['company_id'];
  
  if (!companyId) {
    return res.status(400).json({
      success: false,
      message: 'Company ID is required'
    });
  }

  const offset = (page - 1) * limit;

  try {
    // Build WHERE conditions and parameters
    const conditions = ['e.company_id = ?'];
    const params = [companyId];
    const countParams = [companyId];

    // Add filters
    if (box_no) {
      conditions.push('e.box_no = ?');
      params.push(box_no);
      countParams.push(box_no);
    }

    if (customer_id) {
      conditions.push('e.customer_id = ?');
      params.push(customer_id);
      countParams.push(customer_id);
    }

    if (salable !== '') {
      conditions.push('e.salable = ?');
      params.push(parseInt(salable));
      countParams.push(parseInt(salable));
    }

    // Add search condition
    if (search) {
      const searchPattern = `%${search}%`;
      conditions.push(`(
        m.batch_no LIKE ? OR 
        e.condition_type LIKE ? OR 
        e.material_id LIKE ? OR 
        m.description LIKE ? OR 
        c.company_name LIKE ? OR 
        cust.customer_name LIKE ?
      )`);
      
      // Add search patterns to both param sets
      for (let i = 0; i < 6; i++) {
        params.push(searchPattern);
        countParams.push(searchPattern);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Optimized query - removed window function for better performance
    const dataQuery = `
      SELECT 
        e.ebs_id,
        e.created_date,
        m.batch_no,
        e.condition_type,
        e.qty,
        e.free_qty,
        e.material_id,
        m.description,
        m.expiry_date,
        c.company_name,
        cust.customer_name,
        e.box_no,
        e.customer_id,
        e.company_id,
        e.salable
      FROM ebs_table e
      LEFT JOIN material_table m ON e.material_id = m.material_id AND e.company_id = m.company_id
      LEFT JOIN company_table c ON e.company_id = c.company_id
      LEFT JOIN customer_table cust ON e.customer_id = cust.customer_id
      ${whereClause}
      ORDER BY e.created_date DESC
      LIMIT ? OFFSET ?
    `;

    const countQuery = `
      SELECT COUNT(*) as total
      FROM ebs_table e
      LEFT JOIN material_table m ON e.material_id = m.material_id AND e.company_id = m.company_id
      LEFT JOIN company_table c ON e.company_id = c.company_id
      LEFT JOIN customer_table cust ON e.customer_id = cust.customer_id
      ${whereClause}
    `;

    // Execute queries in parallel
    const [dataRows, countRows] = await Promise.all([
      pool.query(dataQuery, [...params, parseInt(limit), offset]),
      pool.query(countQuery, countParams)
    ]);

    const total = countRows[0][0]?.total || 0;

    res.json({
      success: true,
      data: dataRows[0],
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / limit),
        totalItems: total,
        itemsPerPage: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('Error fetching EBS data:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};
const batchSearch = async (req, res) => {
  console.log("Batch Search Request: ", req.query);
  console.log(req.body);

  const {
    batch_no = '',
    company_id = ''
  } = req.query;

  // Validate required fields
  if (!batch_no || !company_id) {
    return res.status(400).json({
      success: false,
      message: 'Both batch_no and company_id are required'
    });
  }

  try {
    // Search query for exact batch number and company_id match
    const searchQuery = `
      SELECT 
        company_id,
        material,
        material_id,
        description,
        batch_no,
        expiry_date
      FROM material_table 
      WHERE batch_no = ? AND company_id = ?
    `;

    console.log('Batch Search Query:', searchQuery);
    console.log('Batch Search Params:', [batch_no, company_id]);

    // Execute query
    const [dataRows] = await pool.query(searchQuery, [batch_no, company_id]);

    // Check if data found
    if (dataRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Batch not found for the given company',
        data: null
      });
    }

    // Send response with the found batch data
    res.json({
      success: true,
      message: 'Batch found successfully',
      data: dataRows // Return single object since we expect only one match
    });

  } catch (error) {
    console.error('Error in batch search:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

const insertEbs = async (req, res) => {
  console.log("Insert EBS Request: ", req.body);

  const {
    material_id,
    customer_id,
    company_id,
    condition_type,
    qty,
    free_qty,
    box_no,
    created_employee,
    salable
  } = req.body;
  console.log("Check: ",material_id,
    customer_id,
    company_id,
    condition_type,
    qty,
    free_qty,
    box_no,
    created_employee,
    salable);
  

  // Validate required fields
  if (!material_id || !customer_id || !company_id || !condition_type || !qty || !box_no) {
    return res.status(400).json({
      success: false,
      message: 'Required fields: material_id, customer_id, company_id, condition_type, qty, box_no'
    });
  }

  try {
    // First, check if a duplicate entry already exists
    const checkDuplicateQuery = `
      SELECT material_id, customer_id, company_id, box_no, salable 
      FROM ebs_table 
      WHERE material_id = ? 
        AND customer_id = ? 
        AND company_id = ? 
        AND box_no = ?
        AND salable = ?
    `;

    const duplicateParams = [material_id, customer_id, company_id, box_no, salable];

    console.log('Check Duplicate Query:', checkDuplicateQuery);
    console.log('Duplicate Check Params:', duplicateParams);

    const [existingRows] = await pool.query(checkDuplicateQuery, duplicateParams);
    console.log("Step1: ", existingRows);

    // If duplicate exists, return error
    if (existingRows.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Duplicate entry - A record with the same material_id, customer_id, company_id, and box_no already exists'
      });
    }

    // Check if customer exists in customer_table (removed company_id from WHERE clause)
    const checkCustomerQuery = `
      SELECT customer_id FROM customer_table 
      WHERE customer_id = ?
    `;

    const [customerRows] = await pool.query(checkCustomerQuery, [customer_id]);
    console.log("Step2: ", customerRows);

    if (customerRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found in customer_table'
      });
    }

    // Check if company exists in company_table
    const checkCompanyQuery = `
      SELECT company_id FROM company_table 
      WHERE company_id = ?
    `;

    const [companyRows] = await pool.query(checkCompanyQuery, [company_id]);
    console.log("Step3: ", companyRows);

    if (companyRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Company not found in company_table'
      });
    }

    // Insert query for ebs_table
    const insertQuery = `
      INSERT INTO ebs_table (
        material_id,
        customer_id,
        company_id,
        condition_type,
        qty,
        free_qty,
        box_no,
        created_employee,
        salable,
        created_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const currentDate = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format

    const insertParams = [
      material_id, // Convert to integer to match table schema
      customer_id,
      company_id,
      condition_type,
      qty,
      free_qty || 0,
      box_no,
      created_employee || null,
      salable !== undefined ? parseInt(salable) : 0,
      currentDate
    ];

    console.log('Insert EBS Query:', insertQuery);
    console.log('Insert EBS Params:', insertParams);

    // Execute the insert query
    const [result] = await pool.query(insertQuery, insertParams);

    res.status(201).json({
      success: true,
      message: 'EBS record inserted successfully',
      insertedId: result.insertId
    });

  } catch (error) {
    console.error('Error inserting EBS data:', error);

    // Handle duplicate entry errors (additional safety net)
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Duplicate entry - record already exists',
        error: error.sqlMessage
      });
    }

    // Handle foreign key constraint errors
    if (error.code === 'ER_NO_REFERENCED_ROW' || error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({
        success: false,
        message: 'Invalid reference - customer or company not found'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};


const updateEbs = async (req, res) => {
  console.log("Update EBS Request: ", req.body);

  const {
    ebs_id,
    condition_type,
    qty,
    free_qty
  } = req.body;

  // Validate required field
  if (!ebs_id) {
    return res.status(400).json({
      success: false,
      message: 'EBS ID is required'
    });
  }

  // Validate that at least one field to update is provided
  if (condition_type === undefined && qty === undefined && free_qty === undefined) {
    return res.status(400).json({
      success: false,
      message: 'At least one field to update is required: condition_type, qty, or free_qty'
    });
  }

  try {
    // Build the UPDATE query with only the allowed fields
    const updateFields = [];
    const updateParams = [];

    // Only include the specified columns if provided
    if (condition_type !== undefined) {
      updateFields.push('condition_type = ?');
      updateParams.push(condition_type);
    }

    if (qty !== undefined) {
      updateFields.push('qty = ?');
      updateParams.push(qty);
    }

    if (free_qty !== undefined) {
      updateFields.push('free_qty = ?');
      updateParams.push(free_qty);
    }

    // Add WHERE condition
    updateParams.push(ebs_id);

    const updateQuery = `
      UPDATE ebs_table 
      SET ${updateFields.join(', ')}
      WHERE ebs_id = ?
    `;

    console.log('Update EBS Query:', updateQuery);
    console.log('Update EBS Params:', updateParams);

    // Execute the update query
    const [result] = await pool.query(updateQuery, updateParams);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'EBS record not found'
      });
    }

    res.json({
      success: true,
      message: 'EBS record updated successfully',
      affectedRows: result.affectedRows
    });

  } catch (error) {
    console.error('Error updating EBS record:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

const deleteEbs = async (req, res) => {
  console.log("Delete EBS Request: ", req.body);

  const { ebs_id } = req.body;

  // Validate required field
  if (!ebs_id) {
    return res.status(400).json({
      success: false,
      message: 'EBS ID is required'
    });
  }

  try {
    // First, check if the EBS record exists in the database
    const checkQuery = `
      SELECT ebs_id FROM ebs_table 
      WHERE ebs_id = ?
    `;

    console.log('Check EBS Query:', checkQuery);
    console.log('Check EBS Params:', [ebs_id]);

    const [checkRows] = await pool.query(checkQuery, [ebs_id]);

    // If no record found, return error
    if (checkRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'EBS record not found in database'
      });
    }

    // If record exists, proceed with deletion
    const deleteQuery = `
      DELETE FROM ebs_table 
      WHERE ebs_id = ?
    `;

    console.log('Delete EBS Query:', deleteQuery);
    console.log('Delete EBS Params:', [ebs_id]);

    // Execute the delete query
    const [result] = await pool.query(deleteQuery, [ebs_id]);

    res.json({
      success: true,
      message: 'EBS record deleted successfully',
      affectedRows: result.affectedRows,
      deletedEbsId: ebs_id
    });

  } catch (error) {
    console.error('Error deleting EBS record:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

module.exports = {
  getData,
  exportGetData,
  updateReturns,
  insertCredit,
  deleteReturns,
  getEbs,
  batchSearch,
  insertEbs,
  updateEbs,
  deleteEbs
}; 