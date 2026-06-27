const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { registerWaterUser } = require('../lib/registerUser');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

module.exports = (pool) => {
  const router = express.Router();
  const JWT_SECRET = process.env.JWT_SECRET;
  if (!JWT_SECRET) {
    console.error('CRITICAL: JWT_SECRET not set in environment variables');
    process.exit(1);
  }

  async function passwordMatches(password, passwordHash) {
    if (!passwordHash) return false;
    try {
      return await bcrypt.compare(password, passwordHash);
    } catch (error) {
      console.error('Password compare error:', error.message);
      return false;
    }
  }

  function createToken(authUser) {
    return jwt.sign(
      {
        sub: authUser.id,
        role: authUser.role,
        email: authUser.email,
        customerId: authUser.customer_id,
      },
      JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '1d' }
    );
  }

  async function buildAuthResponse(authUser) {
    const token = createToken(authUser);
    const result = {
      token,
      user: {
        id: authUser.id,
        uid: authUser.id,
        email: authUser.email,
        role: authUser.role,
        customerId: authUser.customer_id,
      },
    };

    if (authUser.role === 'user' && authUser.customer_id) {
      const waterUserResult = await pool.query('SELECT customer_id FROM users WHERE customer_id = $1', [
        authUser.customer_id,
      ]);

      if (waterUserResult.rows.length > 0) {
        const userResponse = await pool.query(`
          SELECT u.*, s.name as sector_name, ld.name as district_name, p.name as province_name
          FROM users u
          LEFT JOIN sectors s ON s.id = u.sector_id
          LEFT JOIN location_districts ld ON ld.id = s.district_id
          LEFT JOIN provinces p ON p.id = ld.province_id
          WHERE u.customer_id = $1
        `, [authUser.customer_id]);
        const user = userResponse.rows[0];
        if (!user) {
          return result;
        }
        const tapsResult = await pool.query(
          `SELECT device_id, tap_name, allowed_liters, dispensed_liters, dispensed_cost, current_valve_state
           FROM devices WHERE customer_id = $1 ORDER BY created_at ASC`,
          [authUser.customer_id]
        );
        const usageResult = await pool.query(
          'SELECT month, day, liters FROM monthly_usage WHERE customer_id = $1 ORDER BY month, day',
          [authUser.customer_id]
        );

        const monthlyUsage = {};
        usageResult.rows.forEach((row) => {
          if (!monthlyUsage[row.month]) monthlyUsage[row.month] = {};
          monthlyUsage[row.month][row.day] = { liters: Number(row.liters) };
        });

        result.waterUser = {
          customerId: user.customer_id,
          uid: user.uid,
          email: user.email,
          name: user.name,
          phone: user.phone,
          location: user.location,
          houseNumber: user.house_number,
          sectorId: user.sector_id,
          sectorName: user.sector_name,
          districtName: user.district_name,
          provinceName: user.province_name,
          deviceId: user.device_id,
          tapIds: tapsResult.rows.map((row) => row.device_id),
          tapDetails: tapsResult.rows.map((row) => ({
            deviceId: row.device_id,
            tapName: row.tap_name,
            allowedLiters: row.allowed_liters === null ? null : Number(row.allowed_liters),
            dispensedLiters: Number(row.dispensed_liters || 0),
            dispensedCost: Number(row.dispensed_cost || 0),
            currentValveState: row.current_valve_state,
          })),
          paymentStatus: user.payment_status,
          valveStatus: user.valve_status,
          valveCommand: user.valve_command,
          pricePerLiter: Number(user.price_per_liter),
          totalLiters: Number(user.total_liters),
          lastNotifiedLiters: Number(user.last_notified_liters),
          balance: Number(user.balance),
          monthlyBill: Number(user.monthly_bill),
          currentMonth: user.current_month,
          latestTransactionId: user.latest_transaction_id,
          deviceOnline: user.device_online,
          lastDeviceSyncAt: Number(user.last_device_sync_at || 0),
          updatedAt: user.updated_at?.getTime?.() || Date.now(),
          monthlyUsage,
        };
      }
    }

    return result;
  }

  router.post('/login', async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }
      if (!EMAIL_REGEX.test(email.trim())) {
        return res.status(400).json({ error: 'Invalid email format' });
      }

      const result = await pool.query('SELECT * FROM auth_users WHERE email = $1', [email.trim().toLowerCase()]);
      const authUser = result.rows[0];

      if (!authUser) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      const matches = await passwordMatches(password, authUser.password_hash);
      if (!matches) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      res.json(await buildAuthResponse(authUser));
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.post('/register', async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { email, password, role } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }
      if (!EMAIL_REGEX.test(email.trim())) {
        return res.status(400).json({ error: 'Invalid email format' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters' });
      }

      const existing = await client.query('SELECT id FROM auth_users WHERE email = $1', [email.trim().toLowerCase()]);
      if (existing.rows.length > 0) {
        return res.status(409).json({ error: 'An account with that email already exists' });
      }

      const authUserId = `auth-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
      const passwordHash = await bcrypt.hash(password, 10);
      const normalizedRole = role === 'admin' ? 'admin' : 'user';
      let customerId = null;

      if (normalizedRole === 'user') {
        customerId = await registerWaterUser(client, {
          ...req.body,
          uid: authUserId,
          email,
        });
      }

      const insertResult = await client.query(
        `INSERT INTO auth_users (id, email, password_hash, role, customer_id)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [authUserId, email.trim().toLowerCase(), passwordHash, normalizedRole, customerId]
      );

      await client.query('COMMIT');
      res.status(201).json(await buildAuthResponse(insertResult.rows[0]));
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  router.get('/me', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      if (!token) {
        return res.status(401).json({ error: 'Missing token' });
      }

      const payload = jwt.verify(token, JWT_SECRET);
      const result = await pool.query('SELECT * FROM auth_users WHERE id = $1', [payload.sub]);
      if (result.rows.length === 0) {
        return res.status(401).json({ error: 'Invalid token' });
      }

      res.json(await buildAuthResponse(result.rows[0]));
    } catch (error) {
      console.error('Error:', error);
      res.status(401).json({ error: 'Invalid token' });
    }
  });

  return router;
};
