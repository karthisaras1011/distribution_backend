const { validationResult } = require("express-validator");
const pool = require("../../config/db");
const { v4: uuid } = require('uuid')
const AddRoutingController = async (req, res) => {
    try {
        const { data } = req.body
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: "Internal Error ", err: errors.array(), success: false });
        }
 
        console.log(data, 'jkhkh');
        const cleanName = data.route_name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
        const routing_id = `${cleanName.substring(0, 3)}_${uuid().split('-')[0].toUpperCase()}`;
        const routing_days = JSON.stringify(data.routing_days);
        const routing_query = `insert into routing_table (routing_id,route_name,routing_days) values (?,?,?)`
        const values = [routing_id, data.route_name, routing_days]
        const [add_routing] = await pool.query(routing_query, values)
 
        console.log(add_routing, 'jhj');
 
        res.status(200).send({ message: "Route created successfully", success: true, data: add_routing })
    } catch (error) {
        console.log(error);
 
        res.status(500).send({ message: "Internal Error ", success: false, err: error })
    }
}
const GetRoutingController = async (req, res) => {
    try {
 
        const routing_query = `select * from routing_table where status= ?`
        const values = [true]
        const [add_routing] = await pool.query(routing_query, values)
        res.status(200).send({ message: "Route fetched successfully", success: true, data: add_routing })
    } catch (error) {
        console.log(error);
        res.status(500).send({ message: "Internal Error ", success: false, err: error })
    }
}
 
const EditRoutingController = async (req, res) => {
    try {
        const { data } = req.body
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: "Internal Error ", err: errors.array(), success: false });
        }
        const { routing_id, ...updated_column } = data
        Object.keys(updated_column).forEach(key => {
            if (Array.isArray(updated_column[key])) {
                updated_column[key] = JSON.stringify(updated_column[key]);
            }
        });
        const column = Object.keys(updated_column).map((key) => `${key} =?`).join(',')
        const value = Object.values(updated_column);
        value.push(routing_id)
        const updateRoutingQuery = `update routing_table set ${column} where routing_id= ?`
        const [add_routing] = await pool.query(updateRoutingQuery, value)
        if (add_routing.affectedRows === 1) {
            return res.status(200).send({ message: "Route Update successfully", success: true, data: add_routing })
        } else {
            return res.status(200).send({ message: "Route Update failed", success: false, data: add_routing })
        }
    } catch (error) {
        res.status(500).send({ message: "Internal Error ", success: false, err: error })
    }
}
 
const DeleteRoutingController = async (req, res) => {
    try {
        const { data } = req.body
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: "Internal Error ", err: errors.array(), success: false });
        }
        const updateRoutingQuery = `update routing_table set status=? where routing_id= ?`
        const value = [false, data.routing_id]
        const [add_routing] = await pool.query(updateRoutingQuery, value)
        if (add_routing.affectedRows === 1) {
            return res.status(200).send({ message: "Route delete successfully", success: true, data: add_routing })
        } else {
            return res.status(200).send({ message: "Route delete failed", success: false, data: add_routing })
        }
    } catch (error) {
        res.status(500).send({ message: "Internal Error ", success: false, err: error })
    }
}
 
module.exports = {
    AddRoutingController,
    GetRoutingController,
    EditRoutingController,
    DeleteRoutingController
};