const pool = require("../../config/db");
const ExcelJS = require("exceljs");

const getData = async (req, res) => {
  try {
    // Get query parameters
    const {
      page = 1,
      limit = 10,
      search = '',
      company_name = '',
      customer_name = '',
      courier_no = '',
      start_date = '',
      end_date = '',
      sortBy = 'c.created_date',
      sortOrder = 'DESC',
      shouldExport = false,
      exportType = 'current'
    } = req.query;

    // Calculate pagination offset
    const offset = (parseInt(page) - 1) * parseInt(limit);

    // Build WHERE clause with all filters
    let whereConditions = [];
    let searchParams = [];

    // General search across multiple fields
    if (search) {
      const searchTerm = `%${search}%`;
      whereConditions.push(`
        (c.courier_no LIKE ? 
        OR ct.customer_name LIKE ? 
        OR comp.company_name LIKE ? 
        OR c.transport_name LIKE ? 
        OR c.comment LIKE ?)
      `);
      searchParams.push(...[searchTerm, searchTerm, searchTerm, searchTerm, searchTerm]);
    }

    // Individual filters
    if (company_name) {
      whereConditions.push('comp.company_name LIKE ?');
      searchParams.push(`%${company_name}%`);
    }

    if (customer_name) {
      whereConditions.push('ct.customer_name LIKE ?');
      searchParams.push(`%${customer_name}%`);
    }

    if (courier_no) {
      whereConditions.push('c.courier_no LIKE ?');
      searchParams.push(`%${courier_no}%`);
    }

    // Date range filter
    if (start_date) {
      whereConditions.push('c.created_date >= ?');
      searchParams.push(start_date);
    }

    if (end_date) {
      whereConditions.push('c.created_date <= ?');
      searchParams.push(end_date);
    }

    const whereClause = whereConditions.length > 0 
      ? `WHERE ${whereConditions.join(' AND ')}` 
      : '';

    // Build main query - Added customer_city
    const mainQuery = `
      SELECT 
        c.cover_id,
        c.customer_id,
        c.courier_no,
        c.company_id,
        c.transport_name,
        c.comment,
        c.created_date,
        ct.customer_name,
        ct.customer_city,
        comp.company_name
      FROM cover_table c
      LEFT JOIN customer_table ct ON c.customer_id = ct.customer_id
      LEFT JOIN company_table comp ON c.company_id = comp.company_id
      ${whereClause}
      ORDER BY ${sortBy} ${sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC'}
      ${shouldExport ? '' : 'LIMIT ? OFFSET ?'}
    `;

    // Build count query for total records
    const countQuery = `
      SELECT COUNT(*) as total
      FROM cover_table c
      LEFT JOIN customer_table ct ON c.customer_id = ct.customer_id
      LEFT JOIN company_table comp ON c.company_id = comp.company_id
      ${whereClause}
    `;

    // Handle export request
    if (shouldExport) {
      let exportData;
      
      if (exportType === 'current') {
        // Export only current page data
        const [rows] = await pool.execute(
          mainQuery, 
          [...searchParams, parseInt(limit), offset]
        );
        exportData = rows;
      } else {
        // Export all data
        const [rows] = await pool.execute(mainQuery, searchParams);
        exportData = rows;
      }

      // Generate Excel file
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Cover Data');

      // Define columns as per your requirement
      worksheet.columns = [
        { header: 'Sno', key: 'sno', width: 8 },
        { header: 'Created', key: 'created_date', width: 12 },
        { header: 'Company name', key: 'company_name', width: 30 },
        { header: 'Customer name', key: 'customer_name', width: 30 },
        { header: 'Customer city', key: 'customer_city', width: 20 },
        { header: 'Courier no', key: 'courier_no', width: 15 },
        { header: 'Transport name', key: 'transport_name', width: 20 },
        { header: 'Comments', key: 'comment', width: 30 }
      ];

      // Add header row with styling
      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE6E6FA' }
      };

      // Add data rows with serial numbers
      exportData.forEach((row, index) => {
        worksheet.addRow({
          sno: index + 1,
          created_date: row.created_date,
          company_name: row.company_name,
          customer_name: row.customer_name,
          customer_city: row.customer_city,
          courier_no: row.courier_no,
          transport_name: row.transport_name,
          comment: row.comment
        });
      });

      // Set response headers for file download
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=cover-data-${new Date().toISOString().split('T')[0]}.xlsx`);

      // Send the Excel file
      await workbook.xlsx.write(res);
      return res.end();

    } else {
      // Normal API response with pagination
      const [rows] = await pool.execute(
        mainQuery, 
        [...searchParams, parseInt(limit), offset]
      );

      const [countResult] = await pool.execute(countQuery, searchParams);
      const total = countResult[0].total;
      const totalPages = Math.ceil(total / parseInt(limit));

      const response = {
        success: true,
        data: rows,
        pagination: {
          currentPage: parseInt(page),
          totalPages: totalPages,
          totalRecords: total,
          hasNext: parseInt(page) < totalPages,
          hasPrev: parseInt(page) > 1,
          limit: parseInt(limit)
        },
        filters: {
          search,
          company_name,
          customer_name,
          courier_no,
          start_date,
          end_date,
          results: rows.length
        }
      };

      res.status(200).json(response);
    }

  } catch (error) {
    console.error("Database query error:", error);
    
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

// Separate export functions with all filters
const currentExport = async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 10, 
      search = '', 
      company_name = '',
      customer_name = '',
      courier_no = '',
      start_date = '',
      end_date = '',
      sortBy = 'c.created_date', 
      sortOrder = 'DESC' 
    } = req.query;
    
    const offset = (parseInt(page) - 1) * parseInt(limit);

    // Build WHERE clause with all filters
    let whereConditions = [];
    let searchParams = [];

    // General search
    if (search) {
      const searchTerm = `%${search}%`;
      whereConditions.push(`
        (c.courier_no LIKE ? 
        OR ct.customer_name LIKE ? 
        OR comp.company_name LIKE ? 
        OR c.transport_name LIKE ? 
        OR c.comment LIKE ?)
      `);
      searchParams.push(...[searchTerm, searchTerm, searchTerm, searchTerm, searchTerm]);
    }

    // Individual filters
    if (company_name) {
      whereConditions.push('comp.company_name LIKE ?');
      searchParams.push(`%${company_name}%`);
    }

    if (customer_name) {
      whereConditions.push('ct.customer_name LIKE ?');
      searchParams.push(`%${customer_name}%`);
    }

    if (courier_no) {
      whereConditions.push('c.courier_no LIKE ?');
      searchParams.push(`%${courier_no}%`);
    }

    // Date range filter
    if (start_date) {
      whereConditions.push('c.created_date >= ?');
      searchParams.push(start_date);
    }

    if (end_date) {
      whereConditions.push('c.created_date <= ?');
      searchParams.push(end_date);
    }

    const whereClause = whereConditions.length > 0 
      ? `WHERE ${whereConditions.join(' AND ')}` 
      : '';

    const query = `
      SELECT 
        c.cover_id,
        c.customer_id,
        c.courier_no,
        c.company_id,
        c.transport_name,
        c.comment,
        c.created_date,
        ct.customer_name,
        ct.customer_city,
        comp.company_name
      FROM cover_table c
      LEFT JOIN customer_table ct ON c.customer_id = ct.customer_id
      LEFT JOIN company_table comp ON c.company_id = comp.company_id
      ${whereClause}
      ORDER BY ${sortBy} ${sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC'}
      LIMIT ? OFFSET ?
    `;

    const [rows] = await pool.execute(query, [...searchParams, parseInt(limit), offset]);

    // Generate Excel
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Cover Data');

    // Worksheet styling with your desired columns
    worksheet.columns = [
      { header: 'Sno', key: 'sno', width: 8 },
      { header: 'Created', key: 'created_date', width: 12 },
      { header: 'Company name', key: 'company_name', width: 30 },
      { header: 'Customer name', key: 'customer_name', width: 30 },
      { header: 'Customer city', key: 'customer_city', width: 20 },
      { header: 'Courier no', key: 'courier_no', width: 15 },
      { header: 'Transport name', key: 'transport_name', width: 20 },
      { header: 'Comments', key: 'comment', width: 30 }
    ];

    // Style header
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE6E6FA' }
    };

    // Add data with serial numbers
    rows.forEach((row, index) => {
      worksheet.addRow({
        sno: index + 1,
        created_date: row.created_date,
        company_name: row.company_name,
        customer_name: row.customer_name,
        customer_city: row.customer_city,
        courier_no: row.courier_no,
        transport_name: row.transport_name,
        comment: row.comment
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=current-page-export-${new Date().toISOString().split('T')[0]}.xlsx`);

    await workbook.xlsx.write(res);
    return res.end();

  } catch (error) {
    console.error("Export error:", error);
    res.status(500).json({
      success: false,
      message: "Export failed",
      error: error.message
    });
  }
};

const exportAll = async (req, res) => {
  try {
    const { 
      search = '', 
      company_name = '',
      customer_name = '',
      courier_no = '',
      start_date = '',
      end_date = '',
      sortBy = 'c.created_date', 
      sortOrder = 'DESC' 
    } = req.query;

    // Build WHERE clause with all filters
    let whereConditions = [];
    let searchParams = [];

    // General search
    if (search) {
      const searchTerm = `%${search}%`;
      whereConditions.push(`
        (c.courier_no LIKE ? 
        OR ct.customer_name LIKE ? 
        OR comp.company_name LIKE ? 
        OR c.transport_name LIKE ? 
        OR c.comment LIKE ?)
      `);
      searchParams.push(...[searchTerm, searchTerm, searchTerm, searchTerm, searchTerm]);
    }

    // Individual filters
    if (company_name) {
      whereConditions.push('comp.company_name LIKE ?');
      searchParams.push(`%${company_name}%`);
    }

    if (customer_name) {
      whereConditions.push('ct.customer_name LIKE ?');
      searchParams.push(`%${customer_name}%`);
    }

    if (courier_no) {
      whereConditions.push('c.courier_no LIKE ?');
      searchParams.push(`%${courier_no}%`);
    }

    // Date range filter
    if (start_date) {
      whereConditions.push('c.created_date >= ?');
      searchParams.push(start_date);
    }

    if (end_date) {
      whereConditions.push('c.created_date <= ?');
      searchParams.push(end_date);
    }

    const whereClause = whereConditions.length > 0 
      ? `WHERE ${whereConditions.join(' AND ')}` 
      : '';

    const query = `
      SELECT 
        c.cover_id,
        c.customer_id,
        c.courier_no,
        c.company_id,
        c.transport_name,
        c.comment,
        c.created_date,
        ct.customer_name,
        ct.customer_city,
        comp.company_name
      FROM cover_table c
      LEFT JOIN customer_table ct ON c.customer_id = ct.customer_id
      LEFT JOIN company_table comp ON c.company_id = comp.company_id
      ${whereClause}
      ORDER BY ${sortBy} ${sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC'}
    `;

    const [rows] = await pool.execute(query, searchParams);

    // Generate Excel
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Cover Data');

    // Worksheet styling with your desired columns
    worksheet.columns = [
      { header: 'Sno', key: 'sno', width: 8 },
      { header: 'Created', key: 'created_date', width: 12 },
      { header: 'Company name', key: 'company_name', width: 30 },
      { header: 'Customer name', key: 'customer_name', width: 30 },
      { header: 'Customer city', key: 'customer_city', width: 20 },
      { header: 'Courier no', key: 'courier_no', width: 15 },
      { header: 'Transport name', key: 'transport_name', width: 20 },
      { header: 'Comments', key: 'comment', width: 30 }
    ];

    // Style header
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE6E6FA' }
    };

    // Add data with serial numbers
    rows.forEach((row, index) => {
      worksheet.addRow({
        sno: index + 1,
        created_date: row.created_date,
        company_name: row.company_name,
        customer_name: row.customer_name,
        customer_city: row.customer_city,
        courier_no: row.courier_no,
        transport_name: row.transport_name,
        comment: row.comment
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=all-data-export-${new Date().toISOString().split('T')[0]}.xlsx`);

    await workbook.xlsx.write(res);
    return res.end();

  } catch (error) {
    console.error("Export error:", error);
    res.status(500).json({
      success: false,
      message: "Export failed",
      error: error.message
    });
  }
};

const updateCover = async (req, res) => {
  
  
  try {
    const {
      cover_id,
      company_id,
      customer_id,
      courier_no,
      transport_name,
      comments,
      updated_date
    } = req.body;
    console.log('love',req.body);

    // Validate required field
    if (!cover_id) {
      return res.status(400).json({
        success: false,
        message: "cover_id is required"
      });
    }

    // Check if cover exists
    const checkCoverQuery = `SELECT cover_id FROM cover_table WHERE cover_id = ?`;
    const [coverResults] = await pool.execute(checkCoverQuery, [cover_id]);

    if (coverResults.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Cover not found"
      });
    }

    // Build UPDATE query
    const updateFields = [];
    const updateParams = [];

    if (company_id !== undefined) {
      updateFields.push('company_id = ?');
      updateParams.push(company_id);
    }
    if (customer_id !== undefined) {
      updateFields.push('customer_id = ?');
      updateParams.push(customer_id);
    }
    if (courier_no !== undefined) {
      updateFields.push('courier_no = ?');
      updateParams.push(courier_no);
    }
    if (transport_name !== undefined) {
      updateFields.push('transport_name = ?');
      updateParams.push(transport_name);
    }
    if (comments !== undefined) {
      updateFields.push('comment = ?');
      updateParams.push(comments);
    }

    // Add updated_date
    const finalUpdatedDate = updated_date || new Date().toISOString().split('T')[0];
    updateFields.push('created_date = ?');
    updateParams.push(finalUpdatedDate);

    // Add cover_id for WHERE clause
    updateParams.push(cover_id);


    
    // Execute update
    const updateQuery = `UPDATE cover_table SET ${updateFields.join(', ')} WHERE cover_id = ?`;
    const [updateResult] = await pool.execute(updateQuery, updateParams);

    console.log("Query: ",updateResult);
    res.status(200).json({
      success: true,
      message: "Cover updated successfully",
      data: {
        cover_id: cover_id,
        affectedRows: updateResult.affectedRows
      }
    });

  } catch (error) {
    console.error("Database update error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

// Delete function
// Backend - Delete function
const deleteCover = async (req, res) => {
  console.log("Delete request:", req.query, req.body);
  
  try {
    // Check both query params and request body
    const { cover_id } = req.query.cover_id ? req.query : req.body;

    if (!cover_id) {
      return res.status(400).json({
        success: false,
        message: "cover_id is required"
      });
    }

    // Check if cover exists
    const checkCoverQuery = `SELECT cover_id FROM cover_table WHERE cover_id = ?`;
    const [coverResults] = await pool.execute(checkCoverQuery, [cover_id]);

    if (coverResults.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Cover not found"
      });
    }

    // Delete the cover
    const deleteQuery = `DELETE FROM cover_table WHERE cover_id = ?`;
    const [deleteResult] = await pool.execute(deleteQuery, [cover_id]);

    res.status(200).json({
      success: true,
      message: "Cover deleted successfully",
      data: {
        cover_id: cover_id,
        affectedRows: deleteResult.affectedRows
      }
    });

  } catch (error) {
    console.error("Database delete error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
};
module.exports = {
  getData,
  currentExport,
  exportAll,
  updateCover,
  deleteCover
};