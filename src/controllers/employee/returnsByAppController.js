const pool = require("../../config/db");

// 🔹 Generate Box Number (Safe for multi-user)
const generateBoxNo = async (companyId) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Get company reference ID
    const [companyResults] = await connection.execute(
      `SELECT reference_id FROM company_table WHERE company_id = ?`,
      [companyId]
    );
    if (companyResults.length === 0) throw new Error("Company not found");

    const referenceId = companyResults[0].reference_id;

    // Lock and get last box number
    const [lastBoxResults] = await connection.execute(
      `
      SELECT box_no FROM returns_table 
      WHERE company_id = ? 
      AND box_no LIKE ?
      ORDER BY CAST(SUBSTRING(box_no, LENGTH(?) + 1) AS UNSIGNED) DESC 
      LIMIT 1 
      FOR UPDATE
      `,
      [companyId, `${referenceId}%`, referenceId]
    );

    let nextNumber = 1;
    if (lastBoxResults.length > 0) {
      const lastBoxNo = lastBoxResults[0].box_no;
      const lastNumber = parseInt(lastBoxNo.replace(referenceId, ""));
      nextNumber = lastNumber + 1;
    }

    const boxNo = `${referenceId}${nextNumber.toString().padStart(4, "0")}`;
    await connection.commit();
    return boxNo;
  } catch (error) {
    await connection.rollback();
    console.error("Error generating box number:", error);
    throw error;
  } finally {
    connection.release();
  }
};

// 🔹 Get Returns Data - FIXED VERSION
const getReturnsData = async (req, res) => {

  try {
    const {
      companyId,
      page = 1,
      limit = 50,
      startDate,
      endDate,
      search
    } = req.query;

    console.log("Query params:", req.query);

    if (!companyId) {
      return res.status(400).json({
        success: false,
        message: "companyId is required",
      });
    }

    let whereConditions = ["r.company_id = ?", "r.app_status = 1"];
    let queryParams = [companyId];

    // Date range filter
    if (startDate && endDate) {
      whereConditions.push("r.created_date BETWEEN ? AND ?");
      queryParams.push(startDate, endDate);
    }

    // Search filter
    if (search) {
      whereConditions.push(`
        (cu.customer_name LIKE ? OR 
         r.courier_no LIKE ? OR 
         r.transport_name LIKE ? OR 
         c.company_name LIKE ? OR 
         cu.customer_city LIKE ?)
      `);
      const searchParam = `%${search}%`;
      queryParams.push(searchParam, searchParam, searchParam, searchParam, searchParam);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(" AND ")}` : "";

    // Count total records
    const countSql = `
      SELECT COUNT(*) as total 
      FROM returns_table r
      JOIN company_table c ON r.company_id = c.company_id
      JOIN customer_table cu ON r.customer_id = cu.customer_id
      ${whereClause}
    `;

    const [countResult] = await pool.query(countSql, queryParams);
    const totalRecords = countResult[0].total;
    const totalPages = Math.ceil(totalRecords / limit);
    const offset = (page - 1) * limit;

    // Get paginated data
    const sql = `
      SELECT 
        r.return_id,
        r.created_date,
        r.courier_no,
        r.transport_name,
        c.company_name,
        c.company_id,
        cu.customer_name,
        cu.customer_id,
        cu.customer_city,
        r.no_of_boxes,
        r.box_checked,
        r.returns_type,
        r.box_no,
        r.app_status
      FROM 
        returns_table r
      JOIN 
        company_table c ON r.company_id = c.company_id
      JOIN 
        customer_table cu ON r.customer_id = cu.customer_id
      ${whereClause}
      ORDER BY 
        r.created_date DESC
      LIMIT ? OFFSET ?
    `;

    const paginatedParams = [...queryParams, parseInt(limit), offset];
    const [rows] = await pool.query(sql, paginatedParams);

    // Generate box numbers for records that don't have them
    const data = await Promise.all(
      rows.map(async (row) => {
        if (!row.box_no || row.box_no.trim() === "") {
          try {
            const newBoxNo = await generateBoxNo(row.company_id);
            row.box_no = newBoxNo;

            await pool.query(
              `UPDATE returns_table SET box_no = ? WHERE return_id = ?`,
              [newBoxNo, row.return_id]
            );
          } catch (error) {
            console.error("Error generating box number:", error);
            row.box_no = "PENDING";
          }
        }
        return row;
      })
    );

    res.status(200).json({
      success: true,
      data,
      currentPage: parseInt(page),
      totalPages,
      totalRecords,
      recordsPerPage: parseInt(limit)
    });
  } catch (error) {
    console.error("Error fetching returns data:", error);
    res.status(500).json({
      success: false,
      message: "Server error while fetching returns data",
      error: error.message,
    });
  }
};


// 🔹 Update Returns Data (safe + updated_date + box auto)
const updateReturnsData = async (req, res) => {
  const connection = await pool.getConnection();

  try {
    const { returnId } = req.params;
    const { boxChecked, salable, companyId } = req.body;

    // Rename variables properly
    const { box_checked, returns_type, company_id, returns_id } = {
      box_checked: boxChecked,
      returns_type: salable,
      company_id: companyId,
      returns_id: returnId
    };

    if (!returns_id || !company_id) {
      return res.status(400).json({
        success: false,
        message: "returns_id and company_id are required",
      });
    }

    await connection.beginTransaction();

    // Lock the record
    const [existing] = await connection.query(
      "SELECT box_no FROM returns_table WHERE return_id = ? FOR UPDATE",
      [returns_id]
    );

    if (existing.length === 0) throw new Error("Return record not found");

    let boxNo = existing[0].box_no;

    // Auto-generate if missing
    if (!boxNo || boxNo.trim() === "") {
      boxNo = await generateBoxNo(company_id);

      // Double-check duplicate
      const [dupCheck] = await connection.query(
        "SELECT COUNT(*) AS count FROM returns_table WHERE box_no = ?",
        [boxNo]
      );
      if (dupCheck[0].count > 0) {
        throw new Error("Duplicate box number detected, please retry");
      }
    }

    // Format date yyyy-mm-dd
    const updatedDate = new Date().toISOString().slice(0, 10);

    // Update the record
    await connection.query(
      `
      UPDATE returns_table
      SET box_checked = ?, 
          returns_type = ?, 
          box_no = ?, 
          app_status = 0,
          updated_date = ?
      WHERE return_id = ?
      `,
      [box_checked || 0, returns_type || null, boxNo, updatedDate, returns_id]
    );

    await connection.commit();

    res.status(200).json({
      success: true,
      message: "Return data updated successfully",
      box_no: boxNo,
    });
  } catch (error) {
    await connection.rollback();
    console.error("Error updating returns data:", error);
    res.status(500).json({
      success: false,
      message: "Server error while updating return data",
      error: error.message,
    });
  } finally {
    connection.release();
  }
};

module.exports = {
  getReturnsData,
  updateReturnsData,
};
