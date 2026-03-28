const pool = require("../../config/db");
const ExcelJS = require("exceljs");

// Get LR Update Table Data (companyId is optional)
const getLrData = async (req, res) => {
  try {
    const { companyId, page = 1, limit = 200, startDate, endDate, search } = req.query;

    // Pagination setup
    const offset = (page - 1) * limit;

    // WHERE conditions
    let whereConditions = [
      'c.customer_status = 1',
      'c.delete_status = 0'
    ];
    let queryParams = [];

    // Company filter (optional)
    if (companyId) {
      whereConditions.push('l.company_id = ?');
      queryParams.push(companyId);
    }

    // Date filters
    if (startDate) {
      whereConditions.push('DATE(l.invoice_date) >= ?');
      queryParams.push(startDate);
    }

    if (endDate) {
      whereConditions.push('DATE(l.invoice_date) <= ?');
      queryParams.push(endDate);
    }

    // Search filters
    if (search && search.trim() !== '') {
      const searchTerm = `%${search.trim()}%`;
      whereConditions.push(`
        (c.customer_name LIKE ? 
         OR c.customer_id LIKE ? 
         OR l.invoice_no LIKE ? 
         OR l.lr_no LIKE ? 
         OR l.courier_no LIKE ? 
         OR l.transport_name LIKE ? 
         OR c.customer_city LIKE ? 
         OR comp.company_name LIKE ?)
      `);
      queryParams.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
    }

    const whereClause = whereConditions.length ? `WHERE ${whereConditions.join(' AND ')}` : '';

    // Count query
    const countQuery = `
      SELECT COUNT(*) AS total
      FROM lrupdate_table l
      JOIN customer_table c ON l.customer_id = c.customer_id
      JOIN company_table comp ON l.company_id = comp.company_id
      ${whereClause}
    `;
    const [countResult] = await pool.query(countQuery, queryParams);
    const totalRecords = countResult[0].total;
    const totalPages = Math.ceil(totalRecords / limit);

    // Main data query with company name
    const dataQuery = `
      SELECT 
        l.no_of_data AS Sno,
        l.sales_id,
        l.created_at AS Created,
        comp.company_name AS \`Company name\`,
        l.company_id AS \`companyId\`,
        c.customer_id,
        c.customer_name AS \`Customer name\`,
        c.customer_city AS \`Customer city\`,
        l.courier_no AS \`Courier no\`,
        l.transport_name AS \`Transport Name\`,
        l.no_of_boxes,
        l.clubed_box_no AS \`Clubed Boxes\`,
        l.clubbed_from AS \`clubbed_from\`,
        l.reference_no AS \`Reference\`,
        l.weight AS Weight,
        l.invoice_no AS \`Invoice no\`,
        l.invoice_date AS \`Invoice date\`,
        l.invoice_value AS \`Invoice value\`,
        l.lr_no AS \`Lr no\`,
        l.lr_date AS \`Lr date\`,
        l.cheque_no AS \`Cheque no\`,
        l.cheque_date AS \`Cheque date\`,
        l.comment AS Comments,
        l.eway_bill_no AS \`Eway Bill\`,
        l.status,
        l.warehouse_id,
        l.driver_id,
        l.vehicle_no,
        l.delivery_person_id,
        l.agent_id,
        l.packed_time,
        l.out_time,
        l.delivered_time,
        l.chq_received_time,
        l.remark,
        l.delivered_status,
         l.others,
        l.stabilizer,
        l.water_heater,
        l.cables,
        l.conduit
      FROM lrupdate_table l
      JOIN customer_table c ON l.customer_id = c.customer_id
      JOIN company_table comp ON l.company_id = comp.company_id
      ${whereClause}
      ORDER BY STR_TO_DATE(l.invoice_date, '%Y-%m-%d') DESC, l.invoice_no DESC
      LIMIT ? OFFSET ?
    `;

    const [dataResult] = await pool.query(dataQuery, [...queryParams, parseInt(limit), parseInt(offset)]);
    const data = dataResult;

    res.json({
      success: true,
      data,
      currentPage: parseInt(page),
      totalPages,
      totalRecords,
      limit: parseInt(limit)
    });

  } catch (error) {
    console.error('Error fetching LR data:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// ==============================
// Common Helper for Excel Export
// ==============================
const exportToExcel = async (res, data, fileName) => {
  try {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("LR Report");

    // Define columns
    worksheet.columns = [
      { header: "Sno", key: "Sno", width: 10 },
      { header: "Created", key: "Created", width: 15 },
      { header: "Courier no", key: "Courier no", width: 20 },
      { header: "Transport Name", key: "Transport Name", width: 25 },
      { header: "Company name", key: "Company name", width: 25 },
      { header: "Customer name", key: "Customer name", width: 45 },
      { header: "Customer city", key: "Customer city", width: 20 },
      { header: "No Of boxes", key: "no_of_boxes", width: 15 },
      { header: "Reference", key: "Reference", width: 20 },
      { header: "Weight", key: "Weight", width: 10 },
      { header: "Invoice no", key: "Invoice no", width: 15 },
      { header: "Invoice date", key: "Invoice date", width: 15 },
      { header: "Invoice value", key: "Invoice value", width: 15 },
      { header: "Lr no", key: "Lr no", width: 15 },
      { header: "Lr date", key: "Lr date", width: 15 },
      { header: "Cheque no", key: "Cheque no", width: 20 },
      { header: "Cheque date", key: "Cheque date", width: 15 },
      { header: "Comments", key: "Comments", width: 30 }
    ];

    // Add data rows
    data.forEach((row, index) => {
      worksheet.addRow({ 
        Sno: index + 1, 
        ...row 
      });
    });

    // Style the header row
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE6E6FA' }
    };

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename=${fileName}.xlsx`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Error exporting to Excel:', error);
    throw error;
  }
};

// Date Format Helper Function For File Name
const formatDate = () => {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

// ==============================
// Get LR Current Page Export (pagination) - companyId optional
// ==============================
// ==============================
// Get LR Current Page Export (pagination) - companyId optional
// ==============================
const getLrCurrentPageExport = async (req, res) => {
  try {
    console.log("Very Bad: ",req.query);
    
    const { companyId, page = 1, limit = 200, startDate, endDate, search } = req.query;

    // Fix: Validate and provide defaults for page and limit
    const validatedPage = parseInt(page) || 1;
    const validatedLimit = parseInt(limit) || 200;
    
    // Ensure positive values
    const finalPage = Math.max(1, validatedPage);
    const finalLimit = Math.max(1, validatedLimit);
    
    const offset = (finalPage - 1) * finalLimit;

    // WHERE conditions - company_id is optional
    let whereConditions = [
      "c.customer_status = 1",
      "c.delete_status = 0"
    ];
    let queryParams = [];

    // Company filter (optional)
    if (companyId) {
      whereConditions.push("l.company_id = ?");
      queryParams.push(companyId);
    }

    if (startDate) {
      whereConditions.push("DATE(l.invoice_date) >= ?");
      queryParams.push(startDate);
    }
    if (endDate) {
      whereConditions.push("DATE(l.invoice_date) <= ?");
      queryParams.push(endDate);
    }
    if (search && search.trim() !== "") {
      const searchTerm = `%${search.trim()}%`;
      whereConditions.push(
        "(c.customer_name LIKE ? OR c.customer_id LIKE ? OR l.invoice_no LIKE ? OR l.lr_no LIKE ? OR l.courier_no LIKE ? OR l.transport_name LIKE ? OR c.customer_city LIKE ? OR comp.company_name LIKE ?)"
      );
      queryParams.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(" AND ")}` : "";

    const dataQuery = `
      SELECT 
        l.created_at AS Created,
        l.courier_no AS \`Courier no\`,
        l.transport_name AS \`Transport Name\`,
        comp.company_name AS \`Company name\`,
        c.customer_name AS \`Customer name\`,
        c.customer_city AS \`Customer city\`,
        l.no_of_boxes,
        l.reference_no AS \`Reference\`,
        l.weight AS Weight,
        l.invoice_no AS \`Invoice no\`,
        l.invoice_date AS \`Invoice date\`,
        l.invoice_value AS \`Invoice value\`,
        l.lr_no AS \`Lr no\`,
        l.lr_date AS \`Lr date\`,
        l.cheque_no AS \`Cheque no\`,
        l.cheque_date AS \`Cheque date\`,
        l.comment AS Comments
      FROM lrupdate_table l
      JOIN customer_table c ON l.customer_id = c.customer_id
      JOIN company_table comp ON l.company_id = comp.company_id
      ${whereClause}
      ORDER BY STR_TO_DATE(l.invoice_date, '%Y-%m-%d') DESC, l.invoice_no DESC
      LIMIT ? OFFSET ?
    `;
//     console.log("I KISS YOU: ",dataQuery);
    
// console.log("I LOVE YOU : ",queryParams);

    const [dataResult] = await pool.query(dataQuery, [...queryParams, finalLimit, offset]);
    const data = dataResult;
    const today = formatDate();
    
    return await exportToExcel(res, data, `lr_report_page_${finalPage}_${today}`);
  } catch (error) {
    console.error("Error exporting LR Current Page data:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};  

// ==============================
// Get LR Company Export (companyId optional)
// ==============================
const getLrCompanyExport = async (req, res) => {
  try {
    console.log("Happy: ",req.query);
    
    const { companyId } = req.query;

    let whereConditions = [
      "c.customer_status = 1",
      "c.delete_status = 0"
    ];
    let queryParams = [];

    // Company filter (optional)
    if (companyId) {
      whereConditions.push("l.company_id = ?");
      queryParams.push(companyId);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(" AND ")}` : "";

    // Query all data (with optional company filter)
    const dataQuery = `
      SELECT 
        l.created_at AS Created,
        l.courier_no AS \`Courier no\`,
        l.transport_name AS \`Transport Name\`,
        comp.company_name AS \`Company name\`,
        c.customer_name AS \`Customer name\`,
        c.customer_city AS \`Customer city\`,
        l.no_of_boxes,
        l.reference_no AS \`Reference\`,
        l.weight AS Weight,
        l.invoice_no AS \`Invoice no\`,
        l.invoice_date AS \`Invoice date\`,
        l.invoice_value AS \`Invoice value\`,
        l.lr_no AS \`Lr no\`,
        l.lr_date AS \`Lr date\`,
        l.cheque_no AS \`Cheque no\`,
        l.cheque_date AS \`Cheque date\`,
        l.comment AS Comments
      FROM lrupdate_table l
      JOIN customer_table c ON l.customer_id = c.customer_id
      JOIN company_table comp ON l.company_id = comp.company_id
      ${whereClause}
      ORDER BY STR_TO_DATE(l.invoice_date, '%Y-%m-%d') DESC, l.invoice_no DESC
    `;

    const [dataResult] = await pool.query(dataQuery, queryParams);
    const data = dataResult;
    const today = formatDate();

    const fileName = companyId ? `lr_company_${companyId}_${today}` : `lr_all_companies_${today}`;
    return await exportToExcel(res, data, fileName);
  } catch (error) {
    console.error("Error exporting LR Company data:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// ==============================
// Get LR Full Export (company optional + filters)
// ==============================
const getLrFullExport = async (req, res) => {
  try {
    const { companyId, startDate, endDate, search } = req.query;

    // Build WHERE conditions
    let whereConditions = [
      "c.customer_status = 1",
      "c.delete_status = 0"
    ];
    let queryParams = [];

    // Company filter (optional)
    if (companyId) {
      whereConditions.push("l.company_id = ?");
      queryParams.push(companyId);
    }

    if (startDate) {
      whereConditions.push("DATE(l.invoice_date) >= ?");
      queryParams.push(startDate);
    }

    if (endDate) {
      whereConditions.push("DATE(l.invoice_date) <= ?");
      queryParams.push(endDate);
    }

    if (search && search.trim() !== "") {
      const searchTerm = `%${search.trim()}%`;
      whereConditions.push(
        "(c.customer_name LIKE ? OR c.customer_id LIKE ? OR l.invoice_no LIKE ? OR l.lr_no LIKE ? OR l.courier_no LIKE ? OR l.transport_name LIKE ? OR c.customer_city LIKE ? OR comp.company_name LIKE ?)"
      );
      queryParams.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(" AND ")}` : "";

    // Query filtered data
    const dataQuery = `
      SELECT 
        l.created_at AS Created,
        l.courier_no AS \`Courier no\`,
        l.transport_name AS \`Transport Name\`,
        comp.company_name AS \`Company name\`,
        c.customer_name AS \`Customer name\`,
        c.customer_city AS \`Customer city\`,
        l.no_of_boxes,
        l.reference_no AS \`Reference\`,
        l.weight AS Weight,
        l.invoice_no AS \`Invoice no\`,
        l.invoice_date AS \`Invoice date\`,
        l.invoice_value AS \`Invoice value\`,
        l.lr_no AS \`Lr no\`,
        l.lr_date AS \`Lr date\`,
        l.cheque_no AS \`Cheque no\`,
        l.cheque_date AS \`Cheque date\`,
        l.comment AS Comments
      FROM lrupdate_table l
      JOIN customer_table c ON l.customer_id = c.customer_id
      JOIN company_table comp ON l.company_id = comp.company_id
      ${whereClause}
      ORDER BY STR_TO_DATE(l.invoice_date, '%Y-%m-%d') DESC, l.invoice_no DESC
    `;

    const [dataResult] = await pool.query(dataQuery, queryParams);
    const data = dataResult;
    const today = formatDate();

    const fileName = companyId ? `lr_full_export_company_${companyId}_${today}` : `lr_full_export_all_${today}`;
    return await exportToExcel(res, data, fileName);
  } catch (error) {
    console.error("Error exporting LR Full data:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// ==============================
// Wrapper Function (decides which one to run)
// ==============================
const getLrExport = async (req, res) => {
  const { companyId, startDate, endDate, search, page, limit } = req.query;

  const hasFilters =
    (startDate && startDate.trim() !== "") ||
    (endDate && endDate.trim() !== "") ||
    (search && search.trim() !== "");

  const hasPagination = page && limit;

  if (hasPagination) {
    return getLrCurrentPageExport(req, res);
  } else if (hasFilters) {
    return getLrFullExport(req, res);
  } else {
    return getLrCompanyExport(req, res);
  }
};

// Delete invoice from lrupdate_table
const deleteLrUpdate = async (req, res) => {
  try {
    const { sales_id} = req.body;
console.log(req.body);

    if (!sales_id) {
      return res.status(400).json({
        success: false,
        message: "sales_id is required"
      });
    }

    // Delete from lrupdate_table
    const deleteLrUpdateQuery = `
      DELETE FROM lrupdate_table 
      WHERE sales_id = ? `;
    
    const [result] = await pool.query(deleteLrUpdateQuery, [sales_id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found"
      });
    }

    res.json({
      success: true,
      message: "LR Record deleted successfully",
      affectedRows: result.affectedRows
    });

  } catch (error) {
    console.error("Error deleting invoice:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
};

// Update LR Update record
// Update LR Update record with validation
const updateLrupdate = async (req, res) => {
   console.log("🔵 BACKEND - Received data:", JSON.stringify(req.body, null, 2));
  console.log("🔵 LR_NO value:", req.body.lr_no, "Type:", typeof req.body.lr_no)
  try {
    const {
      sales_id,
      no_of_boxes,
      weight,
      cheque_date,
      cheque_no,
      lr_no,
      lr_date,
      courier_no,
      transport_name
    } = req.body;

    // Validate required field
    if (!sales_id) {
      return res.status(400).json({
        success: false,
        message: 'sales_id is required'
      });
    }

    // First, check if the record exists
    const checkQuery = 'SELECT sales_id FROM lrupdate_table WHERE sales_id = ?';
    const [existingRecord] = await pool.query(checkQuery, [sales_id]);

    if (existingRecord.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Record not found with the provided sales_id'
      });
    }

    // Build dynamic update query
    const updateFields = [];
    const params = [];

    // Helper function to validate and add field
    const addField = (fieldName, value, validationFn = null) => {
      if (value !== undefined && value !== null && value !== '') {
        if (validationFn && !validationFn(value)) {
          throw new Error(`Invalid value for ${fieldName}`);
        }
        updateFields.push(`${fieldName} = ?`);
        params.push(value);
      }
    };

    // Add fields with basic validation
    addField('no_of_boxes', no_of_boxes);
    addField('weight', weight);
    addField('cheque_date', cheque_date);
    addField('cheque_no', cheque_no);
    addField('lr_no', lr_no);
    addField('lr_date', lr_date);
    addField('courier_no', courier_no);
    addField('transport_name', transport_name);

    // If no fields to update
    if (updateFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one field must be provided for update'
      });
    }

    // Add updated_date
    updateFields.push('updated_date = ?');
    params.push(new Date().toISOString().split('T')[0]);

    // Add sales_id to params for WHERE clause
    params.push(sales_id);

    // Build and execute update query
    const updateQuery = `
      UPDATE lrupdate_table 
      SET ${updateFields.join(', ')} 
      WHERE sales_id = ?
    `;

    const [result] = await pool.query(updateQuery, params);

    // Get the updated record
    const selectQuery = `
      SELECT 
        sales_id,
        no_of_boxes,
        weight,
        cheque_date,
        cheque_no,
        lr_no,
        lr_date,
        courier_no,
        transport_name,
        updated_date,
        invoice_no,
        company_id,
        customer_id
      FROM lrupdate_table 
      WHERE sales_id = ?
    `;

    const [updatedRecord] = await pool.query(selectQuery, [sales_id]);

    res.json({
      success: true,
      message: 'LR record updated successfully',
      data: updatedRecord[0],
      updatedFields: updateFields.filter(field => !field.includes('updated_date')).map(field => field.split(' = ')[0])
    });

  } catch (error) {
    console.error('Error updating LR record:', error);
    
    if (error.message.includes('Invalid value for')) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

module.exports = {
  getLrData,
  getLrCurrentPageExport,
  getLrCompanyExport,
  getLrFullExport,
  getLrExport,
  deleteLrUpdate,
  updateLrupdate
};