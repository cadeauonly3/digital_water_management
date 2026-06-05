require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { Pool } = require('pg');
const { ensureDefaultAdmin } = require('../../backend/lib/bootstrap');

const app = express();
const PORT = process.env.PORT || 4000;

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'water_monitor',
});

app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:3000'],
  credentials: true,
}));
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true }));

app.use((req, res, next) => {
  req.pool = pool;
  next();
});

app.use('/api/admin/auth', require('./routes/auth')(pool));
app.use('/api/admin/dashboard', require('./routes/dashboard')(pool));
app.use('/api/admin/devices', require('./routes/devices')(pool));
app.use('/api/admin/reports', require('./routes/reports')(pool));
app.use('/api/admin/districts', require('./routes/districts')(pool));
app.use('/api/admin/payments', require('./routes/payments')(pool));
app.use('/api/admin/settings', require('./routes/settings')(pool));
app.use('/api/admin/users', require('./routes/users')(pool));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

async function startServer() {
  try {
    await ensureDefaultAdmin(pool);
    console.log('Default admin ensured: admin@water.gov / admin123');
  } catch (error) {
    console.error('Default admin bootstrap failed:', error.message);
  }

  app.listen(PORT, () => {
    console.log(`Admin System API running on http://localhost:${PORT}`);
    console.log(`Database: ${process.env.DB_NAME || 'water_monitor'}`);
  });
}

startServer();
