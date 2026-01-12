const pool = require("../../config/db");
const ExcelJS = require("exceljs");
const PDFDocument = require('pdfkit-table');

const fetchData = async (queryParams) => {
  const {
    company_id,
    page = 1,
    limit = 10,
    search = "",
    start_date,
    end_date,
    box_no,
    sort_by = "e.created_date",
    sort_order = "DESC"
  } = queryParams;

  if (!company_id) {
    throw new Error("company_id is required");
  }

  const offset = (page - 1) * limit;

  let whereConditions = ["e.salable = 1", "c.company_id = ?"];
  let queryParamsArray = [company_id];

  if (search) {
    whereConditions.push(`
      (c.company_name LIKE ? OR 
       cust.customer_name LIKE ? OR 
       cust.customer_city LIKE ? OR 
       m.material LIKE ? OR 
       m.description LIKE ? OR 
       m.batch_no LIKE ? OR
       e.box_no LIKE ?)
    `);
    const searchTerm = `%${search}%`;
    queryParamsArray.push(
      searchTerm, searchTerm, searchTerm, 
      searchTerm, searchTerm, searchTerm, searchTerm
    );
  }

  if (start_date) {
    whereConditions.push("e.created_date >= ?");
    queryParamsArray.push(start_date);
  }

  if (end_date) {
    whereConditions.push("e.created_date <= ?");
    queryParamsArray.push(end_date);
  }

  if (box_no) {
    whereConditions.push("e.box_no = ?");
    queryParamsArray.push(box_no);
  }

  const whereClause = whereConditions.length > 0 
    ? `WHERE ${whereConditions.join(" AND ")}` 
    : "";

  const dataQuery = `
    SELECT
      e.created_date,
      c.company_name,
      cust.customer_name,
      cust.customer_city,
      m.material,
      m.description,
      m.batch_no,
      m.expiry_date,
      e.qty,
      e.free_qty,
      e.condition_type,
      e.box_no
    FROM ebs_table e
    LEFT JOIN company_table c ON e.company_id = c.company_id
    LEFT JOIN customer_table cust ON e.customer_id = cust.customer_id
    LEFT JOIN material_table m ON e.material_id = m.material_id
    ${whereClause}
    ORDER BY ${sort_by} ${sort_order}
    LIMIT ? OFFSET ?
  `;

  const dataQueryParams = [...queryParamsArray, parseInt(limit), parseInt(offset)];

  console.log('Export Data Query:', dataQuery);
  console.log('Export Data Params:', dataQueryParams);

  const [dataRows] = await pool.execute(dataQuery, dataQueryParams);
  return dataRows;
};

const getData = async (req, res) => {
  console.log("Received parameters:", req.query);
  console.log("Recive: ",req.body);
  
  
  const {
    company_id,
    page = 1,
    limit = 10,
    search = "",
    start_date,
    end_date,
    box_no,
    sort_by = "e.created_date",
    sort_order = "DESC"
  } = req.query;

  if (!company_id) {
    return res.status(400).json({
      error: "company_id is required"
    });
  }

  try {
    const offset = (page - 1) * limit;

    let whereConditions = ["e.salable = 1", "c.company_id = ?"];
    let queryParams = [company_id];

    if (search) {
      whereConditions.push(`
        (c.company_name LIKE ? OR 
         cust.customer_name LIKE ? OR 
         cust.customer_city LIKE ? OR 
         m.material LIKE ? OR 
         m.description LIKE ? OR 
         m.batch_no LIKE ? OR
         e.box_no LIKE ?)
      `);
      const searchTerm = `%${search}%`;
      queryParams.push(
        searchTerm, searchTerm, searchTerm, 
        searchTerm, searchTerm, searchTerm, searchTerm
      );
    }

    if (start_date) {
      whereConditions.push("e.created_date >= ?");
      queryParams.push(start_date);
    }

    if (end_date) {
      whereConditions.push("e.created_date <= ?");
      queryParams.push(end_date);
    }

    if (box_no) {
      whereConditions.push("e.box_no = ?");
      queryParams.push(box_no);
    }

    const whereClause = whereConditions.length > 0 
      ? `WHERE ${whereConditions.join(" AND ")}` 
      : "";

    const dataQuery = `
      SELECT
        e.created_date,
        c.company_name,
        cust.customer_name,
        cust.customer_city,
        m.material,
        m.description,
        m.batch_no,
        m.expiry_date,
        e.qty,
        e.free_qty,
        e.condition_type,
        e.box_no
      FROM ebs_table e
      LEFT JOIN company_table c ON e.company_id = c.company_id
      LEFT JOIN customer_table cust ON e.customer_id = cust.customer_id
      LEFT JOIN material_table m ON e.material_id = m.material_id
      ${whereClause}
      ORDER BY ${sort_by} ${sort_order}
      LIMIT ? OFFSET ?
    `;

    const countQuery = `
      SELECT COUNT(*) as total
      FROM ebs_table e
      LEFT JOIN company_table c ON e.company_id = c.company_id
      LEFT JOIN customer_table cust ON e.customer_id = cust.customer_id
      LEFT JOIN material_table m ON e.material_id = m.material_id
      ${whereClause}
    `;

    const dataQueryParams = [...queryParams, parseInt(limit), parseInt(offset)];
    const countQueryParams = [...queryParams];

    console.log('Data Query:', dataQuery);
    console.log('Data Params:', dataQueryParams);
    console.log('Count Query:', countQuery);
    console.log('Count Params:', countQueryParams);

    const [dataRows] = await pool.execute(dataQuery, dataQueryParams);
    const [countRows] = await pool.execute(countQuery, countQueryParams);

    const total = countRows[0].total;
    const totalPages = Math.ceil(total / limit);

    return res.json({
      success: true,
      data: dataRows,
      pagination: {
        current_page: parseInt(page),
        total_pages: totalPages,
        total_records: total,
        has_prev: page > 1,
        has_next: page < totalPages,
        limit: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('Database Error Details:', error);
    return res.status(500).json({
      success: false,
      error: `Database error: ${error.message}`
    });
  }
};

const exportToExcel = async (req, res) => {
  try {
    const data = await fetchData({ ...req.query, limit: 10000 });
    
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Data');

    worksheet.columns = [
      { header: 'Created Date', key: 'created_date', width: 15 },
      { header: 'Company Name', key: 'company_name', width: 20 },
      { header: 'Customer Name', key: 'customer_name', width: 20 },
      { header: 'Customer City', key: 'customer_city', width: 15 },
      { header: 'Material', key: 'material', width: 20 },
      { header: 'Description', key: 'description', width: 25 },
      { header: 'Batch No', key: 'batch_no', width: 15 },
      { header: 'Expiry Date', key: 'expiry_date', width: 15 },
      { header: 'Qty', key: 'qty', width: 10 },
      { header: 'Free Qty', key: 'free_qty', width: 10 },
      { header: 'Condition Type', key: 'condition_type', width: 15 },
      { header: 'Box No', key: 'box_no', width: 15 }
    ];

    worksheet.addRows(data);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=export-${Date.now()}.xlsx`);

    await workbook.xlsx.write(res);
    res.end();

  } catch (error) {
    console.error('Export Error:', error);
    return res.status(500).json({
      success: false,
      error: `Export failed: ${error.message}`
    });
  }
};

const exportToPDF = async (req, res) => {
  try {
    const { company_id, box_no } = req.query;

    if (!company_id || !box_no) {
      return res.status(400).json({
        success: false,
        error: "company_id and box_no are required"
      });
    }

    // Fetch data with returns table join
    const query = `
      SELECT
        e.created_date,
        c.company_name,
        cust.customer_name,
        cust.customer_city,
        m.material,
        m.description,
        m.batch_no,
        m.expiry_date,
        e.qty,
        e.free_qty,
        e.condition_type,
        e.box_no,
        r.control_no,
        r.courier_no,
        r.register_no,
        r.no_of_boxes,
        r.claim_no,
        r.claim_date,
        r.register_date,
        r.created_date AS goods_recv_date,
        r.lr_date,
        r.booking_date
      FROM ebs_table e
      LEFT JOIN company_table c ON e.company_id = c.company_id
      LEFT JOIN customer_table cust ON e.customer_id = cust.customer_id
      LEFT JOIN material_table m ON e.material_id = m.material_id
      LEFT JOIN returns_table r ON e.box_no = r.box_no
      WHERE e.salable = 1 AND e.company_id = ? AND e.box_no = ?
      ORDER BY e.created_date DESC
    `;

    const [dataRows] = await pool.execute(query, [company_id, box_no]);
console.log("PDF: ",dataRows)
    if (!dataRows || dataRows.length === 0) {
      return res.status(404).json({
        success: false,
        error: "No data found for the specified company and box number"
      });
    }

    const firstRow = dataRows[0];
    
    // You might want to fetch the actual company address from company_table
    // For now, using the static address as in your example
    const companyAddress = "Rathna Logistics Park, Plot no 5, Subramania Siva Salai, CMDA Industrial Estate, Maraimalai Nagar, Chengelpet - 603209.";

    // Format dates to DD-MM-YYYY
    const formatDate = (dateString) => {
      if (!dateString) return '';
      try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return dateString; // Return original if invalid date
        
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        return `${day}-${month}-${year}`;
      } catch (error) {
        return dateString; // Return original if parsing fails
      }
    };

    // Map condition types to text
    const getConditionText = (conditionType) => {
      const conditionMap = {
        1: '01 Expiry',
        2: '02 Breakage',
        3: '03 Spoiled',
        4: '04 Salable',
        5: '05 Short expiry',
        6: '06 Long expiry'
        // Add more mappings as needed
      };
      return conditionMap[conditionType] || `Condition ${conditionType}`;
    };

    // Build the structured response
    const responseData = {
      company: {
        name: firstRow.company_name || '',
        address: companyAddress
      },
      controlInfo: {
        controlNo: firstRow.control_no || '',
        lrNo: firstRow.lr_date || 'LOCAL',
        registerNo: firstRow.register_no || '',
        goodsReceiveDate: formatDate(firstRow.goods_recv_date),
        boxNumber: firstRow.box_no || '',
        noOfBox: firstRow.no_of_boxes ? firstRow.no_of_boxes.toString().padStart(2, '0') : '01',
        regDate: formatDate(firstRow.register_date),
        partyRefNumber: firstRow.claim_no || '',
        partyDate: formatDate(firstRow.claim_date)
      },
      customer: {
        name: firstRow.customer_name || '',
        city: firstRow.customer_city || ''
      },
      items: dataRows.map((row, index) => ({
        id: index + 1,
        materialDescription: row.description || '',
        material: row.material || '',
        batch: row.batch_no || '',
        expiry: formatDate(row.expiry_date),
        quantity: parseInt(row.qty) || 0,
        freeQuantity: parseInt(row.free_qty) || 0,
        condition: getConditionText(row.condition_type)
      }))
    };

    return res.json({
      success: true,
      data: responseData
    });

  } catch (error) {
    console.error('Structured Data Error:', error);
    return res.status(500).json({
      success: false,
      error: `Data fetch failed: ${error.message}`
    });
  }
};


module.exports = {
  getData,
  exportToExcel,
  exportToPDF
};