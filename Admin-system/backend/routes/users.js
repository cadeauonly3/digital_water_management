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

      // Fetch monthly usage
      const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM format
      const monthlyResult = await pool.query(
        `SELECT 
          COALESCE(SUM(CAST(sensor_payload->>'liters' AS DECIMAL)), 0) as "monthlyUsage"
        FROM devices d
        WHERE d.customer_id = $1
          AND d.sensor_payload->>'timestamp' LIKE $2`,
        [customerId, currentMonth + '%']
      );

      user.monthlyUsage = parseInt(monthlyResult.rows[0]?.monthlyUsage || 0);
      user.estimatedBill = user.monthlyUsage * user.pricePerLiter / 1000;

      // Fetch recent payment history
      const paymentsResult = await pool.query(
        `SELECT 
          id,
          amount,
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

  return router;
};
