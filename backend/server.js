require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { Pool } = require('pg');
const cron = require('node-cron');
const { ensureDefaultAdmin } = require('./lib/bootstrap');

const app = express();
const PORT = process.env.PORT || 3000;

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'water_monitor',
});

app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

app.use('/api/auth', require('./routes/auth')(pool));
app.use('/api/users', require('./routes/users')(pool));
app.use('/api/payments', require('./routes/payments')(pool));
app.use('/api/notifications', require('./routes/notifications')(pool));
app.use('/api/bills', require('./routes/bills')(pool));
app.use('/api/devices', require('./routes/devices')(pool));
app.use('/api/settings', require('./routes/settings')(pool));
app.use('/api/locations', require('./routes/locations')(pool));
app.use('/api/shares', require('./routes/shares')(pool));
app.use('/api/prepaid', require('./routes/prepaid')(pool));
app.use('/api/statistics', require('./routes/statistics')(pool));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

cron.schedule('0 5 1 * *', async () => {
  console.log('Running monthly bill generation...');
  try {
    await require('./jobs/generateMonthlyBills')(pool);
    console.log('Monthly bills generated successfully');
  } catch (error) {
    console.error('Error generating monthly bills:', error);
  }
});

async function startServer() {
  try {
    await ensureDefaultAdmin(pool);
    console.log('Default admin ensured: admin@water.gov / admin123');
  } catch (error) {
    console.error('Default admin bootstrap failed:', error.message);
  }

  const server = app.listen(PORT, () => {
    console.log(`Smart Water Backend API running on http://localhost:${PORT}`);
    console.log(`Database: ${process.env.DB_NAME || 'water_monitor'}`);
  });

  process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully...');
    server.close(async () => {
      await pool.end();
      console.log('Server closed');
      process.exit(0);
    });
  });
}

startServer();

module.exports = { pool, app };
