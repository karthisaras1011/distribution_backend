// const pool = require("../../config/db");
// const ExcelJS = require("exceljs");

// // Main reusable function to get materials data
// const getMaterialsData = async (options = {}) => {
//   const {
//     page = 1,
//     limit = 50,
//     search,
//     company_name,
//     material,
//     description,
//     batch_no,
//     expiry_date,
//     sortBy = 'mat.created_date',
//     sortOrder = 'DESC',
//     exportAll = false
//   } = options;

//   console.log("Search Materials : ", { options });

//   // Build WHERE conditions
//   const { whereClause, queryParams } = buildWhereConditions({
//     company_name,
//     material,
//     description,
//     batch_no,
//     expiry_date,
//     search
//   });

//   // Validate sort columns
//   const allowedSortColumns = [
//     'mat.created_date', 'mat.material', 'comp.company_name', 
//     'mat.description', 'mat.batch_no', 'mat.expiry_date'
//   ];
//   const safeSortBy = allowedSortColumns.includes(sortBy) ? sortBy : 'mat.created_date';
//   const safeSortOrder = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

//   try {
//     // Monitor query performance
//     const startTime = Date.now();
    
//     // Count query
//     const countQuery = `
//       SELECT COUNT(*) as total
//       FROM material_table mat
//       LEFT JOIN company_table comp ON mat.company_id = comp.company_id 
//       ${whereClause}
//     `;
    
//     const countResult = await pool.query(countQuery, queryParams);
//     const totalRecords = countResult[0][0].total;

//     // Main data query
//     let dataQuery = `
//       SELECT 
//         mat.no_of_data,
//         mat.created_date,
//         mat.material,
//         comp.company_name,
//         mat.description,
//         mat.batch_no,
//         mat.expiry_date,
//         mat.mrp,
//         comp.company_id
//       FROM material_table mat
//       LEFT JOIN company_table comp ON mat.company_id = comp.company_id 
//       ${whereClause}
//       ORDER BY ${safeSortBy} ${safeSortOrder}
//     `;
    
//     // Add pagination if not exporting all data
//     if (!exportAll) {
//       const offset = (page - 1) * limit;
//       dataQuery += ` LIMIT ? OFFSET ?`;
//       queryParams.push(parseInt(limit), parseInt(offset));
//     }

//     const dataResult = await pool.query(dataQuery, queryParams);
//     const data = dataResult[0];

//     const endTime = Date.now();
    
//     // Monitor slow queries
//     const SLOW_QUERY_THRESHOLD = 1000;
//     if (endTime - startTime > SLOW_QUERY_THRESHOLD) {
//       console.warn('SLOW QUERY DETECTED:', {
//         query: dataQuery.substring(0, 200),
//         time: endTime - startTime,
//         records: totalRecords
//       });
//     }

//     // Format dates
//     const formattedData = data.map(item => ({
//       ...item,
//       created_date: formatDateDDMMYYYY(item.created_date),
//       expiry_date: formatDateDDMMYYYY(item.expiry_date)
//     }));

//     return {
//       data: formattedData,
//       totalRecords,
//       totalPages: exportAll ? 1 : Math.ceil(totalRecords / limit),
//       currentPage: parseInt(page),
//       limit: parseInt(limit)
//     };
//   } catch (error) {
//     console.error('Database query error:', error);
//     throw error;
//   }
// };

// // API endpoint for paginated materials data
// const getMaterialsDataAPI = async (req, res) => {
//   try {
//     console.log("Materials Query: ", req.query);
    
//     const result = await getMaterialsData(req.query);
 
//     res.json({
//       success: true,
//       ...result,
//       filters: req.query
//     });

//   } catch (error) {
//     console.error('Error fetching materials data:', error);
//     res.status(500).json({
//       success: false,
//       message: error.message || 'Internal server error'
//     });
//   }
// };

// // Export all materials data
// const exportAll = async (req, res) => {
//   try {
//     console.log("Export all materials data query:", req.query);
    
//     const result = await getMaterialsData({ ...req.query, exportAll: true });
    
//     if (result.data.length === 0) {
//       return res.status(404).json({
//         success: false,
//         message: "No materials data found to export with the current filters"
//       });
//     }
    
//     const workbook = await exportMaterialsToExcel(result.data, 'all_materials');
    
//     res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
//     res.setHeader('Content-Disposition', `attachment; filename=materials_report_all_${getCurrentDate()}.xlsx`);
    
//     await workbook.xlsx.write(res);
//     res.end();

//   } catch (error) {
//     console.error('Error exporting all materials data:', error);
//     res.status(500).json({
//       success: false,
//       message: error.message || 'Error exporting materials data'
//     });
//   }
// };

// // Export materials based on company ID
// const companyBasedExport = async (req, res) => {
//   try {
//     const { company_id } = req.query;
//     console.log("CompanyBased Expoort: ",company_id );
//     console.log("CompanyBased Expoort: ",req.query );
//     console.log("CompanyBased Expoort: ",req.body);
    
//     if (!company_id) {
//       return res.status(400).json({
//         success: false,
//         message: "Company ID is required for company-based export"
//       });
//     }

//     console.log("Company based export for company_id:", company_id);
    
//     const result = await getMaterialsData({ 
//       company_id, 
//       exportAll: true 
//     });
    
//     if (result.data.length === 0) {
//       return res.status(404).json({
//         success: false,
//         message: "No materials data found for the specified company"
//       });
//     }
    
//     // Get company name for filename
//     const companyName = result.data[0]?.company_name || 'company';
//     const safeCompanyName = companyName.replace(/[^a-zA-Z0-9]/g, '_');
    
//     const workbook = await exportMaterialsToExcel(result.data, `${safeCompanyName}_materials`);
    
//     res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
//     res.setHeader('Content-Disposition', `attachment; filename=materials_${safeCompanyName}_${getCurrentDate()}.xlsx`);
    
//     await workbook.xlsx.write(res);
//     res.end();

//   } catch (error) {
//     console.error('Error exporting company-based materials data:', error);
//     res.status(500).json({
//       success: false,
//       message: error.message || 'Error exporting company materials data'
//     });
//   }
// };

// // Excel export function for materials
// const exportMaterialsToExcel = async (data, filename) => {
  
//   if (data.length === 0) {
//     console.log('WARNING: No materials data to export!');
//   }

//   const workbook = new ExcelJS.Workbook();
//   const worksheet = workbook.addWorksheet('Materials Report');

//   // Define columns based on your sample format
//   worksheet.columns = [
//     { header: 'CREATED DATE', key: 'created_date', width: 15 },
//     { header: 'MATERIAL', key: 'material', width: 15 },
//     { header: 'COMPANY_NAME', key: 'company_name', width: 30 },
//     { header: 'DESCRIPTION', key: 'description', width: 40 },
//     { header: 'BATCH NO', key: 'batch_no', width: 15 },
//     { header: 'EXPIRY DATE', key: 'expiry_date', width: 15 },
//     { header: 'MRP', key: 'mrp', width: 10 }
//   ];

//   // Style header row
//   worksheet.getRow(1).font = { bold: true };
//   worksheet.getRow(1).fill = {
//     type: 'pattern',
//     pattern: 'solid',
//     fgColor: { argb: 'FFE6E6FA' }
//   };

//   // Add data
//   data.forEach((item, index) => {
//     worksheet.addRow({
//       created_date: item.created_date,
//       material: item.material,
//       company_name: item.company_name,
//       description: item.description,
//       batch_no: item.batch_no,
//       expiry_date: item.expiry_date,
//       mrp: item.mrp || ''
//     });
//   });

//   return workbook;
// };

// // Optimized WHERE condition builder for better index usage
// function buildWhereConditions(filters) {
//   const { 
//     company_name, 
//     material, 
//     description, 
//     batch_no, 
//     expiry_date, 
//     search,
//     company_id 
//   } = filters;
  
//   let whereConditions = [];
//   let queryParams = [];

//   console.log("Building WHERE conditions with filters:", filters);

//   // Use indexed fields first for better performance
//   if (company_id && company_id.trim() !== '') {
//     whereConditions.push('mat.company_id = ?');
//     queryParams.push(company_id.trim());
//   }

//   // Company filter - use LIKE only when necessary
//   if (company_name && company_name.trim() !== '') {
//     if (company_name.includes('%')) {
//       whereConditions.push('comp.company_name LIKE ?');
//       queryParams.push(company_name.trim());
//     } else {
//       whereConditions.push('comp.company_name LIKE ?');
//       queryParams.push(`%${company_name.trim()}%`);
//     }
//   }

//   // Material filter - exact match preferred for indexed field
//   if (material && material.trim() !== '') {
//     if (/^\d+$/.test(material.trim())) {
//       whereConditions.push('mat.material = ?');
//       queryParams.push(material.trim());
//     } else {
//       whereConditions.push('mat.material LIKE ?');
//       queryParams.push(`%${material.trim()}%`);
//     }
//   }

//   // Description filter
//   if (description && description.trim() !== '') {
//     whereConditions.push('mat.description LIKE ?');
//     queryParams.push(`%${description.trim()}%`);
//   }

//   // Batch No filter - exact match preferred
//   if (batch_no && batch_no.trim() !== '') {
//     whereConditions.push('mat.batch_no LIKE ?');
//     queryParams.push(`%${batch_no.trim()}%`);
//   }

//   // Expiry Date filter
//   if (expiry_date && expiry_date.trim() !== '') {
//     whereConditions.push('mat.expiry_date = ?');
//     queryParams.push(expiry_date.trim());
//   }

//   // Optimized search - prioritize indexed fields
//   if (search && search.trim() !== '') {
//     const searchTerm = `%${search.trim()}%`;
//     // Check if search is a material number (exact match first)
//     if (/^\d+$/.test(search.trim())) {
//       whereConditions.push('(mat.material = ? OR comp.company_name LIKE ? OR mat.description LIKE ? OR mat.batch_no LIKE ?)');
//       queryParams.push(search.trim(), searchTerm, searchTerm, searchTerm);
//     } else {
//       whereConditions.push('(comp.company_name LIKE ? OR mat.description LIKE ? OR mat.batch_no LIKE ? OR mat.expiry_date LIKE ?)');
//       queryParams.push(searchTerm, searchTerm, searchTerm, searchTerm);
//     }
//   }

//   const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

//   console.log("Final WHERE clause:", whereClause);
//   console.log("Query parameters:", queryParams);

//   return { whereClause, queryParams };
// }

// // Optimized import for large datasets
// const materialsImport = async (req, res) => {
//   const connection = await pool.getConnection();
  
//   try {
//     await connection.beginTransaction();

//     const { company_id } = req.body;
    
//     if (!company_id) {
//       return res.status(400).json({
//         success: false,
//         message: "Company ID is required"
//       });
//     }

//     if (!req.file) {
//       return res.status(400).json({
//         success: false,
//         message: "Excel file is required"
//       });
//     }

//     // Verify company exists using indexed query
//     const companyCheckQuery = 'SELECT company_id FROM company_table WHERE company_id = ?';
//     const companyResult = await connection.query(companyCheckQuery, [company_id]);
    
//     if (companyResult[0].length === 0) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid company ID"
//       });
//     }

//     const workbook = new ExcelJS.Workbook();
//     await workbook.xlsx.load(req.file.buffer);
    
//     const worksheet = workbook.getWorksheet(1);
//     if (!worksheet) {
//       return res.status(400).json({
//         success: false,
//         message: "Excel file is empty or invalid"
//       });
//     }

//     const rows = [];
//     const errors = [];
//     const successRows = [];
//     const duplicateRows = [];

//     // Get headers and validate
//     const headerRow = worksheet.getRow(1);
//     const headers = headerRow.values;
    
//     const expectedHeaders = ['Prodcut Code', 'Material Description', 'Quantity', 'Batch', 'Expiry Date'];
//     const headerValidation = validateHeaders(headers, expectedHeaders);
    
//     if (!headerValidation.isValid) {
//       return res.status(400).json({
//         success: false,
//         message: `Invalid Excel format. Missing headers: ${headerValidation.missingHeaders.join(', ')}`
//       });
//     }

//     // Batch processing for large files
//     const batchSize = 1000; // Process 1000 rows at a time
//     let currentBatch = [];

//     // Process rows starting from row 2
//     for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
//       const row = worksheet.getRow(rowNumber);
      
//       // Skip empty rows
//       if (row.cellCount < 5 || !row.getCell(1).value) {
//         continue;
//       }

//       const productCode = String(row.getCell(1).value || '').trim();
//       const materialDescription = String(row.getCell(2).value || '').trim();
//       const quantity = row.getCell(3).value;
//       const batch = String(row.getCell(4).value || '').trim();
//       const expiryDate = row.getCell(5).value;

//       // Validate required fields
//       if (!productCode || !materialDescription || !batch || !expiryDate) {
//         errors.push({
//           row: rowNumber,
//           productCode,
//           message: "Missing required fields (Product Code, Material Description, Batch, or Expiry Date)"
//         });
//         continue;
//       }

//       // Validate product code (material)
//       if (!/^\d+$/.test(productCode)) {
//         errors.push({
//           row: rowNumber,
//           productCode,
//           message: "Product Code must contain only numbers"
//         });
//         continue;
//       }

//       // Validate quantity
//       if (quantity && (isNaN(quantity) || quantity < 0)) {
//         errors.push({
//           row: rowNumber,
//           productCode,
//           message: "Quantity must be a positive number"
//         });
//         continue;
//       }

//       // Validate and format expiry date
//       let formattedExpiryDate;
//       try {
//         formattedExpiryDate = formatExpiryDate(expiryDate);
//         if (!formattedExpiryDate) {
//           throw new Error('Invalid date format');
//         }
//       } catch (error) {
//         errors.push({
//           row: rowNumber,
//           productCode,
//           message: "Expiry Date must be in YYYY-MM-DD format or valid Excel date"
//         });
//         continue;
//       }

//       // Check for duplicates in current import
//       const isDuplicateInImport = currentBatch.some(existingRow => 
//         existingRow.productCode === productCode && 
//         existingRow.batch === batch
//       );

//       if (isDuplicateInImport) {
//         duplicateRows.push({
//           row: rowNumber,
//           productCode,
//           batch,
//           message: "Duplicate entry in Excel file"
//         });
//         continue;
//       }

//       // Add to current batch
//       currentBatch.push({
//         productCode,
//         materialDescription,
//         quantity,
//         batch,
//         formattedExpiryDate,
//         rowNumber
//       });

//       // Process batch when it reaches batchSize
//       if (currentBatch.length >= batchSize) {
//         await processImportBatch(
//           connection, 
//           company_id, 
//           currentBatch, 
//           successRows, 
//           errors, 
//           duplicateRows
//         );
//         currentBatch = []; // Reset batch
//       }
//     }

//     // Process remaining rows
//     if (currentBatch.length > 0) {
//       await processImportBatch(
//         connection, 
//         company_id, 
//         currentBatch, 
//         successRows, 
//         errors, 
//         duplicateRows
//       );
//     }

//     // If any errors found in validation, return without importing
//     if (errors.length > 0 || duplicateRows.length > 0) {
//       await connection.rollback();
      
//       return res.status(400).json({
//         success: false,
//         message: "Import failed due to validation errors",
//         errors: [...errors, ...duplicateRows],
//         summary: {
//           totalRows: worksheet.rowCount - 1,
//           errorRows: errors.length,
//           duplicateRows: duplicateRows.length,
//           validRows: successRows.length
//         }
//       });
//     }

//     // Commit transaction if all successful
//     await connection.commit();

//     res.json({
//       success: true,
//       message: "Materials imported successfully",
//       summary: {
//         totalRows: worksheet.rowCount - 1,
//         importedRows: successRows.length,
//         skippedRows: duplicateRows.length
//       },
//       importedData: successRows
//     });

//   } catch (error) {
//     await connection.rollback();
    
//     console.error('Error importing materials:', error);
//     res.status(500).json({
//       success: false,
//       message: error.message || 'Internal server error during import'
//     });
//   } finally {
//     connection.release();
//   }
// };

// // Process batch of rows for import
// async function processImportBatch(connection, company_id, batch, successRows, errors, duplicateRows) {
//   if (batch.length === 0) return;

//   const currentDate = new Date().toISOString().split('T')[0];
  
//   try {
//     // Check for duplicates in database using single query for the batch
//     const placeholders = batch.map(() => '(?, ?, ?)').join(',');
//     const duplicateCheckValues = batch.flatMap(row => [company_id, row.productCode, row.batch]);
    
//     const duplicateCheckQuery = `
//       SELECT material, batch_no 
//       FROM material_table 
//       WHERE (company_id, material, batch_no) IN (${placeholders})
//     `;
    
//     const duplicateResult = await connection.query(duplicateCheckQuery, duplicateCheckValues);
//     const existingDuplicates = new Set(
//       duplicateResult[0].map(row => `${row.material}_${row.batch_no}`)
//     );

//     // Filter out duplicates
//     const uniqueBatch = batch.filter(row => 
//       !existingDuplicates.has(`${row.productCode}_${row.batch}`)
//     );

//     // Add duplicates to error list
//     batch.forEach(row => {
//       if (existingDuplicates.has(`${row.productCode}_${row.batch}`)) {
//         duplicateRows.push({
//           row: row.rowNumber,
//           productCode: row.productCode,
//           batch: row.batch,
//           message: "Duplicate entry already exists in database"
//         });
//       }
//     });

//     // Insert unique rows using batch insert
//     if (uniqueBatch.length > 0) {
//       const insertPlaceholders = uniqueBatch.map(() => '(?, ?, ?, ?, ?, ?)').join(',');
//       const insertValues = uniqueBatch.flatMap(row => [
//         company_id,
//         row.productCode,
//         row.materialDescription,
//         row.batch,
//         row.formattedExpiryDate,
//         currentDate
//       ]);

//       const insertQuery = `
//         INSERT INTO material_table 
//         (company_id, material, description, batch_no, expiry_date, created_date) 
//         VALUES ${insertPlaceholders}
//       `;
      
//       await connection.query(insertQuery, insertValues);

//       // Add to success rows
//       uniqueBatch.forEach(row => {
//         successRows.push({
//           row: row.rowNumber,
//           productCode: row.productCode,
//           batch: row.batch,
//           message: "Successfully imported"
//         });
//       });
//     }

//   } catch (batchError) {
//     // If batch fails, add all rows in batch to errors
//     batch.forEach(row => {
//       errors.push({
//         row: row.rowNumber,
//         productCode: row.productCode,
//         message: `Batch insert error: ${batchError.message}`
//       });
//     });
//   }
// }

// // Helper function to validate Excel headers
// function validateHeaders(actualHeaders, expectedHeaders) {
//   const missingHeaders = [];
//   const actualHeadersArray = Array.isArray(actualHeaders) ? 
//     actualHeaders.map(h => String(h || '').trim()).filter(h => h) : [];

//   for (const expectedHeader of expectedHeaders) {
//     if (!actualHeadersArray.some(actual => 
//       actual.toLowerCase().includes(expectedHeader.toLowerCase()))) {
//       missingHeaders.push(expectedHeader);
//     }
//   }

//   return {
//     isValid: missingHeaders.length === 0,
//     missingHeaders
//   };
// }

// // Helper function to format expiry date
// function formatExpiryDate(dateValue) {
//   if (!dateValue) return null;

//   try {
//     let date;
    
//     // Handle Excel serial date numbers
//     if (typeof dateValue === 'number') {
//       date = ExcelJS.DateTime.fromExcelDate(dateValue);
//     } 
//     // Handle string dates
//     else if (typeof dateValue === 'string') {
//       // Try different date formats
//       const formats = [
//         /^\d{4}-\d{2}-\d{2}$/, // YYYY-MM-DD
//         /^\d{2}-\d{2}-\d{4}$/, // DD-MM-YYYY
//         /^\d{2}\/\d{2}\/\d{4}$/ // DD/MM/YYYY
//       ];
      
//       for (const format of formats) {
//         if (dateValue.match(format)) {
//           date = new Date(dateValue);
//           break;
//         }
//       }
      
//       if (!date) {
//         date = new Date(dateValue);
//       }
//     } 
//     // Handle Date objects
//     else if (dateValue instanceof Date) {
//       date = dateValue;
//     }
    
//     if (!date || isNaN(date.getTime())) {
//       return null;
//     }
    
//     // Format as YYYY-MM-DD
//     const year = date.getFullYear();
//     const month = String(date.getMonth() + 1).padStart(2, '0');
//     const day = String(date.getDate()).padStart(2, '0');
    
//     return `${year}-${month}-${day}`;
    
//   } catch (error) {
//     console.error('Date formatting error:', error);
//     return null;
//   }
// }

// // Helper function to format dates
// function formatDateDDMMYYYY(dateString) {
//   if (!dateString) return null;
  
//   try {
//     if (typeof dateString === 'string' && dateString.match(/^\d{2}-\d{2}-\d{4}$/)) {
//       return dateString;
//     }
    
//     const date = new Date(dateString);
//     if (isNaN(date.getTime())) {
//       return dateString;
//     }
    
//     const day = String(date.getDate()).padStart(2, '0');
//     const month = String(date.getMonth() + 1).padStart(2, '0');
//     const year = date.getFullYear();
    
//     return `${day}-${month}-${year}`;
//   } catch (error) {
//     return dateString;
//   }
// }

// // Helper function to get current date for filenames
// function getCurrentDate() {
//   return new Date().toISOString().split('T')[0];
// }

// module.exports = {
//   getMaterialsData: getMaterialsDataAPI,
//   exportAll,
//   companyBasedExport,
//   materialsImport
// };


const pool = require("../../config/db");
const ExcelJS = require('exceljs');

const getMaterialsData = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const search = (req.query.search || '').trim();
    
    const offset = (page - 1) * limit;

    let dataQuery = `
      SELECT 
        mt.no_of_data,
        mt.company_id,
        mt.material,
        mt.description,
        mt.batch_no,
        mt.expiry_date,
        mt.created_date,
        ct.company_name
      FROM material_table mt
      INNER JOIN company_table ct ON mt.company_id = ct.company_id
    `;

    let countQuery = `
      SELECT COUNT(*) as total
      FROM material_table mt
      INNER JOIN company_table ct ON mt.company_id = ct.company_id
    `;

    const queryParams = [];

    if (search) {
      const [companyResults] = await pool.execute(
        `SELECT company_id FROM company_table WHERE company_name LIKE ?`,
        [`%${search}%`]
      );

      if (companyResults.length > 0) {
        const companyIds = companyResults.map(row => row.company_id);
        const placeholders = companyIds.map(() => '?').join(',');
        
        dataQuery += ` WHERE mt.company_id IN (${placeholders})`;
        countQuery += ` WHERE mt.company_id IN (${placeholders})`;
        queryParams.push(...companyIds);
      } else {
        dataQuery += ` WHERE (mt.material LIKE ? OR mt.description LIKE ? OR mt.batch_no LIKE ?)`;
        countQuery += ` WHERE (mt.material LIKE ? OR mt.description LIKE ? OR mt.batch_no LIKE ?)`;
        
        const searchPattern = `%${search}%`;
        queryParams.push(searchPattern, searchPattern, searchPattern);
      }
    }

    dataQuery += ` ORDER BY mt.no_of_data DESC LIMIT ? OFFSET ?`;

    const [countResult] = await pool.execute(countQuery, queryParams);
    const totalRecords = countResult[0].total;
    const totalPages = Math.ceil(totalRecords / limit);

    let rows = [];
    if (totalRecords > 0) {
      const [dataResult] = await pool.execute(dataQuery, [
        ...queryParams,
        limit.toString(),
        offset.toString()
      ]);
      rows = dataResult;
    }

    res.json({
      success: true,
      data: rows,
      totalPages,
      totalRecords,
      currentPage: page
    });

  } catch (error) {
    console.error('Error fetching materials:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch materials data'
    });
  }
};

// SEARCH EXPORT FUNCTION
const searchExport = async (req, res) => {
  try {
    const search = (req.query.search || '').trim();
    console.log("Hello world: ",search);
    
    let query = `
      SELECT 
        mt.created_date as "CREATED DATE",
        mt.material as "MATERIAL",
        ct.company_name as "COMPANY_NAME",
        mt.description as "DESCRIPTION",
        mt.batch_no as "BATCH NO",
        mt.expiry_date as "EXPIRY DATE"
      FROM material_table mt
      INNER JOIN company_table ct ON mt.company_id = ct.company_id
    `;

    const queryParams = [];

    if (search) {
      const [companyResults] = await pool.execute(
        `SELECT company_id FROM company_table WHERE company_name LIKE ?`,
        [`%${search}%`]
      );

      if (companyResults.length > 0) {
        const companyIds = companyResults.map(row => row.company_id);
        const placeholders = companyIds.map(() => '?').join(',');
        
        query += ` WHERE mt.company_id IN (${placeholders})`;
        queryParams.push(...companyIds);
      } else {
        query += ` WHERE (mt.material LIKE ? OR mt.description LIKE ? OR mt.batch_no LIKE ?)`;
        const searchPattern = `%${search}%`;
        queryParams.push(searchPattern, searchPattern, searchPattern);
      }
    }

    query += ` ORDER BY mt.no_of_data DESC`;

    // Execute query
    const [rows] = await pool.execute(query, queryParams);

    // Create Excel workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Search Results');

    // Define columns based on your format
    worksheet.columns = [
      { header: 'CREATED DATE', key: 'CREATED DATE', width: 15 },
      { header: 'MATERIAL', key: 'MATERIAL', width: 15 },
      { header: 'COMPANY_NAME', key: 'COMPANY_NAME', width: 30 },
      { header: 'DESCRIPTION', key: 'DESCRIPTION', width: 40 },
      { header: 'BATCH NO', key: 'BATCH NO', width: 15 },
      { header: 'EXPIRY DATE', key: 'EXPIRY DATE', width: 15 }
    ];

    // Add data rows
    worksheet.addRows(rows);

    // Style the header row
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE6E6FA' }
    };

    // Set response headers for file download
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="Materials-${search || 'all'}-${new Date().toISOString().split('T')[0]}.xlsx"`);

    // Write workbook to response
    await workbook.xlsx.write(res);
    res.end();

  } catch (error) {
    console.error('Error exporting search results:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export search results'
    });
  }
};

// EXPORT ALL FUNCTION
const exportAll = async (req, res) => {
  try {
    let query = `
      SELECT 
        mt.created_date as "CREATED DATE",
        mt.material as "MATERIAL",
        ct.company_name as "COMPANY_NAME",
        mt.description as "DESCRIPTION",
        mt.batch_no as "BATCH NO",
        mt.expiry_date as "EXPIRY DATE"
      FROM material_table mt
      INNER JOIN company_table ct ON mt.company_id = ct.company_id
      ORDER BY mt.no_of_data DESC
    `;


    // Execute query
    const [rows] = await pool.execute(query);


    // Create Excel workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('All Materials');

    // Define columns based on your format
    worksheet.columns = [
      { header: 'CREATED DATE', key: 'CREATED DATE', width: 15 },
      { header: 'MATERIAL', key: 'MATERIAL', width: 15 },
      { header: 'COMPANY_NAME', key: 'COMPANY_NAME', width: 30 },
      { header: 'DESCRIPTION', key: 'DESCRIPTION', width: 40 },
      { header: 'BATCH NO', key: 'BATCH NO', width: 15 },
      { header: 'EXPIRY DATE', key: 'EXPIRY DATE', width: 15 }
    ];

    // Add data rows in chunks to handle large datasets
    if (rows.length > 0) {
      worksheet.addRows(rows);
    }

    // Style the header row
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE6E6FA' }
    };

    // Auto-fit columns for better readability
    worksheet.columns.forEach(column => {
      let maxLength = 0;
      column.eachCell({ includeEmpty: true }, cell => {
        const columnLength = cell.value ? cell.value.toString().length : 10;
        if (columnLength > maxLength) {
          maxLength = columnLength;
        }
      });
      column.width = Math.min(Math.max(maxLength + 2, 10), 50);
    });

    // Set response headers for file download
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="All-Materials-${new Date().toISOString().split('T')[0]}.xlsx"`);

    // Write workbook to response
    await workbook.xlsx.write(res);
    res.end();


  } catch (error) {
    console.error('Error exporting all materials:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export all materials data'
    });
  }
};

const materialsImport = async (req, res) => {
  
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded'
      });
    }

    const { companyName } = req.body; // Get companyId from request body
    console.log("CompNNNNN: ",companyName);
    
    if (!companyName) {
      return res.status(400).json({
        success: false,
        message: 'Company ID is required'
      });
    }

    console.log(`📤 Importing materials for company: ${companyName}`);

    // Verify company exists
    const [companyResults] = await pool.execute(
      `SELECT company_id, company_name FROM company_table WHERE company_name = ?`,
      [companyName]
    );

    if (companyResults.length === 0) {
      return res.status(400).json({ 
        success: false,
        message: 'Company not found'
      });
    }

    const companyId= companyResults[0].company_id;
    console.log(`🏢 Company found: ${companyId}`);

    // Read Excel file
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(req.file.buffer);

    const worksheet = workbook.getWorksheet(1); // Get first worksheet
    if (!worksheet) {
      return res.status(400).json({
        success: false,
        message: 'No worksheet found in the Excel file'
      });
    }

    // Parse Excel data
    const materials = [];
    let skippedRows = 0;
    const errors = [];
    const existingMaterials = []; // Track existing materials

    // Start from row 2 (assuming row 1 is header)
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return; // Skip header row

      const cells = row.values;
      
      // Map columns based on your Excel format
      const productCode = cells[1]; // Column A - Product Code
      const materialDescription = cells[2]; // Column B - Material Description
      const quantity = cells[3]; // Column C - Quantity (not used in DB)
      const batchNo = cells[4]; // Column D - Batch
      const expiryDate = cells[5]; // Column E - Expiry Date

      // Validate required fields
      if (!productCode || !materialDescription || !batchNo || !expiryDate) {
        skippedRows++;
        errors.push(`Row ${rowNumber}: Missing required fields (Product Code, Material Description, Batch, or Expiry Date)`);
        return;
      }

      // ✅ Convert expiry date to yyyy-mm-dd format
      let formattedExpiryDate;
      try {
        formattedExpiryDate = convertToYYYYMMDD(expiryDate);
        if (!formattedExpiryDate) {
          throw new Error('Invalid date format');
        }
      } catch (dateError) {
        skippedRows++;
        errors.push(`Row ${rowNumber}: Invalid expiry date format - "${expiryDate}". Expected formats: DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD`);
        return;
      }

      // ✅ Current date in yyyy-mm-dd format
      const currentDate = new Date().toISOString().split('T')[0]; // yyyy-mm-dd

      materials.push({
        company_id: companyId,
        material: productCode.toString().trim(),
        description: materialDescription.toString().trim(),
        batch_no: batchNo.toString().trim(),
        expiry_date: formattedExpiryDate, // yyyy-mm-dd
        created_date: currentDate, // yyyy-mm-dd
        rowNumber: rowNumber
      });
    });

    if (materials.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid data found in the Excel file'
      });
    }

    console.log(`📊 Found ${materials.length} valid records to check`);

    // ✅ CHECK FOR EXISTING MATERIALS BEFORE INSERTION
    for (const material of materials) {
      try {
        // Check for exact match (company_id, material, batch_no)
        const [existing] = await pool.execute(
          `SELECT no_of_data, material, batch_no, description 
           FROM material_table 
           WHERE company_id = ? AND material = ? AND batch_no = ?`,
          [material.company_id, material.material, material.batch_no]
        );

        if (existing.length > 0) {
          const existingMaterial = existing[0];
          existingMaterials.push({
            rowNumber: material.rowNumber,
            material: material.material,
            batch_no: material.batch_no,
            description: material.description,
            existing_description: existingMaterial.description
          });
        }
      } catch (dbError) {
        console.error(`Error checking row ${material.rowNumber}:`, dbError);
        errors.push(`Row ${rowNumber}: Check error - ${dbError.message}`);
      }
    }

    // ✅ THROW ERROR IF ANY EXISTING MATERIALS FOUND
    if (existingMaterials.length > 0) {
      const errorMessages = existingMaterials.map(em => 
        `Row ${em.rowNumber}: Material "${em.material}" with Batch "${em.batch_no}" already exists`
      );

      return res.status(409).json({ // 409 Conflict
        success: false,
        message: 'Import failed - Some materials already exist',
        errorType: 'DUPLICATE_MATERIALS',
        duplicates: existingMaterials,
        errors: errorMessages,
        summary: {
          totalRecords: materials.length,
          duplicatesFound: existingMaterials.length,
          canProceed: false
        }
      });
    }

    // ✅ PROCEED WITH INSERTION ONLY IF NO DUPLICATES
    let insertedCount = 0;
    const insertionErrors = [];

    for (const material of materials) {
      try {
        // Insert new record with yyyy-mm-dd dates
        await pool.execute(
          `INSERT INTO material_table 
           (company_id, material, description, batch_no, expiry_date, created_date) 
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            material.company_id,
            material.material,
            material.description,
            material.batch_no,
            material.expiry_date, // yyyy-mm-dd
            material.created_date // yyyy-mm-dd
          ]
        );
        insertedCount++;
        console.log(`✅ Inserted: ${material.material} - ${material.batch_no} - Expiry: ${material.expiry_date}`);
      } catch (dbError) {
        console.error(`Error inserting row ${material.rowNumber}:`, dbError);
        insertionErrors.push(`Row ${material.rowNumber}: Insertion error - ${dbError.message}`);
      }
    }

    // Response summary
    const response = {
      success: true,
      message: 'Materials imported successfully',
      summary: {
        totalRecords: materials.length,
        inserted: insertedCount,
        skipped: skippedRows,
        insertionErrors: insertionErrors.length,
        duplicatesChecked: materials.length,
        duplicatesFound: 0 // Since we blocked insertion if any duplicates
      },
      company: {
        id: companyId,
        name: companyName
      },
      dateFormat: 'All dates stored in YYYY-MM-DD format'
    };

    if (insertionErrors.length > 0) {
      response.insertionErrors = insertionErrors.slice(0, 10);
    }

    if (errors.length > 0) {
      response.validationErrors = errors.slice(0, 10);
    }

    console.log('✅ Import completed:', response.summary);

    res.json(response);

  } catch (error) {
    console.error('Error importing materials:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to import materials',
      error: error.message
    });
  }
};

// ✅ HELPER FUNCTION TO CONVERT ANY DATE FORMAT TO YYYY-MM-DD
const convertToYYYYMMDD = (dateValue) => {
  if (!dateValue) return null;

  let dateObj;

  // If it's already a Date object
  if (dateValue instanceof Date) {
    dateObj = dateValue;
  }
  // If it's a string, parse it
  else if (typeof dateValue === 'string') {
    const trimmedDate = dateValue.toString().trim();
    
    // Try different date formats
    // DD-MM-YYYY or DD/MM/YYYY
    const ddMMyyyy = trimmedDate.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (ddMMyyyy) {
      const day = ddMMyyyy[1].padStart(2, '0');
      const month = ddMMyyyy[2].padStart(2, '0');
      const year = ddMMyyyy[3];
      dateObj = new Date(`${year}-${month}-${day}`);
    }
    // YYYY-MM-DD
    else if (trimmedDate.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/)) {
      dateObj = new Date(trimmedDate.replace(/\//g, '-'));
    }
    // MM-DD-YYYY or MM/DD/YYYY (American format)
    else if (trimmedDate.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/)) {
      const parts = trimmedDate.split(/[-/]/);
      dateObj = new Date(`${parts[2]}-${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}`);
    }
    // Excel serial number
    else if (!isNaN(dateValue)) {
      // Excel dates are numbers where 1 = Jan 1, 1900
      const excelDate = parseInt(dateValue);
      dateObj = new Date((excelDate - 25569) * 86400 * 1000); // Convert Excel serial to JS Date
    }
    else {
      // Try native Date parsing as fallback
      dateObj = new Date(trimmedDate);
    }
  }
  // If it's a number (Excel serial date)
  else if (typeof dateValue === 'number') {
    // Convert Excel serial date to JS Date (Windows version)
    dateObj = new Date((dateValue - 25569) * 86400 * 1000);
  }
  else {
    throw new Error(`Unsupported date format: ${dateValue}`);
  }

  // Validate the date
  if (isNaN(dateObj.getTime())) {
    throw new Error(`Invalid date: ${dateValue}`);
  }

  // Format to YYYY-MM-DD
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};
module.exports = {
  getMaterialsData,
  searchExport,
  exportAll,
  materialsImport
};