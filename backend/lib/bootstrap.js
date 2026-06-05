const bcrypt = require('bcryptjs');

async function ensureDefaultAdmin(pool) {
  const email = 'admin@example.com';
  const passwordHash = await bcrypt.hash('postgres', 10);

  await pool.query(
    `INSERT INTO auth_users (id, email, password_hash, role, customer_id, name, created_at, updated_at)
     VALUES ($1, $2, $3, 'admin', NULL, $4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT (email) DO UPDATE
     SET password_hash = CASE
           WHEN auth_users.role = 'admin' THEN EXCLUDED.password_hash
           ELSE auth_users.password_hash
         END,
         role = CASE
           WHEN auth_users.role = 'admin' THEN 'admin'
           ELSE auth_users.role
         END,
         name = EXCLUDED.name,
         updated_at = CURRENT_TIMESTAMP`,
    ['admin-001', email, passwordHash, 'System Administrator']
  );
}

module.exports = {
  ensureDefaultAdmin,
};
