
const pool = require("../../config/db");
const { validationResult } = require('express-validator');
const XLSX = require('xlsx');

// Get next customer ID
const getNextCustomerId = async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT customer_id FROM customer_table ORDER BY customer_id DESC LIMIT 1"
    );

    let nextCustomerId = 'RAT000001'; // Default starting ID

    if (rows.length > 0 && rows[0].customer_id) {
      const lastId = rows[0].customer_id;
      if (lastId.startsWith('RAT')) {
        const numPart = lastId.replace('RAT', '');
        const nextNum = parseInt(numPart) + 1;
        nextCustomerId = `RAT${String(nextNum).padStart(6, '0')}`;
      }
    }

    res.json({ success: true, nextCustomerId });
  } catch (error) {
    console.error('Error generating next customer ID:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate customer ID',
      error: error.message
    });
  }
};

// Get customer's companies
const getCustomerCompanies = async (req, res) => {
  try {
    const { customerId } = req.params;
    
    const [companies] = await pool.query(
      `SELECT d.unique_id, ct.company_name 
       FROM data d 
       JOIN company_table ct ON d.company_id = ct.company_id 
       WHERE d.customer_id = ? AND d.delete_status = 0`,
      [customerId]
    );

    console.log("getCompanies: ", companies);

    res.json({
      success: true,
      companies
    });
  } catch (error) {
    console.error('Error fetching customer companies:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch customer companies',
      error: error.message
    });
  }
};

// Search companies by name
const searchCompaniesByName = async (req, res) => {
  try {
    const { name } = req.query;

    if (!name || name.length < 2) {
      return res.json({
        success: true,
        companies: []
      });
    }

    const [companies] = await pool.query(
      `SELECT company_id, company_name 
       FROM company_table 
       WHERE company_name LIKE ? 
       AND delete_status = 0 AND company_status = 1
       ORDER BY company_name
       LIMIT 10`,
      [`%${name}%`]
    );

    res.json({
      success: true,
      companies
    });
  } catch (error) {
    console.error('Error searching companies:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search companies',
      error: error.message
    });
  }
};

// Check if unique ID exists
const checkUniqueIdExists = async (req, res) => {
  console.log("hi Id: ", req.query);
  
  try {
    const { uniqueId, company_name } = req.query;

    if (!uniqueId || !company_name) {
      return res.status(400).json({
        success: false,
        message: "Unique ID and company are required"
      });
    }

    // First get the company_id from company_table
    const [company] = await pool.query(
      "SELECT company_id FROM company_table WHERE company_name = ? AND delete_status = 0 LIMIT 1",
      [company_name]
    );

    if (company.length === 0) {
      return res.json({
        success: true,
        exists: false
      });
    }

    const companyId = company[0].company_id;

    // Check if unique ID exists in data table for this company
    const [existing] = await pool.query(
      "SELECT 1 FROM data WHERE company_id = ? AND unique_id = ? AND delete_status = 0 LIMIT 1",
      [companyId, uniqueId]
    );

    res.json({
      success: true,
      exists: existing.length > 0
    });
  } catch (error) {
    console.error('Error checking unique ID:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to check unique ID',
      error: error.message
    });
  }
};

// Add company to customer
const addCustomerCompany = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors.array()
    });
  }

  try {
    const { customerId } = req.params;
    const { company_name, unique_id } = req.body;

    // First get the company_id from company_table
    const [company] = await pool.query(
      "SELECT company_id FROM company_table WHERE company_name = ? AND delete_status = 0 LIMIT 1",
      [company_name]
    );

    if (company.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Company not found"
      });
    }

    const companyId = company[0].company_id;

    // Check if unique ID already exists for the same company
    const [existingUnique] = await pool.query(
      "SELECT 1 FROM data WHERE company_id = ? AND unique_id = ? AND delete_status = 0 LIMIT 1",
      [companyId, unique_id]
    );

    if (existingUnique.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Unique ID already exists for this company"
      });
    }

    // Check if same customer + company already exists
    const [existingCompany] = await pool.query(
      "SELECT 1 FROM data WHERE customer_id = ? AND company_id = ? AND delete_status = 0 LIMIT 1",
      [customerId, companyId]
    );

    if (existingCompany.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Customer already linked with this company"
      });
    }
    // Check if same customer + company + Unique already exists again add delete status change to 0
    const [existingCustomerCompanyUnique] = await pool.query(
      "SELECT 1 FROM data WHERE customer_id = ? AND company_id = ? AND unique_id = ? AND delete_status = 1 LIMIT 1",
      [customerId, companyId, unique_id]
    );

    if (existingCustomerCompanyUnique.length > 0) {
      await pool.query(
    "UPDATE data SET delete_status = 0 WHERE customer_id = ? AND company_id = ? AND unique_id = ?",
    [customerId, companyId, unique_id]
  );
      return res.json({
        success: true,
        message: "Company added successfully"
      });
    }

    // Add to data table with correct company_id reference
    await pool.query(
      "INSERT INTO data (customer_id, company_id, unique_id, delete_status) VALUES (?, ?, ?, 0)",
      [customerId, companyId, unique_id]
    );

    res.json({
      success: true,
      message: "Company added successfully"
    });

  } catch (error) {
    console.error('Error adding company:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add company',
      error: error.message
    });
  }
};

// Remove company from customer
const removeCustomerCompany = async (req, res) => {
  console.log("Delete: ",req.params);
  
  try {
    const { customerId, uniqueId } = req.params;

    // First check if the record exists
    const [existing] = await pool.query(
      "SELECT * FROM data WHERE customer_id = ? AND unique_id = ? AND delete_status = 0",
      [customerId, uniqueId]
    );
console.log(existing,customerId, uniqueId);

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Company not found for this customer or already deleted"
      });
    }

    // Perform soft delete by updating delete_status to 1
    const [result] = await pool.query(
      "UPDATE data SET delete_status = 1 WHERE customer_id = ? AND unique_id = ?",
      [customerId, uniqueId]
    );

    res.json({
      success: true,
      message: "Company marked as removed successfully",
      data: {
        customer_id: customerId,
        unique_id: uniqueId,
        delete_status: 1
      }
    });

  } catch (error) {
    console.error('Error removing company:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to remove company',
      error: error.message,
      sqlError: error.sqlMessage
    });
  }
};

// Check duplicate customer name
const checkDuplicateCustomerName = async (req, res) => {
  try {
    const { name, customerId } = req.query;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Customer name is required"
      });
    }

    let query = "SELECT customer_id FROM customer_table WHERE customer_name = ? AND delete_status = 0";
    const params = [name];

    if (customerId) {
      query += " AND customer_id != ?";
      params.push(customerId);
    }

    const [existing] = await pool.query(query, params);

    res.json({
      success: true,
      isDuplicate: existing.length > 0,
      message: existing.length > 0
        ? "Customer name already exists"
        : "Name is available"
    });

  } catch (error) {
    console.error('Error checking duplicate name:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to check customer name',
      error: error.message
    });
  }
};

const createCustomer = async (req, res) => {
  console.log("Burger: ", req.body);

  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    console.log("Errors: ", errors);
    
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map(err => ({
        field: err.param,
        message: err.msg
      }))
    });
  }

  try {
    const { customer_id, route_id, ...customerData } = req.body;

    // Handle empty address lines
    const addressLine2 = customerData.address_line2 || '';
    const addressLine3 = customerData.address_line3 || '';
    
    // Handle optional GSTIN (can be null/empty)
    const gstinValue = customerData.GSTIN || customerData.gstin || null;
    
    // Handle product type (with default)
    const productType = customerData.purchase_product_type || 
                       customerData.customer_type || 
                       'PHARMA';

    // Insert new customer with all required fields
    const [result] = await pool.query(
      `INSERT INTO customer_table (
        customer_id, customer_name, customer_email, customer_mobile,
        address_line1, address_line2, address_line3,
        customer_city, customer_pincode, GSTIN, purchase_product_type,
        customer_status, delivery_app_status, data_active, delete_status, customer_pass, routing_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 1, 0, ?, ?)`,
      [
        customer_id,
        customerData.customer_name,
        customerData.customer_email,
        customerData.customer_mobile,
        customerData.address_line1,
        addressLine2,
        addressLine3,
        customerData.customer_city,
        customerData.customer_pincode,
        gstinValue, // Can be null
        productType,
        customerData.password || 'defaultPassword',
        route_id
      ]
    );

    res.status(201).json({
      success: true,
      message: "Customer created successfully",
      customerId: customer_id
    });

  } catch (error) {
    console.error('Error creating customer:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create customer',
      error: error.message,
      details: {
        sqlState: error.sqlState,
        sqlMessage: error.sqlMessage,
        sql: error.sql
      }
    });
  }
};

const getCustomers = async (req, res) => {
  try {
    // Validate and parse pagination parameters
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const pageSize = Math.min(1000, Math.max(1, parseInt(req.query.pageSize) || 50));
    const offset = (page - 1) * pageSize;

    // Extract query parameters
    const {
      sortBy = 'customer_id',
      sortOrder = 'ASC',
      search = '',
      status = '',
      productType = ''
    } = req.query;

    // Base query - Only fetch records where delete_status = 0
    let query = ` SELECT c.*, r.route_name FROM customer_table AS c LEFT JOIN  routing_table AS r 
      ON 
        c.routing_id = r.routing_id
      WHERE 
        c.delete_status = 0`;

    const params = [];
    const whereClauses = [];

    // Search filter
    if (search) {
      whereClauses.push(`(
        customer_id LIKE ? OR 
        customer_name LIKE ? OR 
        customer_email LIKE ? OR 
        customer_mobile LIKE ? OR
        customer_city LIKE ?
      )`);
      const searchTerm = `%${search}%`;
      params.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
    }

    // Status filter
    if (status !== '') {
      whereClauses.push('customer_status = ?');
      params.push(status === 'active' ? 1 : 0);
    }

    // Product type filter
    if (productType) {
      whereClauses.push('purchase_product_type = ?');
      params.push(productType);
    }

    // Add additional WHERE clauses if any exist
    if (whereClauses.length > 0) {
      query += ` AND ${whereClauses.join(' AND ')}`;
    }

    // Validate and sanitize sort parameters
    const validSortColumns = [
      'customer_id', 'customer_name', 'customer_email',
      'customer_city', 'purchase_product_type','no_of_data'
    ];
    const safeSortBy = validSortColumns.includes(sortBy) ? sortBy : 'customer_id';
    const safeOrder = sortOrder.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    query += ` ORDER BY ${safeSortBy} ${safeOrder}`;

    // Add pagination
    query += ` LIMIT ? OFFSET ?`;
    params.push(pageSize, offset);

    // Execute query
    const [customers] = await pool.query(query, params);

    // Get total count for pagination (also filtered by delete_status = 0)
    let countQuery = `SELECT COUNT(*) AS total FROM customer_table WHERE delete_status = 0`;
    if (whereClauses.length > 0) {
      countQuery += ` AND ${whereClauses.join(' AND ')}`;
    }
    const [[{ total }]] = await pool.query(countQuery, params.slice(0, -2));

    // Send response
    res.json({
      success: true,
      data: customers,
      pagination: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize)
      }
    });

  } catch (error) {
    console.error('Error fetching customers:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch customers',
      error: error.message
    });
  }
};

const updateCustomer = async (req, res) => {
  console.log("na varen",req);
  
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors.array()
    });
  }

  try {
    const { customerId } = req.params;
    const customerData = req.body;
    console.log("Custom Update: ", customerData);

    // Check if customer exists
    const [existing] = await pool.query(
      "SELECT 1 FROM customer_table WHERE customer_id = ?",
      [customerId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found"
      });
    }

    // Handle optional GSTIN (can be null/empty)
    const gstinValue = customerData.GSTIN || null;

    // Update customer
    await pool.query(
      `UPDATE customer_table SET 
        customer_name = ?,
        customer_email = ?,
        customer_mobile = ?,
        address_line1 = ?,
        address_line2 = ?,
        address_line3 = ?,
        customer_city = ?,
        customer_pincode = ?,
        GSTIN = ?,
        purchase_product_type = ?,
        routing_id = ?
       WHERE customer_id = ?`,
      [
        customerData.customer_name,
        customerData.customer_email,
        customerData.customer_mobile,
        customerData.address_line1,
        customerData.address_line2 || '',
        customerData.address_line3 || '',
        customerData.customer_city,
        customerData.customer_pincode,
        gstinValue, // Can be null
        customerData.purchase_product_type,
        customerData.route_id,
        customerId
      ]
    );

    res.json({
      success: true,
      message: "Customer updated successfully"
    });

  } catch (error) {
    console.error('Error updating customer:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update customer',
      error: error.message
    });
  }
};
// Update customer status
const updateCustomerStatus = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { status } = req.body;

    if (!customerId || status === undefined) {
      return res.status(400).json({
        success: false,
        message: "Customer ID and status are required"
      });
    }

    const numericStatus = status ? 1 : 0;

    const [result] = await pool.query(
      "UPDATE customer_table SET customer_status = ? WHERE customer_id = ?",
      [numericStatus, customerId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found"
      });
    }

    res.json({
      success: true,
      message: "Customer status updated successfully"
    });

  } catch (error) {
    console.error('Error updating customer status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update status',
      error: error.message
    });
  }
};

// Update app delivery status
const updateAppDeliveryStatus = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { status } = req.body;

    if (!customerId || status === undefined) {
      return res.status(400).json({
        success: false,
        message: "Customer ID and status are required"
      });
    }

    const numericStatus = status ? 1 : 0;

    const [result] = await pool.query(
      "UPDATE customer_table SET delivery_app_status = ? WHERE customer_id = ?",
      [numericStatus, customerId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found"
      });
    }

    res.json({
      success: true,
      message: "App delivery status updated successfully"
    });

  } catch (error) {
    console.error('Error updating app status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update app status',
      error: error.message
    });
  }
};

// Soft delete customer by updating delete_status in customer_table only
const deleteCustomer = async (req, res) => {
  try {
    const { customerId } = req.params;

    // First check if customer exists in customer_table
    const [customer] = await pool.query(
      "SELECT customer_id FROM customer_table WHERE customer_id = ?",
      [customerId]
    );

    if (customer.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Customer not found in customer_table"
      });
    }

    // Check if customer exists in data table
    const [dataCustomer] = await pool.query(
      "SELECT customer_id FROM data WHERE customer_id = ?",
      [customerId]
    );

    if (dataCustomer.length > 0) {
      // Update delete_status to 1 (soft delete) in data table
      await pool.query(
        "UPDATE data SET delete_status = 1 WHERE customer_id = ?",
        [customerId]
      );
    }

    // Update delete_status to 1 in customer_table as well
    await pool.query(
      "UPDATE customer_table SET delete_status = 1 WHERE customer_id = ?",
      [customerId]
    );

    res.json({
      success: true,
      message: "Customer marked as deleted successfully in all tables"
    });

  } catch (error) {
    console.error('Error soft deleting customer:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to mark customer as deleted',
      error: error.message,
      sqlError: error.sqlMessage
    });
  }
};

// Export customers
const exportCustomers = async (req, res) => {
  try {
    const { company } = req.query;

    if (!company) {
      return res.status(400).json({
        success: false,
        message: "Company name is required"
      });
    }

    // Fetch only customers associated with the selected company
    const [companyCustomers] = await pool.query(`
      SELECT 
        c.customer_id AS "ID",
        c.customer_name AS "Name",
        c.customer_email AS "Email",
        c.customer_mobile AS "Phone",
        c.address_line1 AS "Address Line1",
        c.address_line2 AS "Address Line2",
        c.address_line3 AS "Address Line3",
        c.customer_city AS "City",
        c.customer_pincode AS "Pincode",
        c.GSTIN AS "GST IN",
        r.route_name AS "Route Name",
        ct.company_name AS "Company",
        d.unique_id AS "Unique ID",
        c.purchase_product_type AS "Type"
      FROM customer_table c
      JOIN data d ON c.customer_id = d.customer_id
      JOIN company_table ct ON d.company_id = ct.company_id
      LEFT JOIN routing_table r ON c.routing_id = r.routing_id
      WHERE ct.company_name = ? 
        AND d.delete_status = 0
      ORDER BY c.customer_name
    `, [company]);

    if (companyCustomers.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No customers found for the selected company"
      });
    }

    // Create Excel workbook
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(companyCustomers);
    XLSX.utils.book_append_sheet(workbook, worksheet, "Company Customers");

    // Generate buffer
    const buffer = XLSX.write(workbook, {
      bookType: 'xls',
      type: 'buffer'
    });

    // File name with current date
    const date = new Date();
    const formattedDate = `${date.getDate().toString().padStart(2, '0')}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getFullYear().toString().slice(-2)}`;

    // Send file as response
    res.setHeader('Content-Disposition', `attachment; filename=${company}_customers_${formattedDate}.xls`);
    res.setHeader('Content-Type', 'application/vnd.ms-excel');
    res.send(buffer);

  } catch (error) {
    console.error("Error exporting customers:", error);
    res.status(500).json({
      success: false,
      message: "Failed to export customers",
      error: error.message
    });
  }
};

const getCompaniesList = async (req, res) => {
  try {
    const [companies] = await pool.query(`
      SELECT DISTINCT company_name, company_id 
      FROM company_table 
      WHERE company_name IS NOT NULL 
      AND company_name != '' AND delete_status = 0
      ORDER BY company_name
    `);

    res.json({
      success: true,
      data: companies.map(c => c.company_name),
      company: companies
    });
  } catch (error) {
    console.error('Error fetching companies:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch companies',
      error: error.message
    });
  }
};

// Get active routes
const getRoutes = async (req, res) => {
  try {
    const [routes] = await pool.query(
      "SELECT routing_id, route_name FROM routing_table WHERE status = 1 ORDER BY route_name"
    );

    res.json({
      success: true,
      routes: routes
    });
  } catch (error) {
    console.error('Error fetching routes:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch routes',
      error: error.message
    });
  }
};

// Bulk insert/update customers - OPTIMIZED VERSION WITH DUPLICATE PREVENTION
const bulkInsertUpdateCustomers = async (req, res) => {
  // Set longer timeout for this specific request
  req.setTimeout(600000); // 10 minutes
  res.setTimeout(600000); // 10 minutes

  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "No file uploaded"
    });
  }

  try {
    const workbook = XLSX.read(req.file.buffer);
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(worksheet);

    if (!data || data.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Excel file contains no data"
      });
    }

    console.log(`Processing ${data.length} records...`);

    // Process data
    const result = await processBulkData(data);
    
    // Return final response
    res.json(result);
    
  } catch (error) {
    console.error('Bulk customer operation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process bulk customer operation',
      error: error.message
    });
  }
};

// Main processing function for bulk insert/update
const processBulkData = async (data) => {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();

    let insertedCustomers = 0;
    let updatedCustomers = 0;
    const errors = [];
    const batchSize = 500;
    const totalBatches = Math.ceil(data.length / batchSize);

    // Pre-cache data for better performance
    console.log("Pre-caching routes, existing customers, and customer names...");
    const [routes] = await connection.query(
      "SELECT routing_id, route_name FROM routing_table WHERE status = 1"
    );
    const routeMap = new Map(routes.map(r => [r.route_name, r.routing_id]));

    // Get all existing customer names for uniqueness check
    const [existingCustomers] = await connection.query(
      "SELECT customer_id, customer_name FROM customer_table WHERE delete_status = 0"
    );
    
    const existingCustomersMap = new Map();
    const existingCustomerNamesMap = new Map();
    
    existingCustomers.forEach(customer => {
      existingCustomersMap.set(customer.customer_id, true);
      existingCustomerNamesMap.set(customer.customer_name.toLowerCase(), customer.customer_id);
    });

    // Get the next available customer ID for new customers
    const [lastCustomer] = await connection.query(
      "SELECT customer_id FROM customer_table ORDER BY customer_id DESC LIMIT 1"
    );

    let nextCustomerNum = 1;
    if (lastCustomer.length > 0 && lastCustomer[0].customer_id) {
      const lastId = lastCustomer[0].customer_id;
      if (lastId.startsWith('RAT')) {
        const numPart = lastId.replace('RAT', '');
        nextCustomerNum = parseInt(numPart) + 1;
      }
    }

    console.log(`Starting processing of ${data.length} records in ${totalBatches} batches...`);

    // Process data in sequential batches to handle name uniqueness properly
    for (let batchIndex = 0; batchIndex < totalBatches; batchIndex++) {
      const start = batchIndex * batchSize;
      const end = Math.min(start + batchSize, data.length);
      const batch = data.slice(start, end);

      const batchResult = await processInsertUpdateBatch(
        connection, 
        batch, 
        start, 
        routeMap, 
        existingCustomersMap,
        existingCustomerNamesMap,
        nextCustomerNum
      );

      insertedCustomers += batchResult.insertedCustomers;
      updatedCustomers += batchResult.updatedCustomers;
      errors.push(...batchResult.errors);
      nextCustomerNum = batchResult.nextCustomerNum;
      
      // Update customer names map with newly inserted customers from this batch
      batchResult.newCustomerNames?.forEach(([name, id]) => {
        existingCustomerNamesMap.set(name.toLowerCase(), id);
      });
    }

    // Final commit
    await connection.commit();
    connection.release();

    const totalErrors = errors.length;
    const successfulRecords = insertedCustomers + updatedCustomers;

    console.log(`Processing completed:`, {
      totalRecords: data.length,
      insertedCustomers,
      updatedCustomers,
      errors: totalErrors,
      successfulRecords
    });

    // Prepare final response
    const response = {
      success: totalErrors === 0,
      message: totalErrors === 0 
        ? "Bulk customer operation completed successfully" 
        : `Bulk customer operation completed - ${successfulRecords} records processed successfully, ${totalErrors} records had errors`,
      stats: {
        totalRecords: data.length,
        insertedCustomers,
        updatedCustomers,
        errorCount: totalErrors,
        successfulRecords,
        successRate: ((successfulRecords) / data.length * 100).toFixed(2) + '%'
      },
      restrictions: {
        maxFileSize: "10MB",
        supportedFormats: ["XLSX", "XLS"],
        maxRecords: 10000,
        requiredFields: {
          insert: ["Name", "Email", "Phone", "Address Line1", "City", "Pincode", "GST IN", "Type"],
          update: ["ID", "Name"],
          both: ["Name"]
        },
        optionalFields: ["ID", "Address Line2", "Address Line3", "Route Name"],
        validationRules: {
          gstin: "22AAAAA0000A1Z5 format",
          phone: "10 digits",
          pincode: "6 digits",
          email: "valid email format",
          customerId: "Auto-generated RAT000001 format if not provided",
          customerName: "Must be unique across all customers"
        },
        operations: {
          insert: "Creates new customer with auto-generated ID if not provided",
          update: "Updates existing customer based on ID",
          autoDetect: "Automatically detects insert/update based on ID existence"
        }
      },
      errors: totalErrors > 0 ? errors : []
    };

    // Add error summary for better analysis
    if (totalErrors > 0) {
      response.errorSummary = {
        totalRowsWithErrors: totalErrors,
        totalValidationErrors: errors.reduce((sum, err) => sum + err.errors.length, 0),
        commonErrors: getEnhancedCommonErrors(errors),
        operationBreakdown: getOperationBreakdown(errors)
      };
    }

    return response;

  } catch (error) {
    await connection.rollback();
    connection.release();
    
    console.error(`Processing failed:`, error);
    
    return {
      success: false,
      message: 'Bulk customer operation failed',
      error: error.message,
      stats: {
        totalRecords: data.length,
        insertedCustomers: 0,
        updatedCustomers: 0,
        errorCount: 0,
        successfulRecords: 0
      },
      restrictions: {
        maxFileSize: "10MB",
        supportedFormats: ["XLSX", "XLS"],
        maxRecords: 10000
      },
      errors: []
    };
  }
};

// Process batch of records for insert/update
const processInsertUpdateBatch = async (connection, batch, startIndex, routeMap, existingCustomersMap, existingCustomerNamesMap, startCustomerNum) => {
  const batchErrors = [];
  let batchInsertedCustomers = 0;
  let batchUpdatedCustomers = 0;
  let currentCustomerNum = startCustomerNum;
  const newCustomerNames = [];

  // Process rows sequentially within the batch to handle name uniqueness
  for (let index = 0; index < batch.length; index++) {
    const row = batch[index];
    const rowNumber = startIndex + index + 2;
    
    try {
      const result = await processSingleInsertUpdateRow(
        connection, 
        row, 
        rowNumber, 
        routeMap, 
        existingCustomersMap,
        existingCustomerNamesMap,
        currentCustomerNum
      );
      
      if (result.success) {
        // ⚠️ ONLY update customer number if the row was actually inserted
        if (result.operation === 'INSERT' && result.inserted && result.shouldIncrementCustomerNum !== false) {
          currentCustomerNum++;
          // Track new customer names for the batch
          if (row.Name) {
            newCustomerNames.push([row.Name.toString().trim().toLowerCase(), result.customerId]);
            // Immediately update the map for subsequent rows in this batch
            existingCustomerNamesMap.set(row.Name.toString().trim().toLowerCase(), result.customerId);
          }
        }
        
        // Count successful operations
        if (result.inserted) batchInsertedCustomers++;
        if (result.updated) batchUpdatedCustomers++;
      } else {
        // Record errors for failed rows
        batchErrors.push({
          row: rowNumber,
          customerId: row.ID || 'N/A',
          customerName: row.Name || 'N/A',
          operation: result.operation,
          errors: result.errors
        });
        
        // ⚠️ CRITICAL FIX: Only increment customer number for INSERT operations
        // that failed for reasons OTHER than duplicate name
        if (result.operation === 'INSERT' && 
            result.shouldIncrementCustomerNum !== false &&
            !result.errors.some(err => err.includes('already exists'))) {
          currentCustomerNum++;
        }
      }
    } catch (error) {
      batchErrors.push({
        row: rowNumber,
        customerId: row.ID || 'N/A',
        customerName: row.Name || 'N/A',
        operation: 'UNKNOWN',
        errors: [`Processing error: ${error.message}`]
      });
    }
  }

  return {
    errors: batchErrors,
    insertedCustomers: batchInsertedCustomers,
    updatedCustomers: batchUpdatedCustomers,
    nextCustomerNum: currentCustomerNum,
    newCustomerNames
  };
};

// Process single row for insert/update WITH CUSTOMER NAME UNIQUENESS CHECK
const processSingleInsertUpdateRow = async (connection, row, rowNumber, routeMap, existingCustomersMap, existingCustomerNamesMap, nextCustomerNum) => {
  let customerId = row.ID;
  const rowErrors = [];
  let operation = 'UNKNOWN';
  let inserted = false;
  let updated = false;

  try {
    // Determine operation type
    let isUpdate = false;
    if (customerId && existingCustomersMap.has(customerId)) {
      isUpdate = true;
      operation = 'UPDATE';
    } else {
      operation = 'INSERT';
    }

    // Validate customer name existence
    if (!row.Name || row.Name.toString().trim() === '') {
      rowErrors.push("Customer name is required");
    } else {
      const customerName = row.Name.toString().trim();
      const customerNameLower = customerName.toLowerCase();
      
      if (isUpdate) {
        // For UPDATE: Check if the new name conflicts with other customers
        const existingCustomerIdWithSameName = existingCustomerNamesMap.get(customerNameLower);
        if (existingCustomerIdWithSameName && existingCustomerIdWithSameName !== customerId) {
          rowErrors.push(`Customer name '${customerName}' already exists with customer ID: ${existingCustomerIdWithSameName}`);
        }
      } else {
        // For INSERT: Check if name already exists in database OR in current processing
        if (existingCustomerNamesMap.has(customerNameLower)) {
          const existingCustomerId = existingCustomerNamesMap.get(customerNameLower);
          rowErrors.push(`Customer name '${customerName}' already exists with customer ID: ${existingCustomerId}`);
          
          // ⚠️ CRITICAL FIX: Don't proceed with insert if duplicate name found
          // Return immediately to prevent any database operations
          return {
            success: false,
            operation: 'INSERT',
            errors: rowErrors,
            inserted: false,
            updated: false,
            shouldIncrementCustomerNum: false // ⚠️ ADD THIS FLAG
          };
        }
      }
    }

    // Validate based on operation type
    if (isUpdate) {
      // UPDATE operation validation
      if (!customerId) {
        rowErrors.push("Customer ID is required for updating existing customer");
      }

      // Check if at least one field is provided for update
      const updateFields = ['Name', 'Email', 'Phone', 'Address Line1', 'City', 'Pincode', 'GST IN', 'Type', 'Route Name'];
      const hasUpdateFields = updateFields.some(field => row[field] && row[field].toString().trim() !== '');
      
      if (!hasUpdateFields) {
        rowErrors.push("At least one field (Name, Email, Phone, Address, City, Pincode, GST IN, Type, or Route Name) must be provided for update");
      }
    } else {
      // INSERT operation validation
      const requiredFields = ['Name', 'Email', 'Phone', 'Address Line1', 'City', 'Pincode', 'GST IN', 'Type'];
      const missingFields = requiredFields.filter(field => !row[field] || row[field].toString().trim() === '');

      if (missingFields.length > 0) {
        rowErrors.push(`Missing required fields for new customer: ${missingFields.join(', ')}`);
      }
    }

    // Common validations
    if (row['GST IN'] && row['GST IN'].toString().trim() !== '') {
      if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[0-9A-Z]{1}[Z]{1}[0-9A-Z]{1}$/.test(row['GST IN'].toString().trim())) {
        rowErrors.push("Invalid GSTIN format (expected: 22AAAAA0000A1Z5)");
      }
    }

    if (row.Email && row.Email.toString().trim() !== '') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(row.Email.toString().trim())) {
        rowErrors.push("Invalid email format");
      }
    }

    if (row.Phone && row.Phone.toString().trim() !== '') {
      const phone = row.Phone.toString().trim();
      if (!/^\d{10}$/.test(phone)) {
        rowErrors.push("Phone must be exactly 10 digits");
      }
    }

    if (row.Pincode && row.Pincode.toString().trim() !== '') {
      const pincode = row.Pincode.toString().trim();
      if (!/^\d{6}$/.test(pincode)) {
        rowErrors.push("Pincode must be exactly 6 digits");
      }
    }

    // Skip further processing if validation errors exist
    if (rowErrors.length > 0) {
      return {
        success: false,
        operation,
        errors: rowErrors,
        inserted: false,
        updated: false,
        shouldIncrementCustomerNum: false // ⚠️ ADD THIS FLAG
      };
    }

    // Process routing ID
    let routingId = null;
    if (row['Route Name'] && row['Route Name'].toString().trim() !== '') {
      if (routeMap.has(row['Route Name'])) {
        routingId = routeMap.get(row['Route Name']);
      } else {
        rowErrors.push(`Route not found: ${row['Route Name']}`);
      }
    }

    if (rowErrors.length > 0) {
      return {
        success: false,
        operation,
        errors: rowErrors,
        inserted: false,
        updated: false,
        shouldIncrementCustomerNum: false // ⚠️ ADD THIS FLAG
      };
    }

    if (isUpdate) {
      // UPDATE EXISTING CUSTOMER
      const updateFields = [];
      const updateValues = [];

      // Build dynamic UPDATE query
      if (row.Name) updateFields.push('customer_name = ?'), updateValues.push(row.Name.toString().trim());
      if (row.Email) updateFields.push('customer_email = ?'), updateValues.push(row.Email.toString().trim());
      if (row.Phone) updateFields.push('customer_mobile = ?'), updateValues.push(row.Phone.toString().trim());
      if (row['Address Line1']) updateFields.push('address_line1 = ?'), updateValues.push(row['Address Line1'].toString().trim());
      if (row['Address Line2']) updateFields.push('address_line2 = ?'), updateValues.push((row['Address Line2'] || '').toString().trim());
      if (row['Address Line3']) updateFields.push('address_line3 = ?'), updateValues.push((row['Address Line3'] || '').toString().trim());
      if (row.City) updateFields.push('customer_city = ?'), updateValues.push(row.City.toString().trim());
      if (row.Pincode) updateFields.push('customer_pincode = ?'), updateValues.push(row.Pincode.toString().trim());
      if (row['GST IN']) updateFields.push('GSTIN = ?'), updateValues.push(row['GST IN'].toString().trim());
      if (row.Type) updateFields.push('purchase_product_type = ?'), updateValues.push((row.Type || 'PHARMA').toString().trim());
      if (routingId !== null) updateFields.push('routing_id = ?'), updateValues.push(routingId);

      if (updateFields.length > 0) {
        updateValues.push(customerId);
        
        const [customerResult] = await connection.query(
          `UPDATE customer_table SET ${updateFields.join(', ')} WHERE customer_id = ? AND delete_status = 0`,
          updateValues
        );

        if (customerResult.affectedRows > 0) {
          updated = true;
          // Update the customer names map if name was changed
          if (row.Name) {
            const [oldCustomerData] = await connection.query(
              "SELECT customer_name FROM customer_table WHERE customer_id = ?",
              [customerId]
            );
            if (oldCustomerData.length > 0) {
              const oldName = oldCustomerData[0].customer_name.toLowerCase();
              existingCustomerNamesMap.delete(oldName);
            }
            existingCustomerNamesMap.set(row.Name.toString().trim().toLowerCase(), customerId);
          }
        } else {
          rowErrors.push("No changes made to customer record");
        }
      } else {
        rowErrors.push("No valid fields provided for update");
      }
    } else {
      // INSERT NEW CUSTOMER
      // Generate customer ID if not provided
      if (!customerId) {
        customerId = `RAT${String(nextCustomerNum).padStart(6, '0')}`;
      }

      // Check if customer ID already exists
      if (existingCustomersMap.has(customerId)) {
        rowErrors.push(`Customer ID ${customerId} already exists`);
      } else {
        // FINAL CHECK: Double-check customer name uniqueness right before insert
        const customerName = row.Name.toString().trim();
        const customerNameLower = customerName.toLowerCase();
        
        if (existingCustomerNamesMap.has(customerNameLower)) {
          const existingCustomerId = existingCustomerNamesMap.get(customerNameLower);
          rowErrors.push(`Customer name '${customerName}' already exists with customer ID: ${existingCustomerId}`);
        } else {
          // Perform the insert
          await connection.query(
            `INSERT INTO customer_table (
              customer_id, customer_name, customer_email, customer_mobile,
              address_line1, address_line2, address_line3,
              customer_city, customer_pincode, GSTIN, purchase_product_type,
              customer_status, delivery_app_status, data_active, delete_status, 
              customer_pass, routing_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 1, 0, ?, ?)`,
            [
              customerId,
              customerName,
              row.Email.toString().trim(),
              row.Phone.toString().trim(),
              row['Address Line1'].toString().trim(),
              (row['Address Line2'] || '').toString().trim(),
              (row['Address Line3'] || '').toString().trim(),
              row.City.toString().trim(),
              row.Pincode.toString().trim(),
              row['GST IN'].toString().trim(),
              (row.Type || 'PHARMA').toString().trim(),
              'defaultPassword',
              routingId
            ]
          );

          inserted = true;
          // Customer name will be added to the map in the batch processing function
        }
      }
    }

    return {
      success: rowErrors.length === 0,
      operation,
      errors: rowErrors,
      inserted,
      updated,
      customerId,
      shouldIncrementCustomerNum: inserted // ⚠️ ONLY increment if actually inserted
    };

  } catch (error) {
    console.error(`Database error processing row ${rowNumber}:`, error);
    
    // Handle duplicate customer name error from database
    if (error.code === 'ER_DUP_ENTRY') {
      if (error.message.includes('customer_name')) {
        return {
          success: false,
          operation: 'UNKNOWN',
          errors: [`Customer name '${row.Name}' already exists in the database`],
          inserted: false,
          updated: false,
          shouldIncrementCustomerNum: false // ⚠️ ADD THIS FLAG
        };
      } else if (error.message.includes('customer_id')) {
        return {
          success: false,
          operation: 'UNKNOWN',
          errors: [`Customer ID '${customerId}' already exists in the database`],
          inserted: false,
          updated: false,
          shouldIncrementCustomerNum: false // ⚠️ ADD THIS FLAG
        };
      }
    }
    
    return {
      success: false,
      operation: 'UNKNOWN',
      errors: [`Database error: ${error.message}`],
      inserted: false,
      updated: false,
      shouldIncrementCustomerNum: false // ⚠️ ADD THIS FLAG
    };
  }
};

// Enhanced helper function to analyze common errors
const getEnhancedCommonErrors = (errors) => {
  const errorCounts = {};
  const fieldErrorCounts = {};
  
  errors.forEach(error => {
    error.errors.forEach(errMsg => {
      // Group by error type
      const key = errMsg.includes('Customer name') && errMsg.includes('already exists') ? 'Duplicate customer name' :
                  errMsg.includes('Missing required') ? 'Missing required fields' : 
                  errMsg.includes('not found') ? 'Resource not found' :
                  errMsg.includes('Invalid') ? 'Invalid format' : 
                  errMsg.includes('must be exactly') ? 'Format validation' : 
                  errMsg.includes('already exists') ? 'Duplicate entry' :
                  errMsg.includes('Phone') ? 'Phone validation' :
                  errMsg.includes('Email') ? 'Email validation' :
                  errMsg.includes('GSTIN') ? 'GSTIN validation' :
                  errMsg.includes('Pincode') ? 'Pincode validation' :
                  'Other errors';
      
      errorCounts[key] = (errorCounts[key] || 0) + 1;
      
      // Count specific field errors
      if (errMsg.includes('Missing required fields')) {
        const fields = errMsg.match(/\[(.*?)\]/);
        if (fields) {
          const fieldList = fields[1].split(', ');
          fieldList.forEach(field => {
            fieldErrorCounts[field.trim()] = (fieldErrorCounts[field.trim()] || 0) + 1;
          });
        }
      }
    });
  });

  return {
    errorTypes: Object.entries(errorCounts)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 10)
      .map(([error, count]) => ({ error, count, percentage: ((count / errors.length) * 100).toFixed(1) + '%' })),
    missingFields: Object.entries(fieldErrorCounts)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 10)
      .map(([field, count]) => ({ field, count, percentage: ((count / errors.length) * 100).toFixed(1) + '%' }))
  };
};

// Helper function to get operation breakdown
const getOperationBreakdown = (errors) => {
  const operationCounts = {
    INSERT: 0,
    UPDATE: 0,
    UNKNOWN: 0
  };

  errors.forEach(error => {
    operationCounts[error.operation] = (operationCounts[error.operation] || 0) + 1;
  });

  return operationCounts;
};

//Bulk Update customer
const bulkUpdateCustomers = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "No file uploaded"
    });
  }

  try {
    const workbook = XLSX.read(req.file.buffer);
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(worksheet);

    if (!data || data.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Excel file contains no data"
      });
    }

    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      let updatedCustomers = 0;
      let updatedCompanies = 0;
      const errors = [];
      const uniqueIdMap = new Map(); // Tracks Unique IDs in file
      const customerCompanyMap = new Map(); // Tracks Customer+Company pairs in file

      // First pass: Validate for duplicates in the file
      data.forEach((row, index) => {
        const rowNumber = index + 2;
        const rowErrors = [];

        // Check for duplicate Unique IDs in file
        if (row['Unique ID']) {
          if (uniqueIdMap.has(row['Unique ID'])) {
            rowErrors.push(`Duplicate Unique ID in file: ${row['Unique ID']}`);
          } else {
            uniqueIdMap.set(row['Unique ID'], row.ID);
          }
        }

        // Check for duplicate Customer+Company in file
        if (row.Company && row.ID) {
          const key = `${row.ID}-${row.Company}`;
          if (customerCompanyMap.has(key)) {
            rowErrors.push(`Duplicate Customer+Company: ${row.ID} with ${row.Company}`);
          } else {
            customerCompanyMap.set(key, true);
          }
        }

        if (rowErrors.length > 0) {
          errors.push({
            row: rowNumber,
            customerId: row.ID || 'N/A',
            errors: rowErrors
          });
        }
      });

      // Second pass: Process each row and collect all errors
      for (const [index, row] of data.entries()) {
        const rowNumber = index + 2;
        const customerId = row.ID || 'N/A';
        const rowErrors = [];

        // Validate required fields (remove GST IN from required fields)
        const requiredFields = [
          'ID', 'Name', 'Email', 'Phone',
          'Address Line1', 'City', 'Pincode',
          'Type'  // Removed 'GST IN' from required fields
        ];

        const missingFields = requiredFields.filter(field =>
          !row[field] && row[field] !== 0
        );

        if (missingFields.length > 0) {
          rowErrors.push(`Missing fields: ${missingFields.join(', ')}`);
        }

        // Validate GSTIN format only if provided (make it optional)
        if (row['GST IN'] && row['GST IN'].toString().trim() !== '') {
          const gstinValue = row['GST IN'].toString().trim();
          // Remove the length check and allow flexible GSTIN validation
          if (gstinValue !== '' && gstinValue.length < 15) {
            rowErrors.push("GSTIN must be at least 15 characters if provided");
          } else if (gstinValue !== '' && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[0-9A-Z]{1}[Z]{1}[0-9A-Z]{1}$/.test(gstinValue)) {
            rowErrors.push("Invalid GSTIN format (format: 22AAAAA0000A1Z5)");
          }
        }

        // Skip further processing if validation errors exist
        if (rowErrors.length > 0) {
          errors.push({
            row: rowNumber,
            customerId: customerId,
            errors: rowErrors
          });
          continue;
        }

        try {
          // Check if customer exists
          const [customer] = await connection.query(
            "SELECT customer_id FROM customer_table WHERE customer_id = ? AND delete_status = 0",
            [row.ID]
          );

          if (customer.length === 0) {
            rowErrors.push("Customer not found");
          } else {
            // 🔍 Find routing_id based on Route Name
            let routingId = null;
            if (row['Route Name']) {
              const [routeResult] = await connection.query(
                `SELECT routing_id FROM routing_table WHERE route_name = ? AND status = 1 LIMIT 1`,
                [row['Route Name']]
              );
              if (routeResult.length > 0) {
                routingId = routeResult[0].routing_id;
              } else {
                rowErrors.push(`Route not found: ${row['Route Name']}`);
              }
            }

            // Handle optional GSTIN - can be null/empty
            const gstinValue = (row['GST IN'] && row['GST IN'].toString().trim() !== '') 
              ? row['GST IN'].toString().trim() 
              : null;

            // Update customer - GSTIN can be null
            const [customerResult] = await connection.query(
              `UPDATE customer_table SET
                customer_name = ?,
                customer_email = ?,
                customer_mobile = ?,
                address_line1 = ?,
                address_line2 = ?,
                address_line3 = ?,
                customer_city = ?,
                customer_pincode = ?,
                GSTIN = ?,
                purchase_product_type = ?,
                routing_id = ?
               WHERE customer_id = ?`,
              [
                row.Name,
                row.Email,
                row.Phone,
                row['Address Line1'],
                row['Address Line2'] || '',
                row['Address Line3'] || '',
                row.City,
                row.Pincode,
                gstinValue, // Can be null
                row.Type || 'PHARMA',
                routingId, 
                row.ID
              ]
            );

            if (customerResult.affectedRows > 0) {
              updatedCustomers++;
            }

            // Process company data if provided
            if (row.Company && row['Unique ID']) {
              // Get company ID from company name
              const [companyResult] = await connection.query(
                `SELECT company_id FROM company_table 
                 WHERE company_name = ? AND delete_status = 0
                 LIMIT 1`,
                [row.Company]
              );

              if (companyResult.length === 0) {
                rowErrors.push(`Company not found: ${row.Company}`);
              } else {
                const companyId = companyResult[0].company_id;

                // Check Unique ID assignment
                const [uniqueIdExists] = await connection.query(
                  `SELECT customer_id FROM data 
                   WHERE company_id = ? AND unique_id = ? AND delete_status = 0
                   LIMIT 1`,
                  [companyId, row['Unique ID']]
                );

                if (uniqueIdExists.length > 0 && uniqueIdExists[0].customer_id !== row.ID) {
                  rowErrors.push(`Unique ID ${row['Unique ID']} already exists for company ${row.Company}`);
                } else {
                  // NEW SCENARIO: Check if same customer + company + Unique already exists with delete_status = 1
                  const [existingCustomerCompanyUnique] = await connection.query(
                    "SELECT 1 FROM data WHERE customer_id = ? AND company_id = ? AND unique_id = ? AND delete_status = 1 LIMIT 1",
                    [row.ID, companyId, row['Unique ID']]
                  );

                  if (existingCustomerCompanyUnique.length > 0) {
                    // Reactivate the deleted record
                    await connection.query(
                      "UPDATE data SET delete_status = 0 WHERE customer_id = ? AND company_id = ? AND unique_id = ?",
                      [row.ID, companyId, row['Unique ID']]
                    );
                    updatedCompanies++;
                  } else {
                    // Update or insert company relation
                    const [existingRelation] = await connection.query(
                      `SELECT 1 FROM data 
                       WHERE customer_id = ? AND company_id = ? AND delete_status = 0
                       LIMIT 1`,
                      [row.ID, companyId]
                    );

                    if (existingRelation.length > 0) {
                      const [updateResult] = await connection.query(
                        `UPDATE data SET unique_id = ?
                         WHERE customer_id = ? AND company_id = ? AND delete_status = 0`,
                        [row['Unique ID'], row.ID, companyId]
                      );
                      updatedCompanies += updateResult.affectedRows;
                    } else {
                      await connection.query(
                        `INSERT INTO data 
                          (customer_id, company_id, unique_id, delete_status)
                         VALUES (?, ?, ?, 0)`,
                        [row.ID, companyId, row['Unique ID']]
                      );
                      updatedCompanies++;
                    }
                  }
                }
              }
            }
          }
        } catch (error) {
          rowErrors.push(`Database error: ${error.message}`);
        }

        if (rowErrors.length > 0) {
          errors.push({
            row: rowNumber,
            customerId: customerId,
            errors: rowErrors
          });
        }
      }

      // Final response
      if (errors.length > 0) {
        await connection.rollback();
        connection.release();
        return res.json({
          success: false,
          message: "Bulk update completed with errors",
          stats: {
            totalRecords: data.length,
            updatedCustomers,
            updatedCompanies,
            errorCount: errors.reduce((sum, err) => sum + err.errors.length, 0)
          },
          errors
        });
      }

      await connection.commit();
      connection.release();

      res.json({
        success: true,
        message: "Bulk update completed successfully",
        stats: {
          totalRecords: data.length,
          updatedCustomers,
          updatedCompanies
        }
      });

    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  } catch (error) {
    console.error('Bulk update error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process bulk update',
      error: error.message
    });
  }
};

module.exports = {
  getNextCustomerId,
  getCustomerCompanies,
  searchCompaniesByName,
  checkUniqueIdExists,
  addCustomerCompany,
  removeCustomerCompany,
  checkDuplicateCustomerName,
  createCustomer,
  getCustomers,
  updateCustomer,
  updateCustomerStatus,
  updateAppDeliveryStatus,
  deleteCustomer,
  exportCustomers,
  getCompaniesList,
  getRoutes,
  bulkInsertUpdateCustomers,
  bulkUpdateCustomers
};