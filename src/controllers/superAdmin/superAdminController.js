const pool = require("../../config/db");
 
const dashBoardCompany = async (req, res) => {
    try {
        const company_query = `
        select
        company_email,company_mobile,company_name,
        company_status,delete_status,product_type,product_type
        from company_table `
        const [get_companydetails] = await pool.query(company_query)
 
        // console.log(get_companydetails, 'jhj');
 
        res.status(200).send({ message: "Fetched successfully", success: true, data: get_companydetails })
    } catch (error) {
        res.status(500).send({ message: "Internal Error ", success: false, err: error })
    }
}
const dashBoardCustomer = async (req, res) => {
    try {
        const customer_query = `
        select
        customer_name,customer_city,customer_status,
        delete_status,purchase_product_type
        from customer_table `
        const [get_customer] = await pool.query(customer_query)
 
        // console.log(get_customer, 'jhj');
 
        res.status(200).send({ message: "Fetched successfully", success: true, data: get_customer })
    } catch (error) {
        res.status(500).send({ message: "Internal Error ", success: false, err: error })
    }
}
 
const dashBoardSales = async (req, res) => {
    console.log("Hi dude: ");
    
    try {
        const sales_query = `
        SELECT 
            ct.company_name,
            lt.transport_name,
            lt.status,
            lt.invoice_date,
            lt.invoice_value,
            lt.created_date
        FROM lrupdate_table lt
        LEFT JOIN company_table ct ON lt.company_id = ct.company_id
        ORDER BY lt.created_date DESC`;

        const [get_sales] = await pool.query(sales_query);
 
        console.log(get_sales, ' : sales vanthuchu');
 
        res.status(200).send({ 
            message: "Fetched successfully", 
            success: true, 
            data: get_sales 
        });
    } catch (error) {
        console.error("Database error:", error);
        res.status(500).send({ 
            message: "Internal Error", 
            success: false, 
            error: error.message 
        });
    }
};
const dashBoardRecentYearsSales = async (req, res) => {
    try {
        const sales_query = `SELECT
    DATE_FORMAT(invoice_date, '%Y-%m') AS month,
    COUNT(*) AS invoice_count,
    SUM(invoice_value) AS total_invoice_value
FROM lrupdate_table
WHERE invoice_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
GROUP BY DATE_FORMAT(invoice_date, '%Y-%m')
ORDER BY month DESC;
 `
        const [get_sales] = await pool.query(sales_query)
 
        // console.log(get_sales, 'jhj');
 
        res.status(200).send({ message: "Fetched successfully", success: true, data: get_sales })
    } catch (error) {
        res.status(500).send({ message: "Internal Error ", success: false, err: error })
    }
}
 
const dashCompanySales = async (req, res) => {
    try {
        const { data } = req.body
        const sales_query = `
        select
        company_name,transport_name,status,
        invoice_date,invoice_value,created_date
        from lrupdate_table where company_name = ?`
        const [get_sales] = await pool.query(sales_query, [data])
        // console.log(get_sales, 'jhj');
 
        res.status(200).send({ message: "Fetched successfully", success: true, data: get_sales })
    } catch (error) {
        res.status(500).send({ message: "Internal Error ", success: false, err: error })
    }
}
 
 
module.exports = {
    dashBoardRecentYearsSales,
    dashBoardCompany,
    dashBoardCustomer,
    dashBoardSales,
    dashCompanySales
};
 