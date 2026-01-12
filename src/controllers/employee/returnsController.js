const pool = require("../../config/db");
const ExcelJS = require("exceljs");

const getCustomers = async (req, res) => {
  try {
    console.log("ReturnsCus: ", req.query);

    const { company_id } = req.query;

    if (!company_id) {
      return res.status(400).json({ message: "company_id is required" });
    }

    // Query to get customerId, name, city from joined tables
    const sql = `
      SELECT 
        c.customer_id,
        c.customer_name,
        c.customer_city
      FROM 
        data d
      JOIN 
        customer_table c 
      ON 
        d.customer_id = c.customer_id
      WHERE 
        d.company_id = ? 
        AND d.delete_status = 0 
        AND c.delete_status = 0
    `;

    const [rows] = await pool.query(sql, [company_id]);

    if (rows.length === 0) {
      return res.status(404).json({ message: "No customers found" });
    }

    res.status(200).json({
      success: true,
      data: rows,
    });
  } catch (error) {
    console.error("Error fetching customers:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Get Transport Names
const getTransport = async (req, res) => {
  try {
    const sql = `
      SELECT 
        transport_name
      FROM 
        transport_table
      ORDER BY 
        transport_name ASC
    `;

    const [rows] = await pool.query(sql);

    if (rows.length === 0) {
      return res.status(404).json({ message: "No transport names found" });
    }
    

    res.status(200).json({
      success: true,
      data: rows,
    });
  } catch (error) {
    console.error("Error fetching transport names:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Generate Box Number (Safe for multi-user)
const generateBoxNo = async (companyId) => {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    // Get company reference ID
    const companyQuery = `SELECT reference_id FROM company_table WHERE company_id = ?`;
    const [companyResults] = await connection.execute(companyQuery, [companyId]);
    
    if (companyResults.length === 0) {
      throw new Error('Company not found');
    }
    
    const referenceId = companyResults[0].reference_id;
    
    // Lock and get the last box number for this company
    const lockQuery = `
      SELECT box_no FROM returns_table 
      WHERE company_id = ? 
      AND box_no LIKE ?
      ORDER BY CAST(SUBSTRING(box_no, LENGTH(?) + 1) AS UNSIGNED) DESC 
      LIMIT 1 
      FOR UPDATE
    `;
    
    const [lastBoxResults] = await connection.execute(lockQuery, [
      companyId, 
      `${referenceId}%`,
      referenceId
    ]);
    
    let nextNumber = 1;
    if (lastBoxResults.length > 0) {
      const lastBoxNo = lastBoxResults[0].box_no;
      const lastNumber = parseInt(lastBoxNo.replace(referenceId, ''));
      nextNumber = lastNumber + 1;
    }
    
    const boxNo = `${referenceId}${nextNumber.toString().padStart(4, '0')}`;
    
    await connection.commit();
    return boxNo;
    
  } catch (error) {
    await connection.rollback();
    console.error('Error generating box number:', error);
    throw error;
  } finally {
    connection.release();
  }
};

// Get Box Number API
const getBoxNo = async (req, res) => {
  try {
    const { company_id } = req.query;

    if (!company_id) {
      return res.status(400).json({ 
        success: false,
        message: "company_id is required" 
      });
    }

    const boxNo = await generateBoxNo(company_id);

    res.status(200).json({
      success: true,
      data: {
        box_no: boxNo
      },
      message: "Box number generated successfully"
    });

  } catch (error) {
    console.error("Error generating box number:", error);
    res.status(500).json({ 
      success: false,
      message: "Failed to generate box number",
      error: error.message 
    });
  }
};

// Generate Return ID
const generateReturnId = async () => {
  try {
    // Get the last return_id from returns_table
    const query = `
      SELECT return_id FROM returns_table 
      WHERE return_id LIKE 'RET%' 
      ORDER BY CAST(SUBSTRING(return_id, 4) AS UNSIGNED) DESC 
      LIMIT 1
    `;
    
    const [results] = await pool.query(query);
    
    let nextNumber = 1;
    if (results.length > 0) {
      const lastReturnId = results[0].return_id;
      const lastNumber = parseInt(lastReturnId.replace('RET', ''));
      nextNumber = lastNumber + 1;
    }
    
    return `RET${nextNumber.toString().padStart(6, '0')}`;
    
  } catch (error) {
    console.error('Error generating return ID:', error);
    throw error;
  }
};

// Insert Returns (Complete function with auto box number)
const insertReturns = async (req, res) => {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();

    const {
      customerId,
      companyId,
      transportName,
      returnType,
      noOfBoxes,
      courierNo,
      lrDate,
      boxStatus,
      userName
    } = req.body;


    // Validate required fields
    if (!customerId || !companyId || !transportName) {
      
      return res.status(400).json({
        success: false,
        message: "customerId, companyId, and transport_name are required"
      });
    } 

       // Check if customer_id and company_id exist in data table
    const checkQuery = `
      SELECT unique_id FROM data 
      WHERE customer_id = ? AND company_id = ? AND delete_status = 0
    `;
    
    const [checkResult] = await connection.execute(checkQuery, [customerId, companyId]);
    
    if (checkResult.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "This customer not present in the company"
      });
    }

    // Generate return_id and box_no
    const return_id = await generateReturnId();
    const box_no = await generateBoxNo(companyId);
console.log("Insert Data: "+customerId,
      companyId," , ",
      transportName," , ",
      returnType," , ",
      noOfBoxes," , ",
      courierNo," , ",
      lrDate," , ",
      boxStatus," , ",
      userName," , ",
    return_id," , ",
  box_no," , ");
    // Insert into returns_table
    const insertQuery = `
      INSERT INTO returns_table (
       return_id, customer_id, company_id, 
        transport_name, returns_type, no_of_boxes, 
        courier_no, box_no, lr_date,
        box_checked, created_date, created_employee
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
const currentDate = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

    
    const values = [
      return_id,
      customerId,
      companyId,
      transportName,
      returnType || 1,
      noOfBoxes || 1,
      courierNo || '',
      box_no,
      lrDate || '',
      boxStatus || 1,
      currentDate, // created_date
      userName || 'system'
    ];

    const [result] = await connection.execute(insertQuery, values);
    
    await connection.commit();

    res.status(201).json({
      success: true,
      data: {
        return_id: return_id,
        box_no: box_no,
        insertId: result.insertId
      },
      message: "Return created successfully"
    });

  } catch (error) {
    await connection.rollback();
    console.error("Error inserting return:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create return",
      error: error.message
    });
  } finally {
    connection.release();
  }
};

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

// Main reusable function to get returns data
const getReturnsData = async (options = {}) => {
  // Map query parameters to expected variable names
  const {
    page = 1,
    limit = 50,
    start_date, // from query string
    end_date,   // from query string  
    search,
    customer_name, // from query string
    box_no,        // from query string
    box_status,    // from query string
    company_name,  // from query string
    company_id,    // company_id from query string - ADDED THIS
    sortBy = 'rtn.created_date',
    sortOrder = 'DESC',
    exportAll = false
  } = options;

  // Use the mapped variables
  const startDate = start_date;
  const endDate = end_date;
  const customerName = customer_name;
  const boxNo = box_no;
  const boxStatus = box_status;
  const companyName = company_name;

  console.log("Search Admin : ", {
    options
  },company_id);

  // Validate company_id - ADDED THIS VALIDATION
  if (!company_id) {
    throw new Error('Company ID is required');
  }

  // Build WHERE conditions
  const { whereClause, queryParams } = buildWhereConditions({
    company_id, // PASS company_id to buildWhereConditions
    companyName,
    startDate,
    endDate,
    customerName,
    boxNo,
    boxStatus,
    search
  });

  // Validate sort columns
  const allowedSortColumns = [
    'rtn.box_no', 'rtn.created_date', 'rtn.return_id', 
    'comp.company_name', 'cust.customer_name', 'rtn.box_checked',
    'cust.customer_id', 'rtn.company_id'
  ];
  const safeSortBy = allowedSortColumns.includes(sortBy) ? sortBy : 'rtn.created_date';
  const safeSortOrder = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  // Count query
  const countQuery = `
    SELECT COUNT(*) as total
    FROM returns_table rtn
    LEFT JOIN credit_table crd ON rtn.return_id = crd.returns_id 
    LEFT JOIN customer_table cust ON rtn.customer_id = cust.customer_id 
    LEFT JOIN company_table comp ON rtn.company_id = comp.company_id 
    ${whereClause}
  `;
  
  const countResult = await pool.query(countQuery, queryParams);
  const totalRecords = countResult[0][0].total;


  // Main data query
  let dataQuery = `
    SELECT 
      rtn.return_id,
      rtn.created_date,
      rtn.courier_no,
      rtn.transport_name,
      comp.company_name,
      rtn.company_id,
      rtn.no_of_boxes,
      rtn.box_checked,
      rtn.box_no,
      rtn.returns_type,
      rtn.claim_no,
      rtn.register_no,
      rtn.app_status,
      crd.returns_id,
      crd.mra_no,
      crd.mra_date,
      crd.credit_no,
      crd.credit_date,
      cust.customer_name,
      cust.customer_id,
      cust.customer_city,
      CASE 
        WHEN rtn.box_checked = 1 THEN 'Checked'
        WHEN rtn.box_checked = 0 THEN 'Not Checked'
        ELSE 'Unknown'
      END as box_status_text
    FROM returns_table rtn 
    LEFT JOIN credit_table crd ON rtn.return_id = crd.returns_id 
    LEFT JOIN customer_table cust ON rtn.customer_id = cust.customer_id 
    LEFT JOIN company_table comp ON rtn.company_id = comp.company_id 
    ${whereClause}
    ORDER BY ${safeSortBy} ${safeSortOrder}
  `;
  
  // Add pagination if not exporting all data
  if (!exportAll) {
    const offset = (page - 1) * limit;
    dataQuery += ` LIMIT ? OFFSET ?`;
    queryParams.push(parseInt(limit), parseInt(offset));
  }


  const dataResult = await pool.query(dataQuery, queryParams);
  const data = dataResult[0];


  // Format dates
  const formattedData = data.map(item => ({
    ...item,
    created_date: formatDateDDMMYYYY(item.created_date),
    mra_date: item.mra_date ? formatDateDDMMYYYY(item.mra_date) : null,
    credit_date: item.credit_date ? formatDateDDMMYYYY(item.credit_date) : null,
    box_status: item.box_checked === 1 ? 'Checked' : 'Not Checked'
  }));

  return {
    data: formattedData,
    totalRecords,
    totalPages: exportAll ? 1 : Math.ceil(totalRecords / limit),
    currentPage: parseInt(page),
    limit: parseInt(limit)
  };
};

// API endpoint for paginated data
const getReturnsDataAPI = async (req, res) => {
  try {
    console.log("First: ", req.query);
    
    const result = await getReturnsData(req.query);
 
    res.json({
      success: true,
      ...result,
      filters: req.query
    });

  } catch (error) {
    console.error('Error fetching returns data:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

// Reusable Excel export function
const exportToExcel = async (data, filename) => {
  
  if (data.length === 0) {
    console.log('WARNING: No data to export!');
  }

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Returns Report');

  // Define columns
  worksheet.columns = [
    { header: 'Sno', key: 'sno', width: 5 },
    { header: 'Created', key: 'created_date', width: 12 },
    { header: 'Courier no', key: 'courier_no', width: 20 },
    { header: 'Transport name', key: 'transport_name', width: 20 },
    { header: 'Company name', key: 'company_name', width: 25 },
    { header: 'Customer name', key: 'customer_name', width: 35 },
    { header: 'Customer city', key: 'customer_city', width: 15 },
    { header: 'No Of Boxes', key: 'no_of_boxes', width: 12 },
    { header: 'Box checked', key: 'box_status', width: 12 },
    { header: 'Box no', key: 'box_no', width: 12 },
    { header: 'Salable credit no', key: 'salable_credit_no', width: 20 },
    { header: 'Salable credit date', key: 'salable_credit_date', width: 18 },
    { header: 'Ebs credit no', key: 'ebs_credit_no', width: 20 },
    { header: 'Ebs credit date', key: 'ebs_credit_date', width: 18 }
  ];

  // Style header row
  worksheet.getRow(1).font = { bold: true };
  worksheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE6E6FA' }
  };

  // Add data with serial numbers
  data.forEach((item, index) => {
    worksheet.addRow({
      sno: index + 1,
      created_date: item.created_date,
      courier_no: item.courier_no,
      transport_name: item.transport_name,
      company_name: item.company_name,
      customer_name: item.customer_name,
      customer_city: item.customer_city,
      no_of_boxes: item.no_of_boxes,
      box_status: item.box_status,
      box_no: item.box_no,
      salable_credit_no: item.credit_no,
      salable_credit_date: item.credit_date,
      ebs_credit_no: item.credit_no,
      ebs_credit_date: item.credit_date
    });
  });

  return workbook;
};

// Export current page
const exportCurrentPage = async (req, res) => {
  try {
    console.log("Export current page query:", req.query);
    
    // Validate company_id - ADDED THIS VALIDATION
    if (!req.query.company_id) {
      return res.status(400).json({
        success: false,
        message: "Company ID is required"
      });
    }
    
    const result = await getReturnsData(req.query);
    
    if (result.data.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No data found to export with the current filters"
      });
    }
    
    const workbook = await exportToExcel(result.data, `returns_page_${req.query.page || 1}`);
    
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=returns_report_page_${req.query.page || 1}_${getCurrentDate()}.xlsx`);
    
    await workbook.xlsx.write(res);
    res.end();

  } catch (error) {
    console.error('Error exporting current page:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Error exporting data'
    });
  }
};

// Export all data
const exportAllData = async (req, res) => {
  try {
    console.log("Export all data query:", req.query);
    
    // Validate company_id - ADDED THIS VALIDATION
    if (!req.query.company_id) {
      return res.status(400).json({
        success: false,
        message: "Company ID is required"
      });
    }
    
    const result = await getReturnsData({ ...req.query, exportAll: true });
    
    if (result.data.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No data found to export with the current filters"
      });
    }
    
    const workbook = await exportToExcel(result.data, 'returns_all_data');
    
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=returns_report_all_${getCurrentDate()}.xlsx`);
    
    await workbook.xlsx.write(res);
    res.end();

  } catch (error) {
    console.error('Error exporting all data:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Error exporting data'
    });
  }
};

// Helper function to build WHERE conditions
function buildWhereConditions(filters) {
  const { company_id, companyName, startDate, endDate, customerName, boxNo, boxStatus, search } = filters;
  
  let whereConditions = [];
  let queryParams = [];

  console.log("Building WHERE conditions with filters:", filters);

  // Company ID filter (REQUIRED) - ADDED THIS
  if (company_id) {
    whereConditions.push('rtn.company_id = ?');
    queryParams.push(company_id);
  }

  // Company filter (optional)
  if (companyName && companyName.trim() !== '') {
    whereConditions.push('comp.company_name LIKE ?');
    queryParams.push(`%${companyName.trim()}%`);
  }

  // Date filters
  if (startDate && startDate.trim() !== '') {
    whereConditions.push('rtn.created_date >= ?');
    queryParams.push(startDate);
  }

  if (endDate && endDate.trim() !== '') {
    whereConditions.push('rtn.created_date <= ?');
    queryParams.push(endDate);
  }

  // Customer Name filter
  if (customerName && customerName.trim() !== '') {
    whereConditions.push('cust.customer_name LIKE ?');
    queryParams.push(`%${customerName.trim()}%`);
  }

  // Box No filter
  if (boxNo && boxNo.trim() !== '') {
    whereConditions.push('rtn.box_no = ?');
    queryParams.push(boxNo.trim());
  }

  // Box Status filter
  if (boxStatus !== undefined && boxStatus !== '' && boxStatus !== null) {
    if (boxStatus === 'checked') {
      whereConditions.push('rtn.box_checked = 1');
    } else if (boxStatus === 'not checked') {
      whereConditions.push('rtn.box_checked = 0');
    } else {
      whereConditions.push('rtn.box_checked = ?');
      queryParams.push(parseInt(boxStatus));
    }
  }

  // General search
  if (search && search.trim() !== '') {
    const searchTerm = `%${search.trim()}%`;
    whereConditions.push(`(
      cust.customer_name LIKE ? OR 
      cust.customer_city LIKE ? OR 
      cust.customer_id LIKE ? OR
      rtn.transport_name LIKE ? OR 
      rtn.courier_no LIKE ? OR 
      rtn.claim_no LIKE ? OR 
      rtn.register_no LIKE ? OR
      comp.company_name LIKE ? OR
      rtn.company_id LIKE ? OR
      crd.mra_no LIKE ? OR 
      crd.credit_no LIKE ? OR
      rtn.box_no LIKE ?
    )`);
    queryParams.push(...Array(12).fill(searchTerm));
  }

  const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

  return { whereClause, queryParams };
}

// Helper function to format dates
function formatDateDDMMYYYY(dateString) {
  if (!dateString) return null;
  
  try {
    if (typeof dateString === 'string' && dateString.match(/^\d{2}-\d{2}-\d{4}$/)) {
      return dateString;
    }
    
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      return dateString;
    }
    
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    
    return `${day}-${month}-${year}`;
  } catch (error) {
    return dateString;
  }
}

// Helper function to get current date for filenames
function getCurrentDate() {
  return new Date().toISOString().split('T')[0];
}


module.exports = {
  getCustomers,
  getTransport,
  getBoxNo,
  insertReturns,
  getReturnsData: getReturnsDataAPI,
  exportCurrentPage,
  exportAllData,
  getReturnsDataCore: getReturnsData
};