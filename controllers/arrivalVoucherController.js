const db = require('../config/db');

// Get all arrival vouchers
exports.getAllVouchers = async (req, res) => {
    try {
        const [vouchers] = await db.query(`
            SELECT 
                av.*,
                c.customer_name as party_name,
                c.customer_id as party_code,
                b.brand_name,
                b.brand_code
            FROM arrival_vouchers av
            LEFT JOIN customers c ON av.customer_id = c.id
            LEFT JOIN brands b ON av.brand_id = b.id
            WHERE av.is_deleted = 0
            ORDER BY av.id DESC
        `);

        // Get items for each voucher
        for (let voucher of vouchers) {
            const [items] = await db.query(`
                SELECT 
                    avi.*,
                    bs.size
                FROM arrival_voucher_items avi
                LEFT JOIN brand_sizes bs ON avi.size_id = bs.id
                WHERE avi.voucher_id = ? AND avi.is_deleted = 0
            `, [voucher.id]);
            voucher.items = items;
        }

        res.json(vouchers);
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// Get next lot number (for preview)
exports.getNextLotNumber = async (req, res) => {
    try {
        const [lastVoucher] = await db.query(
            'SELECT lot_number FROM arrival_vouchers ORDER BY id DESC LIMIT 1'
        );

        let nextLotNumber = 'LOT-001';
        if (lastVoucher.length > 0) {
            const lastNumber = parseInt(lastVoucher[0].lot_number.split('-')[1]);
            nextLotNumber = `LOT-${String(lastNumber + 1).padStart(3, '0')}`;
        }

        res.json({ lot_number: nextLotNumber });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// Get single voucher
exports.getVoucherById = async (req, res) => {
    try {
        const { id } = req.params;

        const [vouchers] = await db.query(`
            SELECT 
                av.*,
                c.customer_name as party_name,
                b.brand_name
            FROM arrival_vouchers av
            LEFT JOIN customers c ON av.customer_id = c.id
            LEFT JOIN brands b ON av.brand_id = b.id
            WHERE av.id = ? AND av.is_deleted = 0
        `, [id]);

        if (vouchers.length === 0) {
            return res.status(404).json({ message: 'Voucher not found' });
        }

        const voucher = vouchers[0];

        // Get items
        const [items] = await db.query(`
            SELECT 
                avi.*,
                bs.size
            FROM arrival_voucher_items avi
            LEFT JOIN brand_sizes bs ON avi.size_id = bs.id
            WHERE avi.voucher_id = ? AND avi.is_deleted = 0
        `, [id]);

        voucher.items = items;

        res.json(voucher);
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// Create voucher
exports.createVoucher = async (req, res) => {
    const connection = await db.getConnection();
    
    try {
        await connection.beginTransaction();

        const { voucher_date, customer_id, brand_id, description, items } = req.body;

        // Generate voucher_number (AV-001, AV-002, etc.)
        const [lastVoucher] = await connection.query(
            'SELECT voucher_number FROM arrival_vouchers ORDER BY id DESC LIMIT 1'
        );

        let newVoucherNumber = 'AV-001';
        if (lastVoucher.length > 0) {
            const lastNumber = parseInt(lastVoucher[0].voucher_number.split('-')[1]);
            newVoucherNumber = `AV-${String(lastNumber + 1).padStart(3, '0')}`;
        }

        // Generate lot_number (LOT-001, LOT-002, etc.)
        const [lastLot] = await connection.query(
            'SELECT lot_number FROM arrival_vouchers ORDER BY id DESC LIMIT 1'
        );

        let newLotNumber = 'LOT-001';
        if (lastLot.length > 0) {
            const lastNumber = parseInt(lastLot[0].lot_number.split('-')[1]);
            newLotNumber = `LOT-${String(lastNumber + 1).padStart(3, '0')}`;
        }

        // Calculate totals
        let total_quantity = 0;
        let total_grams = 0;

        items.forEach(item => {
            total_quantity += parseInt(item.quantity);
            total_grams += parseFloat(item.gram) * parseInt(item.quantity);
        });

        // Insert voucher
        const [voucherResult] = await connection.query(
            `INSERT INTO arrival_vouchers 
            (voucher_number, lot_number, voucher_date, customer_id, brand_id, description, total_quantity, total_grams) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [newVoucherNumber, newLotNumber, voucher_date, customer_id, brand_id, description, total_quantity, total_grams]
        );

        const voucherId = voucherResult.insertId;

        // Insert items
        for (let item of items) {
            await connection.query(
                `INSERT INTO arrival_voucher_items 
                (voucher_id, size_id, gram, quantity) 
                VALUES (?, ?, ?, ?)`,
                [voucherId, item.size_id, item.gram, item.quantity]
            );
        }

        await connection.commit();

        res.status(201).json({
            message: 'Arrival voucher created successfully',
            id: voucherId,
            voucher_number: newVoucherNumber,
            lot_number: newLotNumber
        });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Server error', error: error.message });
    } finally {
        connection.release();
    }
};

// Update voucher
exports.updateVoucher = async (req, res) => {
    const connection = await db.getConnection();
    
    try {
        await connection.beginTransaction();

        const { id } = req.params;
        const { voucher_date, customer_id, brand_id, description, items } = req.body;

        // Calculate totals
        let total_quantity = 0;
        let total_grams = 0;

        items.forEach(item => {
            total_quantity += parseInt(item.quantity);
            total_grams += parseFloat(item.gram) * parseInt(item.quantity);
        });

        // Update voucher
        await connection.query(
            `UPDATE arrival_vouchers 
            SET voucher_date = ?, customer_id = ?, brand_id = ?, description = ?, 
                total_quantity = ?, total_grams = ?
            WHERE id = ?`,
            [voucher_date, customer_id, brand_id, description, total_quantity, total_grams, id]
        );

        // Delete old items
        await connection.query(
            'UPDATE arrival_voucher_items SET is_deleted = 1 WHERE voucher_id = ?',
            [id]
        );

        // Insert new items
        for (let item of items) {
            if (item.id && !item.is_deleted) {
                // Update existing
                await connection.query(
                    `UPDATE arrival_voucher_items 
                    SET size_id = ?, gram = ?, quantity = ?, is_deleted = 0
                    WHERE id = ?`,
                    [item.size_id, item.gram, item.quantity, item.id]
                );
            } else if (!item.id) {
                // Insert new
                await connection.query(
                    `INSERT INTO arrival_voucher_items 
                    (voucher_id, size_id, gram, quantity) 
                    VALUES (?, ?, ?, ?)`,
                    [id, item.size_id, item.gram, item.quantity]
                );
            }
        }

        await connection.commit();

        res.json({ message: 'Arrival voucher updated successfully' });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Server error', error: error.message });
    } finally {
        connection.release();
    }
};

// Delete voucher (soft delete)
exports.deleteVoucher = async (req, res) => {
    try {
        const { id } = req.params;

        await db.query(
            'UPDATE arrival_vouchers SET is_deleted = 1 WHERE id = ?',
            [id]
        );

        // Also soft delete items
        await db.query(
            'UPDATE arrival_voucher_items SET is_deleted = 1 WHERE voucher_id = ?',
            [id]
        );

        res.json({ message: 'Arrival voucher deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};