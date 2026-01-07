const bcrypt = require('bcryptjs');
const db = require('./config/db');

async function createAdmin() {
    try {
        // Hash password
        const hashedPassword = await bcrypt.hash('admin123', 10);
        
        // Delete existing admin
        await db.query('DELETE FROM users WHERE username = ?', ['admin']);
        
        // Create new admin
        const [result] = await db.query(
            'INSERT INTO users (username, password, full_name, email, role) VALUES (?, ?, ?, ?, ?)',
            ['admin', hashedPassword, 'System Admin', 'admin@builty.com', 'admin']
        );
        
        console.log('✅ Admin user created successfully!');
        console.log('Username: admin');
        console.log('Password: admin123');
        console.log('Hashed Password:', hashedPassword);
        
        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    }
}

createAdmin();