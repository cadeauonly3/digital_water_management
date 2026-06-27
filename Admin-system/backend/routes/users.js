const express = require('express');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'admin-system-secret-key-change-in-production';

module.exports = (pool) => {
  const router = express.Router();

  // Middleware to verify admin token
  const verifyAdminToken = async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      if (!token) {
        return res.status(401).json({ error: 'Missing token' });
      }

      const payload = jwt.verify(token, JWT_SECRET);
      if (payload.role !== 'admin') {
        return res.status(403).json({ error: 'Admin access required' });
      }

      req.adminId = payload.sub;
      next();
    } catch (error) {
      res.status(401).json({ error: 'Invalid token' });
    }
  };

  // GET / - List all users (with optional search)
  router.get('/', verifyAdminToken, async (req, res) => {
    try {
      const { q } = req.query;

      let queryStr = `
        SELECT 
          u.customer_id as "customerId",
          u.name,
          u.email,
          u.phone,
          u.location,
          u.total_liters as "totalLiters",
          COUNT(d.device_id) as "assignedTaps"
        FROM users u
        LEFT JOIN devices d ON u.customer_id = d.customer_id AND d.customer_id IS NOT NULL
      `;
      const params = [];

      if (q && q.trim()) {
        const searchTerm = `%${q.trim()}%`;
        queryStr += `
          WHERE 
            u.name ILIKE $1 OR 
            u.email ILIKE $1 OR 
            u.phone ILIKE $1 OR
            u.customer_id ILIKE $1
        `;
        params.push(searchTerm);
      }

      queryStr += `
        GROUP BY u.customer_id, u.name, u.email, u.phone, u.location, u.total_liters
        ORDER BY u.name ASC
        LIMIT 100
      `;

      const result = await pool.query(queryStr, params);
      res.json({ users: result.rows });
    } catch (error) {
      console.error('User list error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // GET /search?q= - Search for users by name, email, phone, or customerId
  router.get('/search', verifyAdminToken, async (req, res) => {
    try {
      const { q } = req.query;
      if (!q || !q.trim()) {
        return res.status(400).json({ error: 'Search query required' });
      }

      const searchTerm = `%${q.trim()}%`;

      const result = await pool.query(
        `SELECT 
          u.customer_id as "customerId",
          u.name,
          u.email,
          u.phone,
          u.location,
          u.total_liters as "totalLiters",
          COUNT(d.device_id) as "assignedTaps"
        FROM users u
        LEFT JOIN devices d ON u.customer_id = d.customer_id AND d.customer_id IS NOT NULL
        WHERE 
          u.name ILIKE $1 OR 
          u.email ILIKE $1 OR 
          u.phone ILIKE $1 OR
          u.customer_id ILIKE $1
        GROUP BY u.customer_id, u.name, u.email, u.phone, u.location, u.total_liters
        ORDER BY u.name ASC
        LIMIT 50`,
        [searchTerm]
      );

      res.json({ users: result.rows });
    } catch (error) {
      console.error('User search error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // GET /:customerId - Get full user details with taps, usage, and payment history
  router.get('/:customerId', verifyAdminToken, async (req, res) => {
    try {
      const { customerId } = req.params;

      // Fetch user details with location info
      const userResult = await pool.query(
        `SELECT 
          u.customer_id as "customerId",
          u.name,
          u.email,
          u.phone,
          u.location,
          u.house_number as "houseNumber",
          u.total_liters as "totalLiters",
          u.price_per_liter as "pricePerLiter",
          u.payment_status as "paymentStatus",
          u.monthly_bill as "monthlyBill",
          u.balance,
          u.valve_status as "valveStatus",
          u.device_online as "deviceOnline",
          u.created_at as "createdAt"
        FROM users u
        WHERE u.customer_id = $1`,
        [customerId]
      );

      if (userResult.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      const user = userResult.rows[0];

      // Extract location hierarchy from location field (format: "province/district/sector" or similar)
      const locationParts = user.location ? user.location.split('/') : [];
      user.province = locationParts[0] || null;
      user.district = locationParts[1] || null;
      user.sector = locationParts[2] || null;

      // Fetch assigned taps
      const tapsResult = await pool.query(
        `SELECT 
          d.device_id as "deviceId",
          d.tap_name as "tapName",
          d.dispensed_liters as "dispensedLiters",
          d.online,
          d.current_valve_state as "currentValveState",
          d.manual_closed as "manualClosed",
          d.personal_pin as "personalPin",
          d.flow_rate_lpm as "flowRateLpm",
          d.liters_per_jerrycan as "litersPerJerrycan"
        FROM devices d
        WHERE d.customer_id = $1
        ORDER BY d.created_at DESC`,
        [customerId]
      );

      user.taps = tapsResult.rows;

      // Fetch monthly usage from monthly_usage table
      const currentMonth = new Date().toISOString().slice(0, 7);
      const monthlyResult = await pool.query(
        `SELECT 
          COALESCE(SUM(liters), 0) as "monthlyUsage"
        FROM monthly_usage
        WHERE customer_id = $1 AND month = $2`,
        [customerId, currentMonth]
      );

      user.monthlyUsage = parseFloat(monthlyResult.rows[0]?.monthlyUsage || 0);
      user.estimatedBill = user.monthlyUsage * user.pricePerLiter / 1000;

      // Fetch recent payment history
      const paymentsResult = await pool.query(
        `SELECT 
          id,
          amount_paid as "amount",
          paid_at as "paidAt"
        FROM payments
        WHERE customer_id = $1
        ORDER BY paid_at DESC
        LIMIT 10`,
        [customerId]
      );

      user.paymentHistory = paymentsResult.rows;

      res.json({ user });
    } catch (error) {
      console.error('User detail fetch error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // DELETE /:customerId - Delete user and unassign their devices
  router.delete('/:customerId', verifyAdminToken, async (req, res) => {
    const client = await pool.connect();
    let didRelease = false;
    const release = () => { if (!didRelease) { didRelease = true; client.release(); } };
    try {
      const { customerId } = req.params;

      const userCheck = await client.query('SELECT customer_id FROM users WHERE customer_id = $1', [customerId]);
      if (userCheck.rows.length === 0) {
        release();
        return res.status(404).json({ error: 'User not found' });
      }

      await client.query('BEGIN');

      await client.query(
        `UPDATE devices SET customer_id = NULL, tap_name = NULL, personal_pin = NULL,
         dispensed_liters = 0, dispensed_cost = 0, current_valve_state = 'CLOSED'
         WHERE customer_id = $1`,
        [customerId]
      );

      await client.query('DELETE FROM device_telemetry WHERE customer_id = $1', [customerId]);
      await client.query('DELETE FROM device_commands WHERE customer_id = $1', [customerId]);
      await client.query('DELETE FROM monthly_usage WHERE customer_id = $1', [customerId]);
      await client.query('DELETE FROM bills WHERE customer_id = $1', [customerId]);
      await client.query('DELETE FROM payments WHERE customer_id = $1', [customerId]);
      await client.query('DELETE FROM notifications WHERE customer_id = $1', [customerId]);
      await client.query('DELETE FROM water_balance WHERE customer_id = $1', [customerId]);
      await client.query('DELETE FROM water_purchases WHERE customer_id = $1', [customerId]);

      // Delete water shares where this user is the sharer or the share recipient
      await client.query('DELETE FROM shared_device_access WHERE customer_id = $1', [customerId]);
      await client.query('DELETE FROM water_shares WHERE from_customer_id = $1 OR to_customer_id = $1', [customerId]);
      await client.query('DELETE FROM auth_users WHERE customer_id = $1', [customerId]);
      await client.query('DELETE FROM users WHERE customer_id = $1', [customerId]);

      await client.query('COMMIT');
      release();
      res.json({ message: 'User deleted successfully' });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      release();
      console.error('User delete error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
