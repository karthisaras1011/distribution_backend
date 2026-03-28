const pool = require('../../config/db');
const fs = require('fs');
const path = require('path');


const createIssue = async (req, res) => {
  console.log("RESIVE scrrenshot",req.body);
  
  try {
    const {
      application,
      module,
      description,
      raisedBy,
      raisedDate,
      assignedTo,
      fixDate,
      status
    } = req.body;

    // ✅ multer file handling
    const screenshot = req.file ? req.file.filename : null;
console.log("RESIVE : ",screenshot);
    const sql = `
      INSERT INTO issues 
      (application, module, description, screenshot, raised_by, raised_date, assigned_to, fix_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const [result] = await pool.query(sql, [
      application,
      module,
      description,
      screenshot,
      raisedBy,
      raisedDate,
      assignedTo,
      fixDate,
      status || 'Pending'
    ]);

    const ticketId = "TKT-" + result.insertId;

    await pool.query(
      "UPDATE issues SET ticket_id=? WHERE id=?",
      [ticketId, result.insertId]
    );

    res.status(200).json({
      success: true,
      message: "Issue created successfully",
      ticketId,
      issueId: result.insertId
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ 
      success: false,
      message: "Server error",
      error: error.message 
    });
  }
};

const getAllIssues = async (req, res) => {
  try {
    console.log("hello ISsue: ");
    
    const [rows] = await pool.query(`
      SELECT 
        id,
        ticket_id as ticketId,
        application,
        module,
        description,
        screenshot,
        raised_by as raisedBy,
        raised_date as raisedDate,
        assigned_to as assignedTo,
        fix_date as fixDate,
        status
      FROM issues
      ORDER BY raised_date DESC
    `);
console.log(rows);

    res.status(200).json({
      success: true,
      issues: rows
    });

  } catch (error) {
    console.log(error);
    res.status(500).json({ 
      success: false,
      message: "Server error",
      error: error.message 
    });
  }
};

const getIssueById = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query(`
      SELECT 
        id,
        ticket_id as ticketId,
        application,
        module,
        description,
        screenshot,
        raised_by as raisedBy,
        raised_date as raisedDate,
        assigned_to as assignedTo,
        fix_date as fixDate,
        status,
        created_at as createdAt,
        updated_at as updatedAt
      FROM issues
      WHERE id = ?
    `, [id]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Issue not found"
      });
    }

    res.status(200).json({
      success: true,
      issue: rows[0]
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ 
      success: false,
      message: "Server error",
      error: error.message 
    });
  }
};


const deleteIssue = async (req, res) => {
  try {
    const { id } = req.params;

    // Get issue to delete screenshot file
    const [rows] = await pool.query(
      "SELECT screenshot FROM issues WHERE id = ?",
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Issue not found"
      });
    }

    // Delete screenshot file if exists
    if (rows[0].screenshot) {
      const screenshotPath = path.join(__dirname, '../../uploads', rows[0].screenshot);
      if (fs.existsSync(screenshotPath)) {
        fs.unlinkSync(screenshotPath);
      }
    }

    // Delete issue from database
    await pool.query("DELETE FROM issues WHERE id = ?", [id]);

    res.status(200).json({
      success: true,
      message: "Issue deleted successfully"
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ 
      success: false,
      message: "Server error",
      error: error.message 
    });
  }
};

module.exports = {
  createIssue,
  getAllIssues,
  getIssueById,

  deleteIssue
};