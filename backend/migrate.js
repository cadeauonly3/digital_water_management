require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'water_monitor',
});

async function migrate() {
  try {
    console.log('Starting database migration...');
    const schemaPath = path.join(__dirname, '..', 'firebase', 'db_schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf-8');

    await pool.query(schema);

    // Run shares migration
    const sharesSchemaPath = path.join(__dirname, '..', 'firebase', 'migration_shares.sql');
    const sharesSchema = fs.readFileSync(sharesSchemaPath, 'utf-8');
    await pool.query(sharesSchema);

    console.log('Database migration completed successfully.');
    await pool.end();
  } catch (error) {
    console.error('Migration failed:', error.message);
    process.exit(1);
  }
}

migrate();
