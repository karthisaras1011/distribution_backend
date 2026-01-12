const pool = require('../../config/db');

// Get all vehicles with pagination and date filters
const getVehicles = async (req, res) => {
  console.log("Fetching vehicles with filters");
  
  try {
    // Extract query parameters
    const {
      page = 1,
      limit = 10,
      startDate,
      endDate,
      vehicleNo,
      driverName
    } = req.query;

    // Calculate pagination offset
    const offset = (page - 1) * limit;

    // Build WHERE conditions dynamically
    let whereConditions = [];
    let queryParams = [];

    // Date range filter
    if (startDate && endDate) {
      whereConditions.push('v.picked_date BETWEEN ? AND ?');
      queryParams.push(startDate, endDate);
    } else if (startDate) {
      whereConditions.push('v.picked_date >= ?');
      queryParams.push(startDate);
    } else if (endDate) {
      whereConditions.push('v.picked_date <= ?');
      queryParams.push(endDate);
    }

    // Vehicle number filter
    if (vehicleNo) {
      whereConditions.push('v.vehicle_no LIKE ?');
      queryParams.push(`%${vehicleNo}%`);
    }

    // Driver name filter
    if (driverName) {
      whereConditions.push('v.driver_name LIKE ?');
      queryParams.push(`%${driverName}%`);
    }

    // Build WHERE clause
    const whereClause = whereConditions.length > 0 
      ? `WHERE ${whereConditions.join(' AND ')}`
      : '';

    // Main query with filters
    const dataQuery = `
      SELECT
        v.picked_date AS created_date,
        v.vehicle_no,
        v.driver_name,
        JSON_ARRAYAGG(
          JSON_OBJECT(
            'sales_id', lr.sales_id,
            'invoice_no', lr.invoice_no,
            'cases', lr.no_of_boxes,
            'customer', cu.customer_name,
            'company', c.company_name,
            'delivery_person', lr.delivery_person_id
          )
        ) AS lr_details
      FROM u523842623_distribution_d.vehicle_tables v
      LEFT JOIN u523842623_distribution_d.lrupdate_table lr 
        ON v.sales_id = lr.sales_id
      LEFT JOIN u523842623_distribution_d.customer_table cu
        ON lr.customer_id = cu.customer_id
        LEFT JOIN u523842623_distribution_d.company_table c
        ON lr.company_id = c.company_id
      ${whereClause}
      GROUP BY
        v.picked_date,
        v.vehicle_no,
        v.driver_name
      ORDER BY v.id DESC
      LIMIT ? OFFSET ?
    `;

    // Count query for pagination info
    const countQuery = `
      SELECT COUNT(*) as totalCount
      FROM (
        SELECT 
          v.id
        FROM u523842623_distribution_d.vehicle_tables v
        ${whereClause}
        GROUP BY
          v.picked_date,
          v.vehicle_no,
          v.driver_name,
          v.id
      ) AS grouped_vehicles
    `;

    // Add pagination parameters to query params
    const dataQueryParams = [...queryParams, parseInt(limit), parseInt(offset)];

    // Execute both queries in parallel
    const [rows, [countResult]] = await Promise.all([
      pool.execute(dataQuery, dataQueryParams),
      pool.execute(countQuery, queryParams)
    ]);

    const totalCount = countResult.totalCount;
    const totalPages = Math.ceil(totalCount / limit);
    const currentPage = parseInt(page);

    res.json({
      success: true,
      vehicles: rows[0],
      pagination: {
        currentPage,
        totalPages,
        totalCount,
        hasNext: currentPage < totalPages,
        hasPrev: currentPage > 1,
        limit: parseInt(limit)
      },
      filters: {
        startDate,
        endDate,
        vehicleNo,
        driverName
      }
    });

  } catch (error) {
    console.error('Error fetching vehicles:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

module.exports = {
  getVehicles
};