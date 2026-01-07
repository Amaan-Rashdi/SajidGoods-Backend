const db = require('../config/db');

// Get all brands with sizes
exports.getAllBrands = async (req, res) => {
    try {
        const [brands] = await db.query(
            'SELECT * FROM brands WHERE is_deleted = 0 ORDER BY id DESC'
        );

        // Get sizes for each brand
        for (let brand of brands) {
            const [sizes] = await db.query(
                'SELECT * FROM brand_sizes WHERE brand_id = ? AND is_deleted = 0 ORDER BY id',
                [brand.id]
            );
            brand.sizes = sizes;
        }

        res.json(brands);
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// Create brand with sizes
exports.createBrand = async (req, res) => {
    const connection = await db.getConnection();
    
    try {
        await connection.beginTransaction();

        const { brand_name, sizes } = req.body;

        // Generate brand_code (BR-001, BR-002, etc.)
        const [lastBrand] = await connection.query(
            'SELECT brand_code FROM brands ORDER BY id DESC LIMIT 1'
        );

        let newBrandCode = 'BR-001';
        if (lastBrand.length > 0) {
            const lastId = parseInt(lastBrand[0].brand_code.split('-')[1]);
            newBrandCode = `BR-${String(lastId + 1).padStart(3, '0')}`;
        }

        // Insert brand
        const [brandResult] = await connection.query(
            'INSERT INTO brands (brand_code, brand_name) VALUES (?, ?)',
            [newBrandCode, brand_name]
        );

        const brandId = brandResult.insertId;

        // Insert sizes
        if (sizes && sizes.length > 0) {
            for (let size of sizes) {
                await connection.query(
                    'INSERT INTO brand_sizes (brand_id, size, sheets, ptks, weight, gram, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [brandId, size.size, size.sheets, size.ptks, size.weight, size.gram, size.is_active ? 1 : 0]
                );
            }
        }

        await connection.commit();

        res.status(201).json({
            message: 'Brand created successfully',
            id: brandId,
            brand_code: newBrandCode
        });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Server error', error: error.message });
    } finally {
        connection.release();
    }
};

// Update brand with sizes
exports.updateBrand = async (req, res) => {
    const connection = await db.getConnection();
    
    try {
        await connection.beginTransaction();

        const { id } = req.params;
        const { brand_name, sizes } = req.body;

        // Update brand
        await connection.query(
            'UPDATE brands SET brand_name = ? WHERE id = ?',
            [brand_name, id]
        );

        // Soft delete old sizes
        await connection.query(
            'UPDATE brand_sizes SET is_deleted = 1 WHERE brand_id = ?',
            [id]
        );

        // Insert new sizes
        if (sizes && sizes.length > 0) {
            for (let size of sizes) {
                if (size.id && !size.is_deleted) {
                    // Update existing size
                    await connection.query(
                        'UPDATE brand_sizes SET size = ?, sheets = ?, ptks = ?, weight = ?, gram = ?, is_active = ?, is_deleted = 0 WHERE id = ?',
                        [size.size, size.sheets, size.ptks, size.weight, size.gram, size.is_active ? 1 : 0, size.id]
                    );
                } else if (!size.id) {
                    // Insert new size
                    await connection.query(
                        'INSERT INTO brand_sizes (brand_id, size, sheets, ptks, weight, gram, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)',
                        [id, size.size, size.sheets, size.ptks, size.weight, size.gram, size.is_active ? 1 : 0]
                    );
                }
            }
        }

        await connection.commit();

        res.json({ message: 'Brand updated successfully' });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Server error', error: error.message });
    } finally {
        connection.release();
    }
};

// Soft delete brand
exports.deleteBrand = async (req, res) => {
    try {
        const { id } = req.params;

        await db.query(
            'UPDATE brands SET is_deleted = 1 WHERE id = ?',
            [id]
        );

        // Also soft delete sizes
        await db.query(
            'UPDATE brand_sizes SET is_deleted = 1 WHERE brand_id = ?',
            [id]
        );

        res.json({ message: 'Brand deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// Delete brand size
exports.deleteBrandSize = async (req, res) => {
    try {
        const { sizeId } = req.params;

        await db.query(
            'UPDATE brand_sizes SET is_deleted = 1 WHERE id = ?',
            [sizeId]
        );

        res.json({ message: 'Size deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};