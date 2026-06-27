const { Pool } = require('pg');
const pool = new Pool({
  user: 'postgres', password: 'postgres', host: 'localhost', port: 5432, database: 'water_monitor',
});
(async () => {
  try {
    const r = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'devices'");
    console.log('devices columns:', r.rows.map(c => c.column_name).join(', '));
    const r2 = await pool.query("SELECT * FROM devices LIMIT 1");
    console.log('sample device:', JSON.stringify(r2.rows[0], null, 2));
  } catch(e) {
    console.log('Error:', e.message);
  }
  await pool.end();
})();
