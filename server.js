require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// =============================================
// DATABASE CONNECTION (POSTGRESQL / SUPABASE)
// =============================================
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false // Required for Supabase in many environments
    }
});

let dbConnected = false;
let dbPromise = null;

async function connectDB() {
    if (dbConnected) return true;
    if (dbPromise) return dbPromise;

    dbPromise = (async () => {
        try {
            await pool.query('SELECT NOW()');
            dbConnected = true;
            console.log('✅ Connected to PostgreSQL (Supabase)');
            await initializeDatabase();
            return true;
        } catch (err) {
            console.error('❌ Database connection failed:', err.message);
            dbConnected = false;
            dbPromise = null;
            return false;
        }
    })();
    return dbPromise;
}

// Middleware to check DB connection for API routes
app.use('/api', async (req, res, next) => {
    const isConnected = await connectDB();
    if (!isConnected) {
        return res.status(503).json({ 
            error: 'Database not connected.',
            details: 'Serverless warm-up failed or DATABASE_URL is incorrect.'
        });
    }
    next();
});

async function initializeDatabase() {
    try {
        // Create tables if they don't exist
        await pool.query(`
            CREATE TABLE IF NOT EXISTS Clients (
                id SERIAL PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                phone VARCHAR(50) NULL,
                company VARCHAR(255) NULL,
                notes TEXT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        await pool.query(`
            CREATE TABLE IF NOT EXISTS Products (
                id SERIAL PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                category VARCHAR(100) NULL,
                current_stock INT DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        await pool.query(`
            CREATE TABLE IF NOT EXISTS Transactions (
                id SERIAL PRIMARY KEY,
                client_id INT NOT NULL,
                type VARCHAR(20) NOT NULL,
                transaction_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                notes TEXT NULL,
                FOREIGN KEY (client_id) REFERENCES Clients(id)
            );
        `);

        await pool.query(`
            CREATE TABLE IF NOT EXISTS TransactionItems (
                id SERIAL PRIMARY KEY,
                transaction_id INT NOT NULL,
                product_id INT NOT NULL,
                quantity INT NOT NULL,
                FOREIGN KEY (transaction_id) REFERENCES Transactions(id) ON DELETE CASCADE,
                FOREIGN KEY (product_id) REFERENCES Products(id)
            );
        `);

        await pool.query(`
            CREATE TABLE IF NOT EXISTS Meters (
                id SERIAL PRIMARY KEY,
                product_id INT NOT NULL,
                serial_number VARCHAR(100) UNIQUE NOT NULL,
                status VARCHAR(20) DEFAULT 'Available',
                reception_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                reception_number VARCHAR(100) NULL,
                notes TEXT NULL,
                received_by_tx_id INT NULL,
                delivered_at TIMESTAMP NULL,
                delivered_to_client_id INT NULL,
                delivered_by_tx_id INT NULL,
                delivery_notes TEXT NULL,
                FOREIGN KEY (product_id) REFERENCES Products(id),
                FOREIGN KEY (received_by_tx_id) REFERENCES Transactions(id),
                FOREIGN KEY (delivered_to_client_id) REFERENCES Clients(id),
                FOREIGN KEY (delivered_by_tx_id) REFERENCES Transactions(id)
            );
        `);

        await pool.query(`
            CREATE TABLE IF NOT EXISTS Categories (
                id SERIAL PRIMARY KEY,
                name VARCHAR(100) NOT NULL UNIQUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        // Seed products if empty
        const productCount = await pool.query('SELECT COUNT(*) as cnt FROM Products');
        if (parseInt(productCount.rows[0].cnt) === 0) {
            const products = [
                ['SICONIA METER', 'Meters'],
                ['SICONIA METER (WARRANTY)', 'Meters'],
                ['PREPAID METER', 'Meters'],
                ['AXIOMA METER DN 20', 'Meters'],
                ['NRV DN 20', 'Valves'],
                ['NRV DN 15', 'Valves'],
                ['SEAL', 'Accessories'],
                ['TEFLON', 'Accessories'],
                ['1" BRASS LOCK VALVE', 'Valves'],
                ['3/4" BRASS LOCK VALVE WITHOUT KEY', 'Valves'],
                ['3/4" BRASS LOCK VALVE', 'Valves'],
                ['1/2" BRASS LOCK VALVE', 'Valves'],
                ['1/2" Brass Strainer', 'Strainers'],
                ['1" Brass Strainer', 'Strainers'],
                ['3/4" Brass Strainer', 'Strainers'],
                ['1/2" Brass Nipple', 'Fittings'],
                ['3/4" Brass Nipple', 'Fittings'],
                ['3/4 X 1/2 inch Reducer', 'Fittings'],
                ['Extender 1/2 inch X 25 mm', 'Fittings'],
                ['Extender 1/2 inch X 50 mm', 'Fittings'],
                ['Brass Reducer 1" to 3/4"', 'Fittings'],
                ['Brass Reducer 1" to 1/2"', 'Fittings'],
                ['Coupling DN20', 'Fittings'],
            ];
            for (const [name, category] of products) {
                await pool.query('INSERT INTO Products (name, category, current_stock) VALUES ($1, $2, 0)', [name, category]);
            }
            console.log('✅ Seeded 23 default products');
        }

        // Seed Categories if empty
        const catCount = await pool.query('SELECT COUNT(*) as cnt FROM Categories');
        if (parseInt(catCount.rows[0].cnt) === 0) {
            const defaultCategories = ['Meters', 'Valves', 'Strainers', 'Fittings', 'Accessories', 'Other'];
            for (const name of defaultCategories) {
                await pool.query('INSERT INTO Categories (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [name]);
            }
            console.log('✅ Seeded default categories');
        }

        // Ensure "Internal" client exists for receptions
        await pool.query(`
            INSERT INTO Clients (name, company, phone)
            SELECT 'Internal', 'System', '0000'
            WHERE NOT EXISTS (SELECT 1 FROM Clients WHERE name = 'Internal');
        `);

        console.log('✅ Database tables initialized');
    } catch (err) {
        console.error('❌ Database initialization error:', err.message);
    }
}

// =============================================
// API ROUTES — CLIENTS
// =============================================
app.get('/api/clients', async (req, res) => {
    try {
        const search = req.query.search || '';
        let query = `
            SELECT c.*, 
                (SELECT COUNT(*) FROM Transactions WHERE client_id = c.id) as transaction_count,
                (SELECT COALESCE(SUM(ti.quantity),0) FROM Transactions t JOIN TransactionItems ti ON t.id = ti.transaction_id WHERE t.client_id = c.id AND t.type='Receive') as total_received,
                (SELECT COALESCE(SUM(ti.quantity),0) FROM Transactions t JOIN TransactionItems ti ON t.id = ti.transaction_id WHERE t.client_id = c.id AND t.type='Deliver') as total_delivered
            FROM Clients c
        `;
        const params = [];
        if (search) {
            query += ` WHERE c.name ILIKE $1 OR c.company ILIKE $1 OR c.phone ILIKE $1`;
            params.push(`%${search}%`);
        }
        query += ' ORDER BY c.created_at DESC';

        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/clients/:id', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT c.*, 
                (SELECT COUNT(*) FROM Transactions WHERE client_id = c.id) as transaction_count,
                (SELECT COALESCE(SUM(ti.quantity),0) FROM Transactions t JOIN TransactionItems ti ON t.id = ti.transaction_id WHERE t.client_id = c.id AND t.type='Receive') as total_received,
                (SELECT COALESCE(SUM(ti.quantity),0) FROM Transactions t JOIN TransactionItems ti ON t.id = ti.transaction_id WHERE t.client_id = c.id AND t.type='Deliver') as total_delivered
            FROM Clients c WHERE c.id = $1
        `, [req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ error: 'Client not found' });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/clients', async (req, res) => {
    try {
        const { name, phone, company, notes } = req.body;
        if (!name) return res.status(400).json({ error: 'Client name is required' });

        const result = await pool.query(
            'INSERT INTO Clients (name, phone, company, notes) VALUES ($1, $2, $3, $4) RETURNING *',
            [name, phone || null, company || null, notes || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/clients/:id', async (req, res) => {
    try {
        const { name, phone, company, notes } = req.body;
        const result = await pool.query(
            'UPDATE Clients SET name=$1, phone=$2, company=$3, notes=$4 WHERE id=$5 RETURNING *',
            [name, phone || null, company || null, notes || null, req.params.id]
        );
        if (result.rows.length === 0) return res.status(404).json({ error: 'Client not found' });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/clients/:id', async (req, res) => {
    try {
        // Check for existing transactions
        const txCheck = await pool.query('SELECT COUNT(*) as cnt FROM Transactions WHERE client_id = $1', [req.params.id]);
        if (parseInt(txCheck.rows[0].cnt) > 0) {
            return res.status(400).json({ error: 'Cannot delete client with existing transactions. Delete transactions first.' });
        }
        await pool.query('DELETE FROM Clients WHERE id = $1', [req.params.id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =============================================
// API ROUTES — PRODUCTS
// =============================================
app.get('/api/products', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT p.*,
                (SELECT COALESCE(SUM(ti.quantity),0) FROM TransactionItems ti JOIN Transactions t ON ti.transaction_id=t.id WHERE ti.product_id=p.id AND t.type='Receive') as total_received,
                (SELECT COALESCE(SUM(ti.quantity),0) FROM TransactionItems ti JOIN Transactions t ON ti.transaction_id=t.id WHERE ti.product_id=p.id AND t.type='Deliver') as total_delivered
            FROM Products p ORDER BY p.name
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/products', async (req, res) => {
    try {
        const { name, category } = req.body;
        if (!name) return res.status(400).json({ error: 'Product name is required' });
        const result = await pool.query(
            'INSERT INTO Products (name, category) VALUES ($1, $2) RETURNING *',
            [name, category || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/products/:id', async (req, res) => {
    try {
        const { name, category } = req.body;
        const result = await pool.query(
            'UPDATE Products SET name=$1, category=$2 WHERE id=$3 RETURNING *',
            [name, category || null, req.params.id]
        );
        if (result.rows.length === 0) return res.status(404).json({ error: 'Product not found' });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/products/:id', async (req, res) => {
    try {
        const tiCheck = await pool.query('SELECT COUNT(*) as cnt FROM TransactionItems WHERE product_id = $1', [req.params.id]);
        if (parseInt(tiCheck.rows[0].cnt) > 0) {
            return res.status(400).json({ error: 'Cannot delete product used in transactions.' });
        }
        await pool.query('DELETE FROM Products WHERE id = $1', [req.params.id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =============================================
// API ROUTES — CATEGORIES
// =============================================
app.get('/api/categories', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT c.*,
                (SELECT COUNT(*) FROM Products WHERE category = c.name) as product_count
            FROM Categories c
            ORDER BY c.name
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/categories', async (req, res) => {
    try {
        const { name } = req.body;
        if (!name || !name.trim()) return res.status(400).json({ error: 'Category name is required' });
        const result = await pool.query(
            'INSERT INTO Categories (name) VALUES ($1) RETURNING *',
            [name.trim()]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        if (err.code === '23505') return res.status(400).json({ error: 'Category already exists' });
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/categories/:id', async (req, res) => {
    try {
        const { name } = req.body;
        if (!name || !name.trim()) return res.status(400).json({ error: 'Category name is required' });

        // Get old name first
        const old = await pool.query('SELECT name FROM Categories WHERE id = $1', [req.params.id]);
        if (old.rows.length === 0) return res.status(404).json({ error: 'Category not found' });
        const oldName = old.rows[0].name;

        // Rename category in Categories table
        const result = await pool.query(
            'UPDATE Categories SET name = $1 WHERE id = $2 RETURNING *',
            [name.trim(), req.params.id]
        );

        // Cascade rename to all Products using this category
        await pool.query(
            'UPDATE Products SET category = $1 WHERE category = $2',
            [name.trim(), oldName]
        );

        res.json(result.rows[0]);
    } catch (err) {
        if (err.code === '23505') return res.status(400).json({ error: 'Category name already in use' });
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/categories/:id', async (req, res) => {
    try {
        const cat = await pool.query('SELECT name FROM Categories WHERE id = $1', [req.params.id]);
        if (cat.rows.length === 0) return res.status(404).json({ error: 'Category not found' });
        const name = cat.rows[0].name;

        // Block if products use this category
        const inUse = await pool.query('SELECT COUNT(*) as cnt FROM Products WHERE category = $1', [name]);
        if (parseInt(inUse.rows[0].cnt) > 0) {
            return res.status(400).json({
                error: `Cannot delete: ${inUse.rows[0].cnt} product(s) use this category.`
            });
        }

        await pool.query('DELETE FROM Categories WHERE id = $1', [req.params.id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =============================================
// API ROUTES — TRANSACTIONS
// =============================================
app.get('/api/transactions', async (req, res) => {
    try {
        const { client_id, type, from_date, to_date } = req.query;
        let query = `
            SELECT t.*, c.name as client_name, c.company as client_company,
                (SELECT COALESCE(SUM(quantity),0) FROM TransactionItems WHERE transaction_id=t.id) as total_items
            FROM Transactions t
            JOIN Clients c ON t.client_id = c.id
            WHERE 1=1
        `;
        const params = [];
        let paramIndex = 1;
        if (client_id) {
            query += ` AND t.client_id = $${paramIndex++}`;
            params.push(client_id);
        }
        if (type) {
            query += ` AND t.type = $${paramIndex++}`;
            params.push(type);
        }
        if (from_date) {
            query += ` AND t.transaction_date >= $${paramIndex++}`;
            params.push(new Date(from_date));
        }
        if (to_date) {
            query += ` AND t.transaction_date <= $${paramIndex++}`;
            params.push(new Date(to_date + 'T23:59:59'));
        }
        query += ' ORDER BY t.transaction_date DESC';
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/transactions/:id', async (req, res) => {
    try {
        const txResult = await pool.query(`
            SELECT t.*, c.name as client_name, c.company as client_company, c.phone as client_phone
            FROM Transactions t
            LEFT JOIN Clients c ON t.client_id = c.id
            WHERE t.id = $1
        `, [req.params.id]);
        if (txResult.rows.length === 0) return res.status(404).json({ error: 'Transaction not found' });

        const itemsResult = await pool.query(`
            SELECT ti.*, p.name as product_name, p.category as product_category
            FROM TransactionItems ti
            JOIN Products p ON ti.product_id = p.id
            WHERE ti.transaction_id = $1
        `, [req.params.id]);

        // Fetch meters associated with this transaction
        const metersResult = await pool.query(`
            SELECT m.*, p.name as product_name
            FROM Meters m
            JOIN Products p ON m.product_id = p.id
            WHERE m.received_by_tx_id = $1 OR m.delivered_by_tx_id = $1
        `, [req.params.id]);

        const transaction = txResult.rows[0];
        transaction.items = itemsResult.rows;
        transaction.meters = metersResult.rows;
        res.json(transaction);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/transactions', async (req, res) => {
    const client = await pool.connect();
    try {
        const { client_id, type, notes, items } = req.body;
        if (!client_id) return res.status(400).json({ error: 'Client is required' });
        if (!type || !['Receive', 'Deliver'].includes(type)) return res.status(400).json({ error: 'Invalid transaction type' });
        if (!items || items.length === 0) return res.status(400).json({ error: 'At least one item is required' });

        await client.query('BEGIN');

        const txResult = await client.query(
            'INSERT INTO Transactions (client_id, type, notes) VALUES ($1, $2, $3) RETURNING id',
            [client_id, type, notes || null]
        );
        const txId = txResult.rows[0].id;

        for (const item of items) {
            await client.query(
                'INSERT INTO TransactionItems (transaction_id, product_id, quantity) VALUES ($1, $2, $3)',
                [txId, item.product_id, item.quantity]
            );

            // Update stock: Receive adds, Deliver subtracts
            const stockChange = type === 'Receive' ? item.quantity : -item.quantity;
            await client.query(
                'UPDATE Products SET current_stock = current_stock + $1 WHERE id = $2',
                [stockChange, item.product_id]
            );
        }

        await client.query('COMMIT');

        // Fetch complete transaction
        const fullTx = await pool.query(`
            SELECT t.*, c.name as client_name
            FROM Transactions t JOIN Clients c ON t.client_id = c.id
            WHERE t.id = $1
        `, [txId]);
        res.status(201).json(fullTx.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

app.delete('/api/transactions/:id', async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        // Reverse stock changes
        const items = await client.query(`
            SELECT ti.product_id, ti.quantity, t.type
            FROM TransactionItems ti
            JOIN Transactions t ON ti.transaction_id = t.id
            WHERE ti.transaction_id = $1
        `, [req.params.id]);

        for (const item of items.rows) {
            const reversal = item.type === 'Receive' ? -item.quantity : item.quantity;
            await client.query(
                'UPDATE Products SET current_stock = current_stock + $1 WHERE id = $2',
                [reversal, item.product_id]
            );
        }

        // 2. Handle Meters state reversal
        // If it was a Receive: Delete the meters
        await client.query('DELETE FROM Meters WHERE received_by_tx_id = $1', [req.params.id]);

        // If it was a Deliver: Revert meters to Available
        await client.query(`
            UPDATE Meters 
            SET status = 'Available', 
                delivered_at = NULL, 
                delivered_to_client_id = NULL, 
                delivered_by_tx_id = NULL, 
                delivery_notes = NULL 
            WHERE delivered_by_tx_id = $1`, 
            [req.params.id]
        );

        await client.query('DELETE FROM Transactions WHERE id = $1', [req.params.id]);
        await client.query('COMMIT');
        res.json({ success: true });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

// =============================================
// API ROUTES — DASHBOARD
// =============================================
app.get('/api/dashboard/stats', async (req, res) => {
    try {
        const stats = await pool.query(`
            SELECT
                (SELECT COUNT(*) FROM Clients) as total_clients,
                (SELECT COUNT(*) FROM Transactions) as total_transactions,
                (SELECT COUNT(*) FROM Transactions WHERE type='Receive') as total_receive,
                (SELECT COUNT(*) FROM Transactions WHERE type='Deliver') as total_deliver,
                (SELECT COALESCE(SUM(ti.quantity),0) FROM TransactionItems ti JOIN Transactions t ON ti.transaction_id=t.id WHERE t.type='Receive') as total_items_received,
                (SELECT COALESCE(SUM(ti.quantity),0) FROM TransactionItems ti JOIN Transactions t ON ti.transaction_id=t.id WHERE t.type='Deliver') as total_items_delivered,
                (SELECT COUNT(*) FROM Products) as total_products
        `);
        res.json(stats.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/dashboard/recent', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT t.*, c.name as client_name, c.company as client_company,
                (SELECT COALESCE(SUM(quantity),0) FROM TransactionItems WHERE transaction_id=t.id) as total_items
            FROM Transactions t
            JOIN Clients c ON t.client_id = c.id
            ORDER BY t.transaction_date DESC
            LIMIT 10
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/dashboard/top-products', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT p.name, p.category,
                COALESCE(SUM(ti.quantity),0) as total_movement
            FROM Products p
            LEFT JOIN TransactionItems ti ON p.id = ti.product_id
            GROUP BY p.id, p.name, p.category
            ORDER BY total_movement DESC
            LIMIT 8
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/dashboard/top-clients', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT c.name, c.company,
                (SELECT COUNT(*) FROM Transactions WHERE client_id = c.id) as transaction_count,
                COALESCE((SELECT SUM(ti.quantity) FROM Transactions t JOIN TransactionItems ti ON t.id = ti.transaction_id WHERE t.client_id = c.id AND t.type='Receive'), 0) as received,
                COALESCE((SELECT SUM(ti.quantity) FROM Transactions t JOIN TransactionItems ti ON t.id = ti.transaction_id WHERE t.client_id = c.id AND t.type='Deliver'), 0) as delivered
            FROM Clients c
            ORDER BY transaction_count DESC
            LIMIT 5
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =============================================
// API ROUTES — METERS
// =============================================
app.get('/api/meters', async (req, res) => {
    try {
        const { status, search } = req.query;
        let query = `
            SELECT m.*, p.name as product_name, c.name as client_name
            FROM Meters m
            JOIN Products p ON m.product_id = p.id
            LEFT JOIN Clients c ON m.delivered_to_client_id = c.id
            WHERE 1=1
        `;
        const params = [];
        let paramIdx = 1;

        if (status) {
            query += ` AND m.status = $${paramIdx++}`;
            params.push(status);
        }
        if (search) {
            query += ` AND (m.serial_number ILIKE $${paramIdx} OR m.reception_number ILIKE $${paramIdx} OR p.name ILIKE $${paramIdx})`;
            params.push(`%${search}%`);
            paramIdx++;
        }

        query += ' ORDER BY m.reception_date DESC';
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/meters/bulk-init', async (req, res) => {
    try {
        const { product_id, reception_date, reception_number, notes, total_count, reception_type } = req.body;
        if (!product_id || !total_count) return res.status(400).json({ error: 'Product and Total Count are required' });

        const typeLabel = reception_type === 'Defective' ? 'Faulty Return' : 'New Stock';

        const txResult = await pool.query(
            `INSERT INTO Transactions (client_id, type, transaction_date, notes) 
             VALUES ((SELECT id FROM Clients WHERE name = 'Internal' LIMIT 1), 'Receive', $1, $2) RETURNING id`,
            [reception_date || new Date(), `Meter Reception (${typeLabel}): ${reception_number || 'No Ref'} - ${notes || ''}`]
        );
        const txId = txResult.rows[0].id;

        await pool.query(
            'INSERT INTO TransactionItems (transaction_id, product_id, quantity) VALUES ($1, $2, $3)',
            [txId, product_id, total_count]
        );

        res.status(201).json({ transaction_id: txId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/meters/bulk-append', async (req, res) => {
    const client = await pool.connect();
    try {
        const { transaction_id, product_id, serial_numbers, reception_date, reception_number, reception_type } = req.body;
        if (!transaction_id || !product_id || !serial_numbers || !serial_numbers.length) {
            return res.status(400).json({ error: 'Incomplete batch data' });
        }

        await client.query('BEGIN');

        const isDefective = reception_type === 'Defective';
        let newlyAddedCount = 0; // track new inserts for stock update

        for (const sn of serial_numbers) {
            if (isDefective) {
                // ── Defective return flow ──────────────────────────────
                // Check if this serial number already exists in the system
                const existing = await client.query(
                    `SELECT id, status, product_id FROM Meters WHERE serial_number = $1`,
                    [sn]
                );

                if (existing.rows.length > 0) {
                    // Meter EXISTS → update its status to Defective
                    await client.query(
                        `UPDATE Meters 
                         SET status = 'Defective',
                             product_id = $1,
                             notes = COALESCE(notes, '') || ' | Returned as Faulty via batch import',
                             received_by_tx_id = $2
                         WHERE serial_number = $3`,
                        [product_id, transaction_id, sn]
                    );
                } else {
                    // Meter NOT FOUND → insert as new with Defective status
                    // No stock increment for defective inserts
                    await client.query(
                        `INSERT INTO Meters 
                            (product_id, serial_number, status, reception_date, reception_number, notes, received_by_tx_id) 
                         VALUES ($1, $2, 'Defective', $3, $4, 'Added as Faulty — not previously in system', $5)`,
                        [product_id, sn, reception_date || new Date(), reception_number || null, transaction_id]
                    );
                    // No stock change for externally-defective meters
                }
            } else {
                // ── Normal new stock reception ─────────────────────────
                await client.query(
                    `INSERT INTO Meters (product_id, serial_number, reception_date, reception_number, received_by_tx_id) 
                     VALUES ($1, $2, $3, $4, $5)`,
                    [product_id, sn, reception_date || new Date(), reception_number || null, transaction_id]
                );
                newlyAddedCount++;
            }
        }

        // Only update product stock for NEW normal receptions
        if (!isDefective) {
            await client.query(
                'UPDATE Products SET current_stock = current_stock + $1 WHERE id = $2',
                [newlyAddedCount, product_id]
            );
        }

        await client.query('COMMIT');
        res.json({ success: true });
    } catch (err) {
        await client.query('ROLLBACK');
        if (err.code === '23505') return res.status(400).json({ error: `Duplicate serial number detected: ${err.detail}` });
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

app.post('/api/meters/deliver', async (req, res) => {
    const dbClient = await pool.connect();
    try {
        const { ids, client_id, notes } = req.body;
        if (!ids || !ids.length || !client_id) return res.status(400).json({ error: 'Meters and Client are required' });

        await dbClient.query('BEGIN');

        // 1. Create a Transaction record
        const txResult = await dbClient.query(
            `INSERT INTO Transactions (client_id, type, transaction_date, notes) 
             VALUES ($1, 'Deliver', NOW(), $2) RETURNING id`,
            [client_id, notes || 'Meter Delivery']
        );
        const txId = txResult.rows[0].id;

        // Group by product to update stock and transaction items
        const productStats = {};

        for (const id of ids) {
            const mResult = await dbClient.query('SELECT product_id, status FROM Meters WHERE id = $1', [id]);
            if (mResult.rows.length === 0) throw new Error(`Meter ${id} not found`);
            if (mResult.rows[0].status === 'Delivered') throw new Error(`Meter ${id} is already delivered`);

            const prodId = mResult.rows[0].product_id;
            productStats[prodId] = (productStats[prodId] || 0) + 1;

            await dbClient.query(
                `UPDATE Meters SET status = 'Delivered', delivered_at = NOW(), 
                 delivered_to_client_id = $1, delivered_by_tx_id = $2, delivery_notes = $3 WHERE id = $4`,
                [client_id, txId, notes || null, id]
            );
        }

        // 2. Add TransactionItems
        for (const [prodId, qty] of Object.entries(productStats)) {
            await dbClient.query(
                'INSERT INTO TransactionItems (transaction_id, product_id, quantity) VALUES ($1, $2, $3)',
                [txId, prodId, qty]
            );
            // 3. Update product stock
            await dbClient.query('UPDATE Products SET current_stock = current_stock - $1 WHERE id = $2', [qty, prodId]);
        }

        await dbClient.query('COMMIT');
        res.json({ success: true, transaction_id: txId });
    } catch (err) {
        await dbClient.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        dbClient.release();
    }
});

app.post('/api/meters/bulk-deliver-excel', async (req, res) => {
    const dbClient = await pool.connect();
    try {
        const { serial_numbers, client_id, notes } = req.body;
        if (!serial_numbers || !serial_numbers.length || !client_id) {
            return res.status(400).json({ error: 'Serial numbers and Client are required' });
        }

        await dbClient.query('BEGIN');

        // Create delivery transaction
        const txResult = await dbClient.query(
            `INSERT INTO Transactions (client_id, type, transaction_date, notes)
             VALUES ($1, 'Deliver', NOW(), $2) RETURNING id`,
            [client_id, notes || 'Bulk Meter Delivery from Excel']
        );
        const txId = txResult.rows[0].id;

        const results = {
            delivered: [],      // successfully delivered
            not_found: [],      // serial not in system
            not_available: [],  // exists but not Available (Delivered/Defective)
        };

        const productStats = {}; // { product_id: count }

        for (const sn of serial_numbers) {
            const mRes = await dbClient.query(
                `SELECT id, status, product_id FROM Meters WHERE serial_number = $1`,
                [sn]
            );

            if (mRes.rows.length === 0) {
                results.not_found.push(sn);
                continue;
            }

            const meter = mRes.rows[0];

            if (meter.status !== 'Available') {
                results.not_available.push({ sn, status: meter.status });
                continue;
            }

            // Mark as delivered
            await dbClient.query(
                `UPDATE Meters
                 SET status = 'Delivered',
                     delivered_at = NOW(),
                     delivered_to_client_id = $1,
                     delivered_by_tx_id = $2,
                     delivery_notes = $3
                 WHERE id = $4`,
                [client_id, txId, notes || null, meter.id]
            );

            productStats[meter.product_id] = (productStats[meter.product_id] || 0) + 1;
            results.delivered.push(sn);
        }

        // Add TransactionItems + update stock per product
        for (const [prodId, qty] of Object.entries(productStats)) {
            await dbClient.query(
                'INSERT INTO TransactionItems (transaction_id, product_id, quantity) VALUES ($1, $2, $3)',
                [txId, prodId, qty]
            );
            await dbClient.query(
                'UPDATE Products SET current_stock = current_stock - $1 WHERE id = $2',
                [qty, prodId]
            );
        }

        // If nothing was delivered, rollback the empty transaction
        if (results.delivered.length === 0) {
            await dbClient.query('ROLLBACK');
            return res.json({ success: false, transaction_id: null, results });
        }

        await dbClient.query('COMMIT');
        res.json({ success: true, transaction_id: txId, results });
    } catch (err) {
        await dbClient.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        dbClient.release();
    }
});

app.delete('/api/meters/:id', async (req, res) => {
    try {
        const mResult = await pool.query('SELECT product_id, status FROM Meters WHERE id = $1', [req.params.id]);
        if (mResult.rows.length === 0) return res.status(404).json({ error: 'Meter not found' });

        const { product_id, status } = mResult.rows[0];

        await pool.query('DELETE FROM Meters WHERE id = $1', [req.params.id]);

        // If it was available, decrease stock. 
        // Note: This logic depends on how you want to handle "Reception" reversal.
        if (status === 'Available') {
            await pool.query('UPDATE Products SET current_stock = current_stock - 1 WHERE id = $1', [product_id]);
        }

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// SPA fallback
app.get('/{*path}', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// =============================================
// START SERVER
// =============================================
connectDB().then(() => {
    if (process.env.NODE_ENV !== 'production') {
        const PORT = process.env.PORT || 3000;
        app.listen(PORT, () => {
            console.log(`🚀 Server running at http://localhost:${PORT}`);
        });
    }
});

module.exports = app;
