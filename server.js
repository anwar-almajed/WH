require('dotenv').config();
const express = require('express');
const sql = require('mssql');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// =============================================
// DATABASE CONNECTION
// =============================================
const dbConfig = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    port: parseInt(process.env.DB_PORT) || 1433,
    options: {
        encrypt: false,
        trustServerCertificate: true,
    },
    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000,
    },
};

let pool;
let dbConnected = false;

async function connectDB() {
    try {
        // First try to connect to master to create database if needed
        const masterConfig = { ...dbConfig, database: 'master', connectionTimeout: 15000, requestTimeout: 15000 };
        const masterPool = await new sql.ConnectionPool(masterConfig).connect();
        console.log('✅ Connected to SQL Server (master):', process.env.DB_SERVER);

        // Create database if not exists
        await masterPool.request().query(`
            IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = '${process.env.DB_NAME}')
            BEGIN
                CREATE DATABASE [${process.env.DB_NAME}];
                PRINT 'Database created';
            END
        `);
        await masterPool.close();

        // Now connect to the target database
        const targetConfig = { ...dbConfig, connectionTimeout: 15000, requestTimeout: 15000 };
        pool = await new sql.ConnectionPool(targetConfig).connect();
        dbConnected = true;
        console.log('✅ Connected to database:', process.env.DB_NAME);
        await initializeDatabase();
    } catch (err) {
        console.error('❌ Database connection failed:', err.message);
        console.log('⚠️  Server will start anyway. Fix the DB connection and restart.');
        console.log('   Possible fixes:');
        console.log('   1. Enable SQL Server Authentication (Mixed Mode)');
        console.log('   2. Verify sa password is correct');
        console.log('   3. Ensure SQL Server accepts remote connections');
        dbConnected = false;
    }
}

// Middleware to check DB connection for API routes
app.use('/api', (req, res, next) => {
    if (!dbConnected || !pool) {
        return res.status(503).json({ error: 'Database not connected. Check SQL Server connection settings.' });
    }
    next();
});

async function initializeDatabase() {
    try {
        // Create tables if they don't exist
        await pool.request().query(`
            IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Clients' AND xtype='U')
            CREATE TABLE Clients (
                id INT IDENTITY(1,1) PRIMARY KEY,
                name NVARCHAR(255) NOT NULL,
                phone NVARCHAR(50) NULL,
                company NVARCHAR(255) NULL,
                notes NVARCHAR(500) NULL,
                created_at DATETIME DEFAULT GETDATE()
            );
        `);

        await pool.request().query(`
            IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Products' AND xtype='U')
            CREATE TABLE Products (
                id INT IDENTITY(1,1) PRIMARY KEY,
                name NVARCHAR(255) NOT NULL,
                category NVARCHAR(100) NULL,
                current_stock INT DEFAULT 0,
                created_at DATETIME DEFAULT GETDATE()
            );
        `);

        await pool.request().query(`
            IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Transactions' AND xtype='U')
            CREATE TABLE Transactions (
                id INT IDENTITY(1,1) PRIMARY KEY,
                client_id INT NOT NULL,
                type NVARCHAR(20) NOT NULL,
                transaction_date DATETIME DEFAULT GETDATE(),
                notes NVARCHAR(500) NULL,
                FOREIGN KEY (client_id) REFERENCES Clients(id)
            );
        `);

        await pool.request().query(`
            IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='TransactionItems' AND xtype='U')
            CREATE TABLE TransactionItems (
                id INT IDENTITY(1,1) PRIMARY KEY,
                transaction_id INT NOT NULL,
                product_id INT NOT NULL,
                quantity INT NOT NULL,
                FOREIGN KEY (transaction_id) REFERENCES Transactions(id) ON DELETE CASCADE,
                FOREIGN KEY (product_id) REFERENCES Products(id)
            );
        `);

        // Seed products if empty
        const productCount = await pool.request().query('SELECT COUNT(*) as cnt FROM Products');
        if (productCount.recordset[0].cnt === 0) {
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
                await pool.request()
                    .input('name', sql.NVarChar, name)
                    .input('category', sql.NVarChar, category)
                    .query('INSERT INTO Products (name, category) VALUES (@name, @category)');
            }
            console.log('✅ Seeded 23 default products');
        }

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
                (SELECT ISNULL(SUM(ti.quantity),0) FROM Transactions t JOIN TransactionItems ti ON t.id = ti.transaction_id WHERE t.client_id = c.id AND t.type='Receive') as total_received,
                (SELECT ISNULL(SUM(ti.quantity),0) FROM Transactions t JOIN TransactionItems ti ON t.id = ti.transaction_id WHERE t.client_id = c.id AND t.type='Deliver') as total_delivered
            FROM Clients c
        `;
        if (search) {
            query += ` WHERE c.name LIKE @search OR c.company LIKE @search OR c.phone LIKE @search`;
        }
        query += ' ORDER BY c.created_at DESC';

        const request = pool.request();
        if (search) request.input('search', sql.NVarChar, `%${search}%`);
        const result = await request.query(query);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/clients/:id', async (req, res) => {
    try {
        const result = await pool.request()
            .input('id', sql.Int, req.params.id)
            .query(`
                SELECT c.*, 
                    (SELECT COUNT(*) FROM Transactions WHERE client_id = c.id) as transaction_count,
                    (SELECT ISNULL(SUM(ti.quantity),0) FROM Transactions t JOIN TransactionItems ti ON t.id = ti.transaction_id WHERE t.client_id = c.id AND t.type='Receive') as total_received,
                    (SELECT ISNULL(SUM(ti.quantity),0) FROM Transactions t JOIN TransactionItems ti ON t.id = ti.transaction_id WHERE t.client_id = c.id AND t.type='Deliver') as total_delivered
                FROM Clients c WHERE c.id = @id
            `);
        if (result.recordset.length === 0) return res.status(404).json({ error: 'Client not found' });
        res.json(result.recordset[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/clients', async (req, res) => {
    try {
        const { name, phone, company, notes } = req.body;
        if (!name) return res.status(400).json({ error: 'Client name is required' });

        const result = await pool.request()
            .input('name', sql.NVarChar, name)
            .input('phone', sql.NVarChar, phone || null)
            .input('company', sql.NVarChar, company || null)
            .input('notes', sql.NVarChar, notes || null)
            .query('INSERT INTO Clients (name, phone, company, notes) OUTPUT INSERTED.* VALUES (@name, @phone, @company, @notes)');
        res.status(201).json(result.recordset[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/clients/:id', async (req, res) => {
    try {
        const { name, phone, company, notes } = req.body;
        const result = await pool.request()
            .input('id', sql.Int, req.params.id)
            .input('name', sql.NVarChar, name)
            .input('phone', sql.NVarChar, phone || null)
            .input('company', sql.NVarChar, company || null)
            .input('notes', sql.NVarChar, notes || null)
            .query('UPDATE Clients SET name=@name, phone=@phone, company=@company, notes=@notes OUTPUT INSERTED.* WHERE id=@id');
        if (result.recordset.length === 0) return res.status(404).json({ error: 'Client not found' });
        res.json(result.recordset[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/clients/:id', async (req, res) => {
    try {
        // Check for existing transactions
        const txCheck = await pool.request()
            .input('id', sql.Int, req.params.id)
            .query('SELECT COUNT(*) as cnt FROM Transactions WHERE client_id = @id');
        if (txCheck.recordset[0].cnt > 0) {
            return res.status(400).json({ error: 'Cannot delete client with existing transactions. Delete transactions first.' });
        }
        await pool.request()
            .input('id', sql.Int, req.params.id)
            .query('DELETE FROM Clients WHERE id = @id');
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
        const result = await pool.request().query(`
            SELECT p.*,
                (SELECT ISNULL(SUM(ti.quantity),0) FROM TransactionItems ti JOIN Transactions t ON ti.transaction_id=t.id WHERE ti.product_id=p.id AND t.type='Receive') as total_received,
                (SELECT ISNULL(SUM(ti.quantity),0) FROM TransactionItems ti JOIN Transactions t ON ti.transaction_id=t.id WHERE ti.product_id=p.id AND t.type='Deliver') as total_delivered
            FROM Products p ORDER BY p.name
        `);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/products', async (req, res) => {
    try {
        const { name, category } = req.body;
        if (!name) return res.status(400).json({ error: 'Product name is required' });
        const result = await pool.request()
            .input('name', sql.NVarChar, name)
            .input('category', sql.NVarChar, category || null)
            .query('INSERT INTO Products (name, category) OUTPUT INSERTED.* VALUES (@name, @category)');
        res.status(201).json(result.recordset[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/products/:id', async (req, res) => {
    try {
        const { name, category } = req.body;
        const result = await pool.request()
            .input('id', sql.Int, req.params.id)
            .input('name', sql.NVarChar, name)
            .input('category', sql.NVarChar, category || null)
            .query('UPDATE Products SET name=@name, category=@category OUTPUT INSERTED.* WHERE id=@id');
        if (result.recordset.length === 0) return res.status(404).json({ error: 'Product not found' });
        res.json(result.recordset[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/products/:id', async (req, res) => {
    try {
        const tiCheck = await pool.request()
            .input('id', sql.Int, req.params.id)
            .query('SELECT COUNT(*) as cnt FROM TransactionItems WHERE product_id = @id');
        if (tiCheck.recordset[0].cnt > 0) {
            return res.status(400).json({ error: 'Cannot delete product used in transactions.' });
        }
        await pool.request()
            .input('id', sql.Int, req.params.id)
            .query('DELETE FROM Products WHERE id = @id');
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
                (SELECT ISNULL(SUM(quantity),0) FROM TransactionItems WHERE transaction_id=t.id) as total_items
            FROM Transactions t
            JOIN Clients c ON t.client_id = c.id
            WHERE 1=1
        `;
        const request = pool.request();
        if (client_id) {
            query += ' AND t.client_id = @client_id';
            request.input('client_id', sql.Int, client_id);
        }
        if (type) {
            query += ' AND t.type = @type';
            request.input('type', sql.NVarChar, type);
        }
        if (from_date) {
            query += ' AND t.transaction_date >= @from_date';
            request.input('from_date', sql.DateTime, new Date(from_date));
        }
        if (to_date) {
            query += ' AND t.transaction_date <= @to_date';
            request.input('to_date', sql.DateTime, new Date(to_date + 'T23:59:59'));
        }
        query += ' ORDER BY t.transaction_date DESC';
        const result = await request.query(query);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/transactions/:id', async (req, res) => {
    try {
        const txResult = await pool.request()
            .input('id', sql.Int, req.params.id)
            .query(`
                SELECT t.*, c.name as client_name, c.company as client_company, c.phone as client_phone
                FROM Transactions t
                JOIN Clients c ON t.client_id = c.id
                WHERE t.id = @id
            `);
        if (txResult.recordset.length === 0) return res.status(404).json({ error: 'Transaction not found' });

        const itemsResult = await pool.request()
            .input('id', sql.Int, req.params.id)
            .query(`
                SELECT ti.*, p.name as product_name, p.category as product_category
                FROM TransactionItems ti
                JOIN Products p ON ti.product_id = p.id
                WHERE ti.transaction_id = @id
            `);

        const transaction = txResult.recordset[0];
        transaction.items = itemsResult.recordset;
        res.json(transaction);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/transactions', async (req, res) => {
    try {
        const { client_id, type, notes, items } = req.body;
        if (!client_id) return res.status(400).json({ error: 'Client is required' });
        if (!type || !['Receive', 'Deliver'].includes(type)) return res.status(400).json({ error: 'Invalid transaction type' });
        if (!items || items.length === 0) return res.status(400).json({ error: 'At least one item is required' });

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const txResult = await transaction.request()
                .input('client_id', sql.Int, client_id)
                .input('type', sql.NVarChar, type)
                .input('notes', sql.NVarChar, notes || null)
                .query('INSERT INTO Transactions (client_id, type, notes) OUTPUT INSERTED.* VALUES (@client_id, @type, @notes)');

            const txId = txResult.recordset[0].id;

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                await transaction.request()
                    .input(`product_id_${i}`, sql.Int, item.product_id)
                    .input(`quantity_${i}`, sql.Int, item.quantity)
                    .input(`tx_id_${i}`, sql.Int, txId)
                    .query(`INSERT INTO TransactionItems (transaction_id, product_id, quantity) VALUES (@tx_id_${i}, @product_id_${i}, @quantity_${i})`);

                // Update stock: Receive adds, Deliver subtracts
                const stockChange = type === 'Receive' ? item.quantity : -item.quantity;
                await transaction.request()
                    .input(`pid_${i}`, sql.Int, item.product_id)
                    .input(`sc_${i}`, sql.Int, stockChange)
                    .query(`UPDATE Products SET current_stock = current_stock + @sc_${i} WHERE id = @pid_${i}`);
            }

            await transaction.commit();

            // Fetch complete transaction
            const fullTx = await pool.request()
                .input('id', sql.Int, txId)
                .query(`
                    SELECT t.*, c.name as client_name
                    FROM Transactions t JOIN Clients c ON t.client_id = c.id
                    WHERE t.id = @id
                `);
            res.status(201).json(fullTx.recordset[0]);
        } catch (err) {
            await transaction.rollback();
            throw err;
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/transactions/:id', async (req, res) => {
    try {
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        try {
            // Reverse stock changes
            const items = await transaction.request()
                .input('id', sql.Int, req.params.id)
                .query(`
                    SELECT ti.product_id, ti.quantity, t.type
                    FROM TransactionItems ti
                    JOIN Transactions t ON ti.transaction_id = t.id
                    WHERE ti.transaction_id = @id
                `);

            for (let i = 0; i < items.recordset.length; i++) {
                const item = items.recordset[i];
                const reversal = item.type === 'Receive' ? -item.quantity : item.quantity;
                await transaction.request()
                    .input(`pid_${i}`, sql.Int, item.product_id)
                    .input(`rv_${i}`, sql.Int, reversal)
                    .query(`UPDATE Products SET current_stock = current_stock + @rv_${i} WHERE id = @pid_${i}`);
            }

            await transaction.request()
                .input('txid', sql.Int, req.params.id)
                .query('DELETE FROM Transactions WHERE id = @txid');

            await transaction.commit();
            res.json({ success: true });
        } catch (err) {
            await transaction.rollback();
            throw err;
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =============================================
// API ROUTES — DASHBOARD
// =============================================
app.get('/api/dashboard/stats', async (req, res) => {
    try {
        const stats = await pool.request().query(`
            SELECT
                (SELECT COUNT(*) FROM Clients) as total_clients,
                (SELECT COUNT(*) FROM Transactions) as total_transactions,
                (SELECT COUNT(*) FROM Transactions WHERE type='Receive') as total_receive,
                (SELECT COUNT(*) FROM Transactions WHERE type='Deliver') as total_deliver,
                (SELECT ISNULL(SUM(ti.quantity),0) FROM TransactionItems ti JOIN Transactions t ON ti.transaction_id=t.id WHERE t.type='Receive') as total_items_received,
                (SELECT ISNULL(SUM(ti.quantity),0) FROM TransactionItems ti JOIN Transactions t ON ti.transaction_id=t.id WHERE t.type='Deliver') as total_items_delivered,
                (SELECT COUNT(*) FROM Products) as total_products
        `);
        res.json(stats.recordset[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/dashboard/recent', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT TOP 10 t.*, c.name as client_name, c.company as client_company,
                (SELECT ISNULL(SUM(quantity),0) FROM TransactionItems WHERE transaction_id=t.id) as total_items
            FROM Transactions t
            JOIN Clients c ON t.client_id = c.id
            ORDER BY t.transaction_date DESC
        `);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/dashboard/top-products', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT TOP 8 p.name, p.category,
                ISNULL(SUM(ti.quantity),0) as total_movement
            FROM Products p
            LEFT JOIN TransactionItems ti ON p.id = ti.product_id
            GROUP BY p.id, p.name, p.category
            ORDER BY total_movement DESC
        `);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/dashboard/top-clients', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT TOP 5 c.name, c.company,
                (SELECT COUNT(*) FROM Transactions WHERE client_id = c.id) as transaction_count,
                ISNULL((SELECT SUM(ti.quantity) FROM Transactions t JOIN TransactionItems ti ON t.id = ti.transaction_id WHERE t.client_id = c.id AND t.type='Receive'), 0) as received,
                ISNULL((SELECT SUM(ti.quantity) FROM Transactions t JOIN TransactionItems ti ON t.id = ti.transaction_id WHERE t.client_id = c.id AND t.type='Deliver'), 0) as delivered
            FROM Clients c
            ORDER BY transaction_count DESC
        `);
        res.json(result.recordset);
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
const PORT = process.env.PORT || 3000;

connectDB().then(() => {
    app.listen(PORT, () => {
        console.log(`🚀 Server running at http://localhost:${PORT}`);
    });
});
