const pool = require("../../config/db");
const ExcelJS = require("exceljs");

// Main reusable function to get returns data
const getReturnsData = async (options = {}) => {
  const {
    page = 1,
    limit = 50,
    start_date,
    end_date,
    search,
    customer_name,
    box_no,
    box_status,
    company_name,
    sortBy = 'rtn.created_date',
    sortOrder = 'DESC',
    exportAll = false
  } = options;

  const startDate = start_date;
  const endDate = end_date;
  const customerName = customer_name;
  const boxNo = box_no;
  const boxStatus = box_status;
  const companyName = company_name;

  console.log("Search Admin:", options);

  // Build WHERE conditions
  const { whereClause, queryParams } = buildWhereConditions({
    companyName,
    startDate,
    endDate,
    customerName,
    boxNo,
    boxStatus,
    search
  });

  // Validate allowed sorting
  const allowedSortColumns = [
    "rtn.box_no", "rtn.created_date", "rtn.return_id",
    "comp.company_name", "cust.customer_name",
    "rtn.box_checked", "cust.customer_id", "rtn.company_id"
  ];

  const safeSortBy = allowedSortColumns.includes(sortBy)
    ? sortBy
    : "rtn.created_date";

  const safeSortOrder = sortOrder.toUpperCase() === "ASC" ? "ASC" : "DESC";


  // ----------------------------- COUNT QUERY -----------------------------
  const countQuery = `
    SELECT COUNT(DISTINCT rtn.return_id) AS total
    FROM returns_table rtn
    LEFT JOIN credit_table crd ON rtn.return_id = crd.returns_id 
    LEFT JOIN customer_table cust ON rtn.customer_id = cust.customer_id 
    LEFT JOIN company_table comp ON rtn.company_id = comp.company_id 
    ${whereClause}
  `;

  const countResult = await pool.query(countQuery, queryParams);
  const totalRecords = countResult[0][0].total;


  // ----------------------------- MAIN QUERY -----------------------------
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
      cust.customer_name,
      cust.customer_id,
      cust.customer_city,

      CASE 
        WHEN rtn.box_checked = 1 THEN 'Checked'
        WHEN rtn.box_checked = 0 THEN 'Not Checked'
        ELSE 'Unknown'
      END AS box_status_text,

      JSON_ARRAYAGG(
        JSON_OBJECT(
          'credit_id', crd.credit_id,
          'mra_no', crd.mra_no,
          'mra_date', crd.mra_date,
          'credit_no', crd.credit_no,
          'credit_date', crd.credit_date
        )
      ) AS credit_details

    FROM returns_table rtn 
    LEFT JOIN credit_table crd ON rtn.return_id = crd.returns_id 
    LEFT JOIN customer_table cust ON rtn.customer_id = cust.customer_id 
    LEFT JOIN company_table comp ON rtn.company_id = comp.company_id 

    ${whereClause}

    GROUP BY rtn.return_id
    ORDER BY ${safeSortBy} ${safeSortOrder}
  `;


  // ----------------------------- PAGINATION -----------------------------
  if (!exportAll) {
    const pageNum = Number(page) || 1;
    const limitNum = Number(limit) || 50;

    const offset = (pageNum - 1) * limitNum;

    // LIMIT/OFFSET cannot use string placeholders → MySQL error fixed
    dataQuery += ` LIMIT ${limitNum} OFFSET ${offset}`;
  }


  // Execute main query
  const dataResult = await pool.query(dataQuery, queryParams);
  const rawData = dataResult[0];


  // ----------------------------- FORMAT FINAL DATA -----------------------------
  const formattedData = rawData.map(item => {
    let credits = [];

    try {
      credits = item.credit_details ? JSON.parse(item.credit_details) : [];
    } catch {
      credits = [];
    }

    credits = credits.map(cd => ({
      ...cd,
      mra_date: cd.mra_date ? formatDateDDMMYYYY(cd.mra_date) : null,
      credit_date: cd.credit_date ? formatDateDDMMYYYY(cd.credit_date) : null
    }));

    return {
      ...item,
      created_date: formatDateDDMMYYYY(item.created_date),
      credit_details: credits,
      box_status: item.box_checked === 1 ? 'Checked' : 'Not Checked'
    };
  });


  return {
    data: formattedData,
    totalRecords,
    totalPages: exportAll ? 1 : Math.ceil(totalRecords / limit),
    currentPage: Number(page),
    limit: Number(limit)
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

// Fixed Excel export function to handle multiple credit details
const exportToExcel = async (data, filename) => {
  
  if (data.length === 0) {
    console.log('WARNING: No data to export!');
  }

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Returns Report');

  // Define columns - updated to handle multiple credits
  worksheet.columns = [
    { header: 'Sno', key: 'sno', width: 5 },
    { header: 'Created Date', key: 'created_date', width: 12 },
    { header: 'Courier No', key: 'courier_no', width: 20 },
    { header: 'Transport Name', key: 'transport_name', width: 20 },
    { header: 'Company Name', key: 'company_name', width: 25 },
    { header: 'Customer Name', key: 'customer_name', width: 35 },
    { header: 'Customer City', key: 'customer_city', width: 15 },
    { header: 'No Of Boxes', key: 'no_of_boxes', width: 12 },
    { header: 'Box Status', key: 'box_status', width: 12 },
    { header: 'Box No', key: 'box_no', width: 12 },
    { header: 'EBS No', key: 'mra_numbers', width: 25 },
    { header: 'EBS Dates', key: 'mra_dates', width: 25 },
    { header: 'Salable Credit No', key: 'credit_numbers', width: 25 },
    { header: 'Salable Credit Dates', key: 'credit_dates', width: 25 }
  ];

  // Style header row
  worksheet.getRow(1).font = { bold: true };
  worksheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE6E6FA' }
  };

  // Add data with serial numbers and formatted credit details
  data.forEach((item, index) => {
    // Process credit details to combine multiple entries
    const creditDetails = item.credit_details || [];
    
    const mraNumbers = creditDetails.map(credit => credit.mra_no || '').filter(Boolean).join(', ');
    const mraDates = creditDetails.map(credit => credit.mra_date || '').filter(Boolean).join(', ');
    const creditNumbers = creditDetails.map(credit => credit.credit_no || '').filter(Boolean).join(', ');
    const creditDates = creditDetails.map(credit => credit.credit_date || '').filter(Boolean).join(', ');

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
      mra_numbers: mraNumbers,
      mra_dates: mraDates,
      credit_numbers: creditNumbers,
      credit_dates: creditDates
    });
  });

  return workbook;
};

// Alternative: Create separate rows for each credit entry
const exportToExcelExpanded = async (data, filename) => {
  
  if (data.length === 0) {
    console.log('WARNING: No data to export!');
  }

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Returns Report');

  // Define columns
  worksheet.columns = [
    { header: 'Sno', key: 'sno', width: 5 },
    { header: 'Created Date', key: 'created_date', width: 12 },
    { header: 'Return ID', key: 'return_id', width: 15 },
    { header: 'Courier No', key: 'courier_no', width: 20 },
    { header: 'Transport Name', key: 'transport_name', width: 20 },
    { header: 'Company Name', key: 'company_name', width: 25 },
    { header: 'Customer Name', key: 'customer_name', width: 35 },
    { header: 'Customer City', key: 'customer_city', width: 15 },
    { header: 'No Of Boxes', key: 'no_of_boxes', width: 12 },
    { header: 'Box Status', key: 'box_status', width: 12 },
    { header: 'Box No', key: 'box_no', width: 12 },
    { header: 'MRA No', key: 'mra_no', width: 20 },
    { header: 'MRA Date', key: 'mra_date', width: 15 },
    { header: 'Credit No', key: 'credit_no', width: 20 },
    { header: 'Credit Date', key: 'credit_date', width: 15 }
  ];

  // Style header row
  worksheet.getRow(1).font = { bold: true };
  worksheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE6E6FA' }
  };

  // Add data - create separate rows for each credit entry
  let rowIndex = 0;
  data.forEach((item, index) => {
    const creditDetails = item.credit_details || [];
    
    // If no credit details, add one row with empty credit fields
    if (creditDetails.length === 0) {
      worksheet.addRow({
        sno: ++rowIndex,
        created_date: item.created_date,
        return_id: item.return_id,
        courier_no: item.courier_no,
        transport_name: item.transport_name,
        company_name: item.company_name,
        customer_name: item.customer_name,
        customer_city: item.customer_city,
        no_of_boxes: item.no_of_boxes,
        box_status: item.box_status,
        box_no: item.box_no,
        mra_no: '',
        mra_date: '',
        credit_no: '',
        credit_date: ''
      });
    } else {
      // Add one row for each credit entry
      creditDetails.forEach((credit, creditIndex) => {
        worksheet.addRow({
          sno: ++rowIndex,
          created_date: item.created_date,
          return_id: item.return_id,
          courier_no: item.courier_no,
          transport_name: item.transport_name,
          company_name: item.company_name,
          customer_name: item.customer_name,
          customer_city: item.customer_city,
          no_of_boxes: item.no_of_boxes,
          box_status: item.box_status,
          box_no: item.box_no,
          mra_no: credit.mra_no || '',
          mra_date: credit.mra_date || '',
          credit_no: credit.credit_no || '',
          credit_date: credit.credit_date || ''
        });
      });
    }
  });

  return workbook;
};

// Export current page - using the fixed function
const exportCurrentPage = async (req, res) => {
  try {
    console.log("Export current page query:", req.query);
    
    const result = await getReturnsData(req.query);
    
    if (result.data.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No data found to export with the current filters"
      });
    }
    
    // Use the fixed export function (choose either combined or expanded version)
    const workbook = await exportToExcel(result.data, `returns_page_${req.query.page || 1}`);
    // const workbook = await exportToExcelExpanded(result.data, `returns_page_${req.query.page || 1}`); // Alternative
    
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

// Export all data - using the fixed function
const exportAllData = async (req, res) => {
  try {
    console.log("Export all data query:", req.query);
    
    const result = await getReturnsData({ ...req.query, exportAll: true });
    
    if (result.data.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No data found to export with the current filters"
      });
    }
    
    // Use the fixed export function (choose either combined or expanded version)
    const workbook = await exportToExcel(result.data, 'returns_all_data');
    // const workbook = await exportToExcelExpanded(result.data, 'returns_all_data'); // Alternative
    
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
  const { companyName, startDate, endDate, customerName, boxNo, boxStatus, search } = filters;
  
  let whereConditions = [];
  let queryParams = [];

  console.log("Building WHERE conditions with filters:", filters);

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

// Delete ReturnData
// Comprehensive delete function for both tables
const deleteReturn = async (req, res) => {
  try {
    const { return_id } = req.body;
    console.log("Deleting data for return_id: ", return_id);
    
    if (!return_id) {
      return res.status(400).json({
        success: false,
        message: "return_id is required"
      });
    }

    // 1. First, delete related records from credit_table
    const deleteCreditQuery = `DELETE FROM credit_table WHERE returns_id = ?`;
    const [creditResult] = await pool.query(deleteCreditQuery, [return_id]);
    
    console.log(`Deleted ${creditResult.affectedRows} credit records for returns_id: ${return_id}`);

    // 2. Then, delete the record from returns_table
    const deleteReturnQuery = `DELETE FROM returns_table WHERE return_id = ?`;
    const [returnResult] = await pool.query(deleteReturnQuery, [return_id]);

    // Check if any rows were affected in returns_table
    if (returnResult.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: `Return ID ${return_id} not found in returns_table`
      });
    }

    res.json({
      success: true,
      message: `Data deleted successfully for return_id: ${return_id}`,
      details: {
        creditRecordsDeleted: creditResult.affectedRows,
        returnRecordsDeleted: returnResult.affectedRows
      }
    });

  } catch (error) {
    console.error('Error deleting data:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};

// Update Returns Table
const updateReturn = async (req, res) => {
  try {
    const {
      return_id,
      customer_id,
      returns_type,
      courier_no,
      transport_name,
      no_of_boxes,
      box_checked
    } = req.body;
console.log("Update: ",req.body)
    // Validate input
    if (!return_id) {
      return res.status(400).json({
        success: false,
        message: "return_id is required",
      });
    }

    // Check if the record exists
    const [existing] = await pool.query(
      `SELECT * FROM returns_table WHERE return_id = ?`,
      [return_id]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Return ID ${return_id} not found`,
      });
    }

    // Build dynamic update query
    const fieldsToUpdate = [];
    const values = [];

    if (customer_id !== undefined) {
      fieldsToUpdate.push("customer_id = ?");
      values.push(customer_id);
    }

    if (returns_type !== undefined) {
      fieldsToUpdate.push("returns_type = ?");
      values.push(returns_type);
    }

    if (courier_no !== undefined) {
      fieldsToUpdate.push("courier_no = ?");
      values.push(courier_no);
    }

    if (transport_name !== undefined) {
      fieldsToUpdate.push("transport_name = ?");
      values.push(transport_name);
    }

    if (no_of_boxes !== undefined) {
      fieldsToUpdate.push("no_of_boxes = ?");
      values.push(no_of_boxes);
    }

    if (box_checked !== undefined) {
      fieldsToUpdate.push("box_checked = ?");
      values.push(box_checked);
    }

    // Add updated_date = current date (YYYY-MM-DD)
    const now = new Date();
    const formattedDate = now.toISOString().split('T')[0]; // e.g. "2025-10-27"

    fieldsToUpdate.push("updated_date = ?");
    values.push(formattedDate);

    // Add return_id for WHERE clause
    values.push(return_id);

    const updateQuery = `
      UPDATE returns_table
      SET ${fieldsToUpdate.join(", ")}
      WHERE return_id = ?
    `;

    await pool.query(updateQuery, values);

    res.json({
      success: true,
      message: `Return ID ${return_id} updated successfully`,
      updated_date: formattedDate,
    });
  } catch (error) {
    console.error("Error updating return:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Internal server error",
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

// Delete Credit - Update specific columns to NULL
const deleteCredit = async (req, res) => {
  console.log("Delete Credit: ", req.body);
  try {
    const { mra_no, credit_no, credit_id } = req.body;

    // 1️⃣ Validate inputs
    if (!credit_id) {
      return res.status(400).json({
        success: false,
        message: "credit_id is required",
      });
    }

    if (!mra_no && !credit_no) {
      return res.status(400).json({
        success: false,
        message: "Either MRA No or Credit No must be provided",
      });
    }

    // 2️⃣ Build dynamic UPDATE query based on input
    let query = "";
    let params = [];

    if (credit_no) {
      // Set credit_no and credit_date to NULL for the specific record
      query = `UPDATE credit_table SET credit_no = NULL, credit_date = NULL WHERE credit_no = ? AND credit_id = ?`;
      params = [credit_no, credit_id];
    } else if (mra_no) {
      // Set mra_no and mra_date to NULL for the specific record
      query = `UPDATE credit_table SET mra_no = NULL, mra_date = NULL WHERE mra_no = ? AND credit_id = ?`;
      params = [mra_no, credit_id];
    }

    console.log("Executing query:", query);
    console.log("With params:", params);

    // 3️⃣ Execute update query
    const [result] = await pool.query(query, params);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "No matching record found to update",
      });
    }

    res.status(200).json({
      success: true,
      message: "Credit data cleared successfully",
      updatedRows: result.affectedRows
    });

  } catch (error) {
    console.error("Error updating credit record:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Internal server error",
    });
  }
};
module.exports = {
  getReturnsData: getReturnsDataAPI,
  exportCurrentPage,
  exportAllData,
  getReturnsDataCore: getReturnsData,
  deleteReturn,
  updateReturn,
  insertCredit,
  deleteCredit
};