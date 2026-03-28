const pool = require('../../config/db');

const getVehicles = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 50,
      startDate,
      endDate,
      vehicleNo,
      driverName
    } = req.query;

    const offset = (page - 1) * limit;

    // 🔹 Filters
    let where = ['vt.delete_status = 1'];
    let params = [];

    if (startDate && endDate) {
      where.push('vt.picked_date BETWEEN ? AND ?');
      params.push(`${startDate} 00:00:00`, `${endDate} 23:59:59`);
    } else if (startDate) {
      where.push('vt.picked_date >= ?');
      params.push(`${startDate} 00:00:00`);
    } else if (endDate) {
      where.push('vt.picked_date <= ?');
      params.push(`${endDate} 23:59:59`);
    }

    if (vehicleNo) {
      where.push('vt.vehicle_no LIKE ?');
      params.push(`%${vehicleNo}%`);
    }

    if (driverName) {
      where.push('vt.driver_name LIKE ?');
      params.push(`%${driverName}%`);
    }

    const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';

    // ✅ FIX: Derived table instead of IN
    const dataQuery = `
     SELECT 
        l.sales_id,
        c.customer_name,
        c.customer_id,
        ct.company_name,
        ct.company_id,
        l.invoice_no,
        l.invoice_date,
        l.no_of_boxes,
        l.clubed_box_no,
        l.reference_no,
        l.clubbed_from,
        l.out_time,
        l.Conduit,
        l.Cables,
        l.Others,
        l.Stabilizer,
        l.Water_heater,

        vt.trip_id,
        vt.trip_count,
        vt.distance,
        vt.picked_date,
        vt.vehicle_no,
        vt.driver_name,
        vt.mobile_no AS driver_mobile,
        vt.delivery_person_id,
        vt.trip_st_time,
        vt.trip_end_time,
        vt.status AS trip_status,
        r.route_name,
        
        -- Get delivery person names from employee table
        (
          SELECT GROUP_CONCAT(DISTINCT e.employee_name ORDER BY e.employee_name SEPARATOR ', ')
          FROM employee e
          WHERE FIND_IN_SET(e.mobile_no, vt.delivery_person_id)
            AND e.designation = 'Delivery Person'
            AND e.status = 1
        ) AS delivery_person_names

      FROM (
        SELECT DISTINCT vt.trip_id
        FROM vehicle_tables vt
        ${whereClause}
        ORDER BY vt.picked_date DESC
        LIMIT ? OFFSET ?
      ) AS trips

      INNER JOIN vehicle_tables vt
        ON vt.trip_id = trips.trip_id

      LEFT JOIN lrupdate_table l
        ON vt.trip_id = l.trip_id
        AND vt.trip_count = l.trip_count

      LEFT JOIN customer_table c
        ON l.customer_id = c.customer_id

      LEFT JOIN company_table ct
        ON ct.company_id = l.company_id

      LEFT JOIN routing_table r
        ON c.routing_id = r.routing_id

      ORDER BY vt.picked_date DESC, vt.trip_id DESC;
    `;

    const dataParams = [...params, parseInt(limit), parseInt(offset)];

    // ✅ COUNT
    const countQuery = `
      SELECT COUNT(DISTINCT vt.trip_id) AS totalCount
      FROM vehicle_tables vt
      ${whereClause};
    `;

    const countParams = [...params];

    const [rows] = await pool.execute(dataQuery, dataParams);
    const [countResult] = await pool.execute(countQuery, countParams);

    const totalCount = countResult[0]?.totalCount || 0;
    const totalPages = Math.ceil(totalCount / limit);

    res.json({
      success: true,
      vehicles: rows,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        totalRecords: totalCount,
        limit: parseInt(limit)
      }
    });

  } catch (error) {
    console.error("Error fetching vehicles:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message
    });
  }
};

module.exports = {
  getVehicles
};