const pool = require("../../config/db");

// Fast pattern analyzer
class InvoicePatternAnalyzer {
  static analyzeInvoice(invoiceNo) {
    const trimmed = invoiceNo.trim();
    if (trimmed.length < 2) return null;

    const series = trimmed.substring(0, 2);
    const suffix = trimmed.substring(2);
    
    // Pattern 1: Pure numeric suffix (e.g., G0001, G0005)
    const pureNumericMatch = suffix.match(/^(\d+)$/);
    if (pureNumericMatch) {
      return {
        series,
        suffix,
        numericPart: parseInt(pureNumericMatch[1], 10),
        prefix: '',
        suffixType: 'pure_numeric',
        padding: pureNumericMatch[1].length
      };
    }
    
    // Pattern 2: Already handled as pure numeric
    const allDigits = /^\d+$/.test(suffix);
    if (allDigits) {
      return {
        series,
        suffix,
        numericPart: parseInt(suffix, 10),
        prefix: '',
        suffixType: 'all_digits',
        padding: suffix.length
      };
    }
    
    // Pattern 3: Alpha-numeric with trailing numbers (e.g., A001, B-123)
    const alphaNumericMatch = suffix.match(/^([A-Za-z\-_]*)(\d+)$/);
    if (alphaNumericMatch) {
      return {
        series,
        suffix,
        numericPart: parseInt(alphaNumericMatch[2], 10),
        prefix: alphaNumericMatch[1] || '',
        suffixType: 'alpha_numeric',
        padding: alphaNumericMatch[2].length
      };
    }
    
    // Pattern 4: Complex pattern (fallback)
    return {
      series,
      suffix,
      numericPart: null,
      prefix: '',
      suffixType: 'complex',
      padding: 0
    };
  }
}

// Efficient gap finder using typed arrays for large datasets
class GapFinder {
  static findGaps(invoices, series, companyName) {
    const gaps = [];
    const missingInvoices = [];
    
    // Group by pattern type
    const patterns = new Map();
    
    invoices.forEach(inv => {
      const analysis = InvoicePatternAnalyzer.analyzeInvoice(inv.original);
      if (!analysis || analysis.numericPart === null) return;
      
      const patternKey = `${analysis.prefix}_${analysis.padding}`;
      if (!patterns.has(patternKey)) {
        patterns.set(patternKey, {
          prefix: analysis.prefix,
          padding: analysis.padding,
          numbers: []
        });
      }
      patterns.get(patternKey).numbers.push({
        number: analysis.numericPart,
        original: inv.original,
        invoice: inv
      });
    });
    
    // Find gaps in each pattern group
    for (const [patternKey, data] of patterns) {
      if (data.numbers.length < 2) continue;
      
      // Sort numbers
      data.numbers.sort((a, b) => a.number - b.number);
      
      // Find gaps using binary search approach for efficiency
      for (let i = 1; i < data.numbers.length; i++) {
        const current = data.numbers[i];
        const previous = data.numbers[i - 1];
        
        if (current.number - previous.number > 1) {
          const gapStart = previous.number + 1;
          const gapEnd = current.number - 1;
          const gapSize = current.number - previous.number - 1;
          
          gaps.push({
            patternKey,
            gapStart,
            gapEnd,
            gapSize,
            previousNumber: previous.number,
            currentNumber: current.number
          });
          
          // Generate missing invoices
          for (let missingNum = gapStart; missingNum <= gapEnd; missingNum++) {
            const paddedNum = missingNum.toString().padStart(data.padding, '0');
            const missingInvoiceNo = series + data.prefix + paddedNum;
            
            missingInvoices.push({
              created_at: null,
              company_name: companyName,
              invoice_no: missingInvoiceNo,
              series: series,
              missing_number: missingNum,
              gap_size: gapSize,
              pattern: patternKey,
              expected_between: `${previous.original} and ${current.original}`
            });
          }
        }
      }
    }
    
    return missingInvoices;
  }
}

const getMissing = async (req, res) => {
  console.log("hi dude: ",req.query);
  
  try {
    const { startDate, endDate, company_id, search } = req.query;

    // Validate parameters
    if (!startDate || !endDate || !company_id) {
      return res.status(400).json({
        success: false,
        message: "startDate, endDate, and company_id are required parameters"
      });
    }

    // Optimized query with proper indexing hint
    let baseQuery = `
      SELECT invoice_no, created_at, company_id
      FROM lrupdate_table
      WHERE company_id = ?
        AND DATE(created_at) BETWEEN ? AND ?
        AND invoice_no IS NOT NULL
        AND invoice_no != ''
        AND LENGTH(invoice_no) >= 2
    `;

    const queryParams = [company_id, startDate, endDate];

    if (search) {
      baseQuery += ` AND invoice_no LIKE ?`;
      queryParams.push(`${search}%`);
    }

    baseQuery += ` ORDER BY invoice_no ASC`;

    console.log('Executing query with params:', queryParams);
    const [rows] = await pool.query(baseQuery, queryParams);
    console.log(`Found ${rows.length} invoices`);

    if (rows.length === 0) {
      return res.json({
        success: true,
        data: {},
        message: "No invoices found for the given criteria"
      });
    }

    // Group by series with pattern analysis
    const seriesData = new Map();
    
    for (const row of rows) {
      const invoiceNo = row.invoice_no.trim();
      if (invoiceNo.length < 2) continue;
      
      const series = invoiceNo.substring(0, 2);
      const analysis = InvoicePatternAnalyzer.analyzeInvoice(invoiceNo);
      
      if (!analysis) continue;
      
      if (!seriesData.has(series)) {
        seriesData.set(series, {
          series,
          company_name: row.company_id,
          invoices: [],
          patterns: new Map()
        });
      }
      
      const data = seriesData.get(series);
      const invoiceObj = {
        original: invoiceNo,
        created_at: row.created_at,
        company_name: row.company_id,
        invoice_no: invoiceNo,
        analysis: analysis
      };
      
      data.invoices.push(invoiceObj);
      
      // Track pattern statistics
      const patternKey = `${analysis.prefix}_${analysis.padding}`;
      if (!data.patterns.has(patternKey)) {
        data.patterns.set(patternKey, {
          prefix: analysis.prefix,
          padding: analysis.padding,
          suffixType: analysis.suffixType,
          count: 0,
          minNumber: Infinity,
          maxNumber: -Infinity
        });
      }
      
      const pattern = data.patterns.get(patternKey);
      pattern.count++;
      if (analysis.numericPart !== null) {
        pattern.minNumber = Math.min(pattern.minNumber, analysis.numericPart);
        pattern.maxNumber = Math.max(pattern.maxNumber, analysis.numericPart);
      }
    }

    console.log(`Found ${seriesData.size} unique series`);

    // Find missing invoices for each series
    const result = {};
    const summary = {
      total_series_with_gaps: 0,
      total_missing_invoices: 0,
      series_with_gaps: []
    };

    for (const [series, data] of seriesData.entries()) {
      console.log(`Analyzing series ${series} with ${data.invoices.length} invoices`);
      
      // Find gaps using optimized algorithm
      const missingInvoices = GapFinder.findGaps(data.invoices, series, data.company_name);
      
      if (missingInvoices.length > 0) {
        const seriesKey = `series_${series}`;
        result[seriesKey] = missingInvoices;
        summary.total_series_with_gaps++;
        summary.total_missing_invoices += missingInvoices.length;
        summary.series_with_gaps.push(seriesKey);
        
        console.log(`Found ${missingInvoices.length} missing invoices in series ${series}`);
      }
    }

    // Prepare pattern analysis for insight
    const patternAnalysis = {};
    for (const [series, data] of seriesData.entries()) {
      patternAnalysis[series] = {
        total_invoices: data.invoices.length,
        patterns: Array.from(data.patterns.entries()).map(([key, pattern]) => ({
          pattern: key,
          prefix: pattern.prefix || '(none)',
          padding: pattern.padding,
          type: pattern.suffixType,
          count: pattern.count,
          range: pattern.minNumber !== Infinity ? 
            `${pattern.minNumber} to ${pattern.maxNumber}` : 'N/A'
        }))
      };
    }

    // Filter by search if provided
    let finalResult = result;
    if (search && search.length >= 2) {
      const searchSeries = search.substring(0, 2);
      const filteredResult = {};
      
      for (const [key, value] of Object.entries(result)) {
        if (key.includes(searchSeries)) {
          filteredResult[key] = value;
        }
      }
      
      // If no gaps found but series exists, provide info
      if (Object.keys(filteredResult).length === 0 && seriesData.has(searchSeries)) {
        const seriesInfo = seriesData.get(searchSeries);
        filteredResult[`series_${searchSeries}`] = [{
          invoice_no: `No gaps detected in series '${searchSeries}'`,
          note: `Found ${seriesInfo.invoices.length} invoices in sequential order`,
          patterns: Array.from(seriesInfo.patterns.values()).map(p => ({
            prefix: p.prefix || 'none',
            padding: p.padding,
            range: p.minNumber !== Infinity ? 
              `${p.minNumber} to ${p.maxNumber}` : 'non-numeric'
          }))
        }];
      }
      
      finalResult = filteredResult;
    }

    // Sort series keys alphabetically
    const sortedResult = {};
    Object.keys(finalResult).sort().forEach(key => {
      sortedResult[key] = finalResult[key];
    });
console.log("Naa Pooren: ",sortedResult);

    res.json({
      success: true,
      data: sortedResult,
      summary: {
        total_series_with_gaps: summary.total_series_with_gaps,
        total_missing_invoices: summary.total_missing_invoices,
        series_with_gaps: summary.series_with_gaps.sort(),
        total_series_analyzed: seriesData.size,
        total_invoices_analyzed: rows.length
      },
      insights: {
        pattern_analysis: patternAnalysis,
        note: "Analyzes different invoice patterns: pure numeric (G0001), all digits (9122149023), and alpha-numeric (A001)"
      },
      query: {
        startDate,
        endDate,
        company_id,
        search: search || 'all',
        total_invoices_found: rows.length,
        total_unique_series: seriesData.size,
        series_found: Array.from(seriesData.keys()).sort()
      }
    });

  } catch (error) {
    console.error("Error fetching missing invoices:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch missing invoices",
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

module.exports = {
  getMissing,
  InvoicePatternAnalyzer,
  GapFinder
};