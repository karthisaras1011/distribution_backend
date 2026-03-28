const pool = require("../../config/db");
const ExcelJS = require("exceljs");

// Get LR Update Table Data (based on your DB structure)
// Get LR Update Table Data with Company Name
const getLrData = async (req, res) => {
  console.log("Hi Dude: ", req.query);
  
  try {
    const { companyId, page = 1, limit = 200, startDate, endDate, search, companyFilter } = req.query;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        message: "Company ID is required"
      });
    }

    // Handle multiple company IDs (can be string or array)
    let companyIds = [];
    
    if (Array.isArray(companyId)) {
      // If companyId is an array, use all values
      companyIds = companyId;
    } else if (typeof companyId === 'string') {
      // If it's a string, check if it contains multiple IDs
      if (companyId.includes(',')) {
        companyIds = companyId.split(',').map(id => id.trim());
      } else {
        companyIds = [companyId];
      }
    } else {
      companyIds = [companyId.toString()];
    }

    // Verify companies exist
    const placeholders = companyIds.map(() => '?').join(',');
    const companyQuery = `
      SELECT company_id, company_name 
      FROM company_table 
      WHERE company_id IN (${placeholders}) AND delete_status = 0
    `;
    const [companyResult] = await pool.query(companyQuery, companyIds);

    if (companyResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No valid companies found"
      });
    }

    console.log("Querying for company IDs:", companyIds);
    console.log("Company filter from frontend:", companyFilter);

    // Pagination setup
    const offset = (page - 1) * limit;

    // WHERE conditions
    let whereConditions = [
      'c.customer_status = 1',
      'c.delete_status = 0'
    ];
    
    let queryParams = [];

    // Handle multiple company IDs in WHERE condition
    if (companyIds.length > 0) {
      const companyPlaceholders = companyIds.map(() => '?').join(',');
      whereConditions.push(`l.company_id IN (${companyPlaceholders})`);
      queryParams.push(...companyIds);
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
        l.no_of_boxes AS \`Regular boxes\`,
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
        l.conduit,
        l.booking_date,
        l.booking_status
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
      { header: "Regular boxes", key: "Regular boxes", width: 15 },
      { header: "Clubed boxes", key: "Clubed boxes", width: 15 },
      { header: "clubbed_from", key: "clubbed_from", width: 20 },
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
// Get LR Current Page Export (pagination)
// ==============================
const getLrCurrentPageExport = async (req, res) => {
  try {
    const { companyId, page = 1, limit = 200, startDate, endDate, search } = req.query;

    if (!companyId) {
      return res.status(400).json({ success: false, message: "Company ID is required" });
    }

    // Get company name
    const companyQuery = "SELECT company_name FROM company_table WHERE company_id = ? AND delete_status = 0";
    const [companyResult] = await pool.query(companyQuery, [companyId]);

    if (companyResult.length === 0) {
      return res.status(404).json({ success: false, message: "Company not found" });
    }

    const companyName = companyResult[0].company_name;
    const offset = (page - 1) * limit;

    // WHERE conditions - FIXED: using company_id instead of company_name
    let whereConditions = [
      "c.customer_status = 1",
      "c.delete_status = 0",
      "l.company_id = ?"
    ];
    let queryParams = [companyId];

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
        l.no_of_boxes AS \`Regular boxes\`,
        l.clubed_box_no AS \`Clubed boxes\`,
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
        l.comment AS Comments
      FROM lrupdate_table l
      JOIN customer_table c ON l.customer_id = c.customer_id
      JOIN company_table comp ON l.company_id = comp.company_id
      ${whereClause}
      ORDER BY STR_TO_DATE(l.invoice_date, '%Y-%m-%d') DESC, l.invoice_no DESC
      LIMIT ? OFFSET ?
    `;

    const [dataResult] = await pool.query(dataQuery, [...queryParams, parseInt(limit), parseInt(offset)]);
    const data = dataResult;
    const today = formatDate();

    return await exportToExcel(res, data, `lr_report_page_${page}_${today}`);
  } catch (error) {
    console.error("Error exporting LR Current Page data:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// ==============================
// Get LR Company Export (only companyId)
// ==============================
const getLrCompanyExport = async (req, res) => {
  try {
    const { companyId } = req.query;

    if (!companyId) {
      return res.status(400).json({ success: false, message: "Company ID is required" });
    }

    // Get company name
    const companyQuery = "SELECT company_name FROM company_table WHERE company_id = ? AND delete_status = 0";
    const [companyResult] = await pool.query(companyQuery, [companyId]);

    if (companyResult.length === 0) {
      return res.status(404).json({ success: false, message: "Company not found" });
    }

    const companyName = companyResult[0].company_name;

    // Query all data for company
    const dataQuery = `
      SELECT 
        l.created_at AS Created,
        l.courier_no AS \`Courier no\`,
        l.transport_name AS \`Transport Name\`,
        comp.company_name AS \`Company name\`,
        c.customer_name AS \`Customer name\`,
        c.customer_city AS \`Customer city\`,
        l.no_of_boxes AS \`Regular boxes\`,
        l.clubed_box_no AS \`Clubed boxes\`,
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
        l.comment AS Comments
      FROM lrupdate_table l
      JOIN customer_table c ON l.customer_id = c.customer_id
      JOIN company_table comp ON l.company_id = comp.company_id
      WHERE c.customer_status = 1 
        AND c.delete_status = 0
        AND l.company_id = ?
      ORDER BY STR_TO_DATE(l.invoice_date, '%Y-%m-%d') DESC, l.invoice_no DESC
    `;

    const [dataResult] = await pool.query(dataQuery, [companyId]);
    const data = dataResult;
    const today = formatDate();

    return await exportToExcel(res, data, `lr_company_${companyName}_${today}`);
  } catch (error) {
    console.error("Error exporting LR Company data:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// ==============================
// Get LR Full Export (company + filters)
// ==============================
const getLrFullExport = async (req, res) => {
  try {
    const { companyId, startDate, endDate, search } = req.query;

    if (!companyId) {
      return res.status(400).json({ success: false, message: "Company ID is required" });
    }

    // Get company name
    const companyQuery = "SELECT company_name FROM company_table WHERE company_id = ? AND delete_status = 0";
    const [companyResult] = await pool.query(companyQuery, [companyId]);

    if (companyResult.length === 0) {
      return res.status(404).json({ success: false, message: "Company not found" });
    }

    const companyName = companyResult[0].company_name;

    // Build WHERE conditions
    let whereConditions = [
      "c.customer_status = 1",
      "c.delete_status = 0",
      "l.company_id = ?"
    ];
    let queryParams = [companyId];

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
        l.no_of_boxes AS \`Regular boxes\`,
        l.clubed_box_no AS \`Clubed boxes\`,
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

    return await exportToExcel(res, data, `lr_full_export_${today}`);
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

  if (!companyId) {
    return res.status(400).json({
      success: false,
      message: "Company ID is required"
    });
  }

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
    const { sales_id } = req.body;
    console.log(req.body);

    if (!sales_id) {
      return res.status(400).json({
        success: false,
        message: "sales_id is required"
      });
    }

    // Delete from lrupdate_table based on sales_id
    const deleteLrUpdateQuery = `
      DELETE FROM lrupdate_table 
      WHERE sales_id = ?`;

    const [result] = await pool.query(deleteLrUpdateQuery, [sales_id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Record not found"
      });
    }

    res.json({
      success: true,
      message: "Record deleted successfully",
      affectedRows: result.affectedRows
    });

  } catch (error) {
    console.error("Error deleting record:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
};

// Update LR Update record
// const updateLrupdate = async (req, res) => {
//   try {
//     const { id, _raw, ...newData } = req.body;
//     console.log("UpdateData:", req.body);

//     if ((!id && !_raw?.Sno && !_raw?.no_of_data) || !_raw) {
//       return res.status(400).json({
//         success: false,
//         message: "ID or valid raw data (with no_of_data) is required for update"
//       });
//     }

//     // ✅ Get proper record identifier
//     const recordId = _raw.no_of_data || _raw.Sno || id;

//     // Field mapping between frontend and DB 
//     const fieldMapping = {
//       courierNo: 'courier_no',
//       transportName: 'transport_name',
//       companyId: 'company_id',
//       regularBoxes: 'no_of_boxes',
//       clubedBoxes: 'clubed_box_no',
//       caseSplitUp: 'clubbed_from',
//       weight: 'weight',
//       invoiceNo: 'invoice_no',
//       invoiceDate: 'invoice_date',
//       invoiceValue: 'invoice_value',
//       lrNo: 'lr_no',
//       lrDate: 'lr_date',
//       chequeNo: 'cheque_no',
//       chequeDate: 'cheque_date',
//       comments: 'comment',
//       ewayBillNo: 'eway_bill_no',
//       status: 'status',
//       vehicleNo: 'vehicle_no',
//       warehouseId: 'warehouse_id',
//       agentId: 'agent_id',
//       chqReceivedTime: 'chq_received_time',
//       deliveredTime: 'delivered_time',
//       deliveryPersonId: 'delivery_person_id',
//       driverId: 'driver_id',
//       outTime: 'out_time',
//       packedTime: 'packed_time',
//       remark: 'remark',
//     };


//     const rawToFrontendMapping = {
//       'Courier no': 'courierNo',
//       'Transport Name': 'transportName',
//       'companyId': 'companyId',
//       'Regular boxes': 'regularBoxes',
//       'Clubed Boxes': 'clubedBoxes',
//       'Case Split-up': 'caseSplitUp',
//       'Weight': 'weight',
//       'Invoice no': 'invoiceNo',
//       'Invoice date': 'invoiceDate',
//       'Invoice value': 'invoiceValue',
//       'Lr no': 'lrNo',
//       'Lr date': 'lrDate',
//       'Cheque no': 'chequeNo',
//       'Cheque date': 'chequeDate',
//       'Comments': 'comments',
//       'Eway Bill': 'ewayBillNo',
      
//     };
//     const updateFields = [];
//     const updateValues = [];

//     // Compare and collect changed fields
//     Object.keys(fieldMapping).forEach(frontendField => {
//       const dbField = fieldMapping[frontendField];
//       const newValue = newData[frontendField];

//       let oldValue;
//       for (const [rawField, mappedField] of Object.entries(rawToFrontendMapping)) {
//         console.log(rawField,':',mappedField);
        
//         if (mappedField === frontendField && _raw[rawField] !== undefined) {
//           oldValue = _raw[rawField];
//           break;
//         }
//       }

//       if (oldValue === undefined) {
//         oldValue = _raw[frontendField] || _raw[dbField];
//       }

//       if (frontendField === 'regularBoxes' && oldValue === undefined) {
//         oldValue = _raw['Regular boxes'] || _raw['no_of_boxes'];
//       }
//       if (frontendField === 'clubedBoxes' && oldValue === undefined) {
//         oldValue = _raw['Clubed Boxes'] || _raw['clubed_box_no'];
//       }
//       if(frontendField === 'caseSplitUp'){
//         console.log("OLd Check: ",frontendField);
//         console.log("First comes: ",oldValue);
//         oldValue = _raw['Case Split-up'] || _raw['clubbed_from'];
//         console.log(oldValue);
        
        
//       }

//       if (frontendField === 'caseSplitUp' && oldValue === undefined) {
//         oldValue = _raw['Case Split-up'] || _raw['clubbed_from'];
        
        
//       }

//       const newValueStr = newValue != null ? String(newValue) : '';
//       const oldValueStr = oldValue != null ? String(oldValue) : '';

//       if (newValueStr !== oldValueStr) {
//         updateFields.push(`${dbField} = ?`);
//         updateValues.push(newValue);
//         console.log(`Field changed: ${frontendField} (DB: ${dbField})`);
//         console.log(`Old: ${oldValueStr}, New: ${newValueStr}`);
//       }
//     });

//     if (updateFields.length === 0) {
//       return res.json({
//         success: true,
//         message: "No changes detected",
//         changedFields: []
//       });
//     }

//     // ✅ Add updated_date and WHERE condition using correct id
//     updateFields.push('updated_date = CURRENT_TIMESTAMP');
//     updateValues.push(recordId);

//     const updateQuery = `
//       UPDATE lrupdate_table
//       SET ${updateFields.join(', ')}
//       WHERE no_of_data = ?
//     `;

//     console.log("Update Query:", updateQuery);
//     console.log("Update Values:", updateValues);

//     const [result] = await pool.query(updateQuery, updateValues);

//     if (result.affectedRows === 0) {
//       return res.status(404).json({
//         success: false,
//         message: "Record not found or no changes made"
//       });
//     }

//     res.json({
//       success: true,
//       message: "Record updated successfully",
//       changedFields: updateFields,
//       affectedRows: result.affectedRows
//     });

//   } catch (error) {
//     console.error("Error Update:", error);
//     res.status(500).json({
//       success: false,
//       message: "Internal server error"
//     });
//   }
// };

// Update LR Update record
const updateLrupdate = async (req, res) => {
  try {
    const { id, _raw, ...newData } = req.body;
    console.log("UpdateData:", req.body);

    if ((!id && !_raw?.Sno && !_raw?.no_of_data) || !_raw) {
      return res.status(400).json({
        success: false,
        message: "ID or valid raw data (with no_of_data) is required for update"
      });
    }

    // ✅ Get proper record identifier
    const recordId = _raw.no_of_data || _raw.Sno || id;

    // Field mapping between frontend and DB 
    const fieldMapping = {
      courierNo: 'courier_no',
      transportName: 'transport_name',
      companyId: 'company_id',
      regularBoxes: 'no_of_boxes',
      clubedBoxes: 'clubed_box_no',
      // Map both caseSplitUp and invoiceNumbers to clubbed_from
      caseSplitUp: 'clubbed_from',
      invoiceNumbers: 'clubbed_from',
      weight: 'weight',
      invoiceNo: 'invoice_no',
      invoiceDate: 'invoice_date',
      invoiceValue: 'invoice_value',
      lrNo: 'lr_no',
      lrDate: 'lr_date',
      chequeNo: 'cheque_no',
      chequeDate: 'cheque_date',
      comments: 'comment',
      ewayBillNo: 'eway_bill_no',
      status: 'status',
      vehicleNo: 'vehicle_no',
      warehouseId: 'warehouse_id',
      agentId: 'agent_id',
      chqReceivedTime: 'chq_received_time',
      deliveredTime: 'delivered_time',
      deliveryPersonId: 'delivery_person_id',
      driverId: 'driver_id',
      outTime: 'out_time',
      packedTime: 'packed_time',
      remark: 'remark',
    };

    const rawToFrontendMapping = {
      'Courier no': 'courierNo',
      'Transport Name': 'transportName',
      'companyId': 'companyId',
      'Regular boxes': 'regularBoxes',
      'Clubed Boxes': 'clubedBoxes',
      'Case Split-up': 'caseSplitUp',
      'Weight': 'weight',
      'Invoice no': 'invoiceNo',
      'Invoice date': 'invoiceDate',
      'Invoice value': 'invoiceValue',
      'Lr no': 'lrNo',
      'Lr date': 'lrDate',
      'Cheque no': 'chequeNo',
      'Cheque date': 'chequeDate',
      'Comments': 'comments',
      'Eway Bill': 'ewayBillNo',
    };
    
    const updateFields = [];
    const updateValues = [];

    // Track which fields we've already processed to avoid duplicates
    const processedFields = new Set();

    // Compare and collect changed fields
    Object.keys(fieldMapping).forEach(frontendField => {
      const dbField = fieldMapping[frontendField];
      
      // Skip if we've already processed this database field
      if (processedFields.has(dbField)) {
        return;
      }
      
      const newValue = newData[frontendField];

      let oldValue;

      // Special handling for clubbed_from (which can come from caseSplitUp or invoiceNumbers)
      if (dbField === 'clubbed_from') {
        // Get the value from invoiceNumbers if available, otherwise from caseSplitUp
        const valueToUse = newData.invoiceNumbers !== undefined 
          ? newData.invoiceNumbers 
          : newData.caseSplitUp;
        
        // Parse the old value from _raw
        try {
          if (typeof _raw.clubbed_from === 'string') {
            oldValue = JSON.parse(_raw.clubbed_from);
          } else {
            oldValue = _raw.clubbed_from || [];
          }
          
          // Ensure it's an array
          if (!Array.isArray(oldValue)) {
            oldValue = oldValue ? [oldValue] : [];
          }
        } catch (e) {
          oldValue = [];
        }

        // Ensure newValue is an array
        const newArray = Array.isArray(valueToUse) ? valueToUse : 
                        (valueToUse ? [valueToUse] : []);
        
        // Compare arrays
        const sortedNew = [...newArray].sort();
        const sortedOld = [...oldValue].sort();
        
        if (JSON.stringify(sortedNew) !== JSON.stringify(sortedOld)) {
          updateFields.push(`${dbField} = ?`);
          // Store as JSON string in database
          updateValues.push(JSON.stringify(newArray));
          console.log(`Field changed: clubbed_from (from ${frontendField})`);
          console.log(`Old:`, oldValue, `New:`, newArray);
        }
        
        processedFields.add(dbField);
        return;
      }

      // For other fields, use the existing logic
      for (const [rawField, mappedField] of Object.entries(rawToFrontendMapping)) {
        if (mappedField === frontendField && _raw[rawField] !== undefined) {
          oldValue = _raw[rawField];
          break;
        }
      }

      if (oldValue === undefined) {
        oldValue = _raw[frontendField] || _raw[dbField];
      }

      if (frontendField === 'regularBoxes' && oldValue === undefined) {
        oldValue = _raw['Regular boxes'] || _raw['no_of_boxes'];
      }
      if (frontendField === 'clubedBoxes' && oldValue === undefined) {
        oldValue = _raw['Clubed Boxes'] || _raw['clubed_box_no'];
      }

      const newValueStr = newValue != null ? String(newValue) : '';
      const oldValueStr = oldValue != null ? String(oldValue) : '';

      if (newValueStr !== oldValueStr) {
        updateFields.push(`${dbField} = ?`);
        updateValues.push(newValue);
        console.log(`Field changed: ${frontendField} (DB: ${dbField})`);
        console.log(`Old: ${oldValueStr}, New: ${newValueStr}`);
      }
      
      processedFields.add(dbField);
    });

    if (updateFields.length === 0) {
      return res.json({
        success: true,
        message: "No changes detected",
        changedFields: []
      });
    }

    // ✅ Add updated_date and WHERE condition using correct id
    updateFields.push('updated_date = CURRENT_TIMESTAMP');
    updateValues.push(recordId);

    const updateQuery = `
      UPDATE lrupdate_table
      SET ${updateFields.join(', ')}
      WHERE no_of_data = ?
    `;

    console.log("Update Query:", updateQuery);
    console.log("Update Values:", updateValues);

    const [result] = await pool.query(updateQuery, updateValues);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Record not found or no changes made"
      });
    }

    res.json({
      success: true,
      message: "Record updated successfully",
      changedFields: updateFields,
      affectedRows: result.affectedRows
    });

  } catch (error) {
    console.error("Error Update:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
};

const   clubInvoiceLr = async (req, res) => {
  try {
    const { company_id, salesIds, invoiceNos, clubed_box_no } = req.body;
    console.log('na varen',req.body);
    

    // Validate required fields
    if (!company_id || !salesIds || !invoiceNos || !clubed_box_no) {
      return res.status(400).json({
        success: false,
        message: "company_id, salesIds, invoiceNos, and clubed_box_no are required"
      });
    }

    // Validate that salesIds and invoiceNos are arrays
    if (!Array.isArray(salesIds) || !Array.isArray(invoiceNos)) {
      return res.status(400).json({
        success: false,
        message: "salesIds and invoiceNos must be arrays"
      });
    }

    // Get company details
    const companyQuery = `
      SELECT reference_id, sequence_no, product_type 
      FROM company_table 
      WHERE company_id = ? AND delete_status = 0 AND company_status = 1
    `;

    const [companyResult] = await pool.query(companyQuery, [company_id]);

    if (companyResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Company not found or inactive"
      });
    }

    const company = companyResult[0];
    const { reference_id, sequence_no, product_type } = company;

    let reference_no;

    // Generate reference number based on product type
    if (product_type === 'PHARMA') {
      reference_no = `C${reference_id}${sequence_no}`;
    } else {
      // For other product types, you can modify this logic as needed
      reference_no = `C${reference_id}${sequence_no}`;
    }

    // Prepare clubbed_from string from invoiceNos array
    const clubbed_from = JSON.stringify(invoiceNos);

    // Update each sales record in lrupdate_table
    const updatePromises = salesIds.map(async (salesId) => {
      const updateQuery = `
        UPDATE lrupdate_table 
        SET 
          clubed_box_no = ?,
          reference_no = ?,
          clubbed_from = ?,
          updated_date = CURRENT_TIMESTAMP
        WHERE sales_id = ?
      `;

      return pool.query(updateQuery, [
        clubed_box_no,
        reference_no,
        clubbed_from,
        salesId
      ]);
    });

    // Execute all update queries
    await Promise.all(updatePromises);

    // Increment sequence_no in company_table
    const newSequenceNo = sequence_no + 1;
    const updateCompanyQuery = `
      UPDATE company_table 
      SET sequence_no = ? 
      WHERE company_id = ?
    `;

    await pool.query(updateCompanyQuery, [newSequenceNo, company_id]);

    res.json({
      success: true,
      message: "Invoices clubbed successfully",
      data: {
        reference_no,
        clubed_box_no,
        clubbed_from,
        updated_sales_ids: salesIds,
        new_sequence_no: newSequenceNo
      }
    });

  } catch (error) {
    console.error("Error clubbing invoices:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

const caseUpdate = async (req, res) => {
  try {
    const { sales_id, reference, others, stabilizer, water_heater, cables, conduit } = req.body;
    console.log('received',req.body);
    

    // Check if at least one identifier is provided
    if (!reference && !sales_id) {
      return res.status(400).json({
        success: false,
        message: "Either reference number or sales ID is required"
      });
    }

    // Build the update query dynamically based on provided fields
    let updateFields = [];
    let queryParams = [];

    if (others !== undefined) {
      updateFields.push("Others = ?");
      queryParams.push(others);
    }
    if (stabilizer !== undefined) {
      updateFields.push("Stabilizer = ?");
      queryParams.push(stabilizer);
    }
    if (water_heater !== undefined) {
      updateFields.push("Water_heater = ?");
      queryParams.push(water_heater);
    }
    if (cables !== undefined) {
      updateFields.push("Cables = ?");
      queryParams.push(cables);
    }
    if (conduit !== undefined) {
      updateFields.push("Conduit = ?");
      queryParams.push(conduit);
    }

    // If no fields to update, return error
    if (updateFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one field to update is required"
      });
    }

    // Determine the WHERE clause based on provided identifier
    let whereClause = "";
    if (reference) {
      whereClause = "WHERE reference_no = ?";
      queryParams.push(reference);
    } else {
      whereClause = "WHERE sales_id = ?";
      queryParams.push(sales_id);
    }

    // Construct the SQL query
    const sql = `
      UPDATE lrupdate_table 
      SET ${updateFields.join(", ")} 
      ${whereClause}
    `;

    // Execute the query
    const [result] = await pool.execute(sql, queryParams);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "No record found with the provided identifier"
      });
    }

    res.status(200).json({
      success: true,
      message: "Record updated successfully",
      affectedRows: result.affectedRows
    });

  } catch (error) {
    console.error("Error in caseUpdate:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

const deleteClub = async (req, res) => {
  try {
    const { reference_no } = req.body;
    
    console.log("Delete Club Request - Reference No:", reference_no);

    if (!reference_no) {
      return res.status(400).json({
        success: false,
        message: "Reference number is required"
      });
    }

    // Start a transaction to ensure data consistency
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // First, get all records with this reference number
      const selectQuery = `
        SELECT sales_id, clubbed_from, clubed_box_no 
        FROM lrupdate_table 
        WHERE reference_no = ?
      `;
      
      const [records] = await connection.query(selectQuery, [reference_no]);

      if (records.length === 0) {
        await connection.rollback();
        connection.release();
        return res.status(404).json({
          success: false,
          message: "No records found with the provided reference number"
        });
      }

      console.log(`Found ${records.length} records to unclub`);

      // Update all records with this reference number - set club fields to NULL
      const updateQuery = `
        UPDATE lrupdate_table 
        SET 
          clubed_box_no = NULL,
          reference_no = NULL,
          clubbed_from = NULL,
          updated_date = CURRENT_TIMESTAMP
        WHERE reference_no = ?
      `;

      const [updateResult] = await connection.query(updateQuery, [reference_no]);

      // Commit the transaction
      await connection.commit();
      connection.release();

      res.json({
        success: true,
        message: "Club deleted successfully",
        data: {
          reference_no,
          affected_rows: updateResult.affectedRows,
          unclubbed_records: records.length
        }
      });

    } catch (error) {
      // Rollback in case of error
      await connection.rollback();
      connection.release();
      throw error;
    }

  } catch (error) {
    console.error("Error deleting club:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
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
  updateLrupdate,
  clubInvoiceLr,
  caseUpdate,
  deleteClub
};