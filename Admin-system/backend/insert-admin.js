require('dotenv').config();
const { Pool } = require('pg');
const { ensureDefaultAdmin } = require('../../backend/lib/bootstrap');

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'water_monitor',
});

async function insertAdmin() {
  try {
    await ensureDefaultAdmin(pool);
    console.log('Admin credentials ensured.');
    console.log('Email: admin@example.com');
    console.log('Password: postgres');
  } catch (error) {
    console.error('Failed to ensure admin credentials:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

insertAdmin();
