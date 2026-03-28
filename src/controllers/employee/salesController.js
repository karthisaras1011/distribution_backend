const pool = require("../../config/db");

const AddSales = async (req, res) => {
  try {
    const { salesData, user } = req.body.data; // expecting array of objects
    console.log(salesData, user.userName, 'jk', req.body);

    if (!Array.isArray(salesData) || salesData.length === 0) {
      return res.status(400).json({ success: false, message: "No sales data provided" });
    }


    const queryStr = `
      INSERT INTO lrupdate_table
        (company_id, customer_id, invoice_no, invoice_date, invoice_value, created_employee)
      SELECT d.company_id, d.customer_id, ?, ?, ?, ?
      FROM data d
      WHERE d.unique_id = ? AND d.company_id = ?
        AND NOT EXISTS (
            SELECT 1
            FROM lrupdate_table l
            WHERE l.customer_id   = d.customer_id
              AND l.company_id    = d.company_id
              AND l.invoice_no    = ?
              AND l.invoice_date  = ?
        );
    `;

    let totalInserted = 0;
    const NotInsertedData = []
    const insertedData = []
    for (const sale of salesData) {
      const formattedDate = sale.invoice_date.split("/").reverse().join("-"); // convert DD/MM/YYYY → YYYY-MM-DD
      const values = [
        sale.invoice_no,
        formattedDate,
        sale.invoice_value,
        user.userName,                   
        sale.customer_code,              
        user.company.id,                 
        sale.invoice_no,
        formattedDate,
        // sale.invoice_value,
      ];
      console.log(values,'value');
      
      const [result] = await pool.query(queryStr, values);

      console.log(result,'resu;lt');
      
      totalInserted += result.affectedRows;
      if (!result.affectedRows) {
        NotInsertedData.push(sale.invoice_no)
      }
      if (result.affectedRows) {
        insertedData.push(sale.invoice_no)
      }
    }
    res.json({
      success: true,
      message: `${totalInserted} sales inserted successfully`,
      count: totalInserted,
      NotInsertedData: NotInsertedData,
      insertedData: insertedData
    });
  } catch (error) {
    console.error("Error inserting sales:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// (Login) Get all companies (simplified) for Login
const getAllCompanies = async (req, res) => {

  try {
    const queryStr = `
      SELECT 
        company_name
      FROM company_table
      WHERE delete_status = 0
      ORDER BY company_name;
    `;

    // Use pool.query() instead of just pool()
    const [company] = await pool.query(queryStr);
    res.json({
      success: true,
      company: company
    });

  } catch (error) {
    console.error('Error fetching companies:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get Invoice Data for Invoice table
// controllers/employee/salesController.js
const getInvoiceData = async (req, res) => {
  console.log("pag: ", req.query);

  try {
    const { companyId, page = 1, limit = 200, startDate, endDate, search } = req.query;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        message: "Company ID is required"
      });
    }

    // Verify company exists
    const companyQuery = 'SELECT company_name FROM company_table WHERE company_id = ?';
    const [companyResult] = await pool.query(companyQuery, [companyId]);

    if (companyResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Company not found"
      });
    }

    const companyName = companyResult[0].company_name;

    // Pagination offset
    const offset = (page - 1) * limit;

    // Base WHERE conditions
    let whereConditions = [
      'c.customer_status = 1',
      'c.delete_status = 0',
      'l.company_id = ?'
    ];
    let queryParams = [companyId];

    // Date range filters (optional)
    if (startDate) {
      whereConditions.push('l.invoice_date >= ?');
      queryParams.push(startDate);
    }
    if (endDate) {
      whereConditions.push('l.invoice_date <= ?');
      queryParams.push(endDate);
    }

    // Search filter
    if (search && search.trim() !== '') {
      const searchTerm = `%${search.trim()}%`;
      whereConditions.push(`
        (c.customer_name LIKE ? 
        OR c.customer_id LIKE ? 
        OR l.invoice_no LIKE ? 
        OR l.lr_no LIKE ?)`
      );
      queryParams.push(searchTerm, searchTerm, searchTerm, searchTerm);
    }

    const whereClause = `WHERE ${whereConditions.join(' AND ')}`;

    // --- Count Query ---
    const countQuery = `
      SELECT COUNT(*) AS total
      FROM lrupdate_table l
      JOIN customer_table c ON l.customer_id = c.customer_id
      ${whereClause}
    `;
    const [countResult] = await pool.query(countQuery, queryParams);
    const totalRecords = countResult[0].total;
    const totalPages = Math.ceil(totalRecords / limit);

    // --- Main Data Query ---
    const dataQuery = `
      SELECT 
        c.customer_id,
        c.customer_name,
        c.customer_city,
        l.company_id,
        comp.company_name,
        l.invoice_no,
        l.invoice_date,
        l.invoice_value,
        l.lr_no,
        l.lr_date,
        l.created_employee,
        l.sales_id
      FROM lrupdate_table l
      JOIN customer_table c ON l.customer_id = c.customer_id
      JOIN company_table comp ON l.company_id = comp.company_id
      ${whereClause}
      ORDER BY STR_TO_DATE(l.invoice_date, '%Y-%m-%d') DESC, l.invoice_no DESC
      LIMIT ? OFFSET ?
    `;
    const [dataResult] = await pool.query(dataQuery, [...queryParams, parseInt(limit), parseInt(offset)]);

    res.json({
      success: true,
      data: dataResult,
      currentPage: parseInt(page),
      totalPages,
      totalRecords,
      limit: parseInt(limit),
      company: { id: companyId, name: companyName }
    });

  } catch (error) {
    console.error('Error fetching invoice data:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};


// Delete invoice from both tables
const deleteInvoice = async (req, res) => {
  try {
    const { company_id } = req.body;
    const sales_id =company_id;

    console.log("Deleting invoice with sales_id:", req.body);

    if (!sales_id) {
      return res.status(400).json({
        success: false,
        message: "sales_id is required"
      });
    }

    // Delete from lrupdate_table using sales_id
    const deleteLrUpdateQuery = `
      DELETE FROM lrupdate_table 
      WHERE sales_id = ?`;
    
    const result = await pool.query(deleteLrUpdateQuery, [sales_id]);

    // Check if any rows were affected
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found with the provided sales_id"
      });
    }

    res.json({
      success: true,
      message: "Invoice deleted successfully",
      affectedRows: result.affectedRows
    });

  } catch (error) {
    console.error("Error deleting invoice:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

module.exports = {
  getAllCompanies,
  getInvoiceData,
  deleteInvoice,
  AddSales
};



