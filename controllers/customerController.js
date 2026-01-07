const db = require('../config/db');

// Get all customers (not deleted)
exports.getAllCustomers = async (req, res) => {
    try {
        const [customers] = await db.query(
            'SELECT * FROM customers WHERE is_deleted = 0 ORDER BY id DESC'
        );
        res.json(customers);
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// Create customer
exports.createCustomer = async (req, res) => {
    try {
        const { customer_name, contact, address } = req.body;

        // Generate customer_id (CT-001, CT-002, etc.)
        const [lastCustomer] = await db.query(
            'SELECT customer_id FROM customers ORDER BY id DESC LIMIT 1'
        );

        let newCustomerId = 'CT-001';
        if (lastCustomer.length > 0) {
            const lastId = parseInt(lastCustomer[0].customer_id.split('-')[1]);
            newCustomerId = `CT-${String(lastId + 1).padStart(3, '0')}`;
        }

        const [result] = await db.query(
            'INSERT INTO customers (customer_id, customer_name, contact, address) VALUES (?, ?, ?, ?)',
            [newCustomerId, customer_name, contact, address]
        );

        res.status(201).json({
            message: 'Customer created successfully',
            id: result.insertId,
            customer_id: newCustomerId
        });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// Update customer
exports.updateCustomer = async (req, res) => {
    try {
        const { id } = req.params;
        const { customer_name, contact, address } = req.body;

        await db.query(
            'UPDATE customers SET customer_name = ?, contact = ?, address = ? WHERE id = ?',
            [customer_name, contact, address, id]
        );

        res.json({ message: 'Customer updated successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// Soft delete customer
exports.deleteCustomer = async (req, res) => {
    try {
        const { id } = req.params;

        await db.query(
            'UPDATE customers SET is_deleted = 1 WHERE id = ?',
            [id]
        );

        res.json({ message: 'Customer deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};