const express = require('express');
const bcrypt = require('bcryptjs');
const { registerWaterUser } = require('../lib/registerUser');
const { requireAdmin, requireAuth, requireCustomerOrAdmin } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  // Get user by customer ID
  router.get('/:customerId', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId } = req.params;
      const result = await pool.query(`
        SELECT u.*, s.name as sector_name, ld.name as district_name, p.name as province_name
        FROM users u
        LEFT JOIN sectors s ON s.id = u.sector_id
        LEFT JOIN location_districts ld ON ld.id = s.district_id
        LEFT JOIN provinces p ON p.id = ld.province_id
        WHERE u.customer_id = $1
      `, [customerId]);
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      const user = result.rows[0];

      // Get taps (devices) for this user
      const tapsResult = await pool.query(
        'SELECT device_id, tap_name, allowed_liters, dispensed_liters, dispensed_cost, current_valve_state FROM devices WHERE customer_id = $1 ORDER BY created_at ASC',
        [customerId]
      );
      const tapIds = tapsResult.rows.map(row => row.device_id);

      // Get monthly usage
      const usageResult = await pool.query(
        'SELECT month, day, liters FROM monthly_usage WHERE customer_id = $1 ORDER BY month, day',
        [customerId]
      );

      const monthlyUsage = {};
      usageResult.rows.forEach(row => {
        if (!monthlyUsage[row.month]) monthlyUsage[row.month] = {};
        monthlyUsage[row.month][row.day] = { liters: parseFloat(row.liters) };
      });

      res.json({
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
        tapIds,
        tapDetails: tapsResult.rows.map((row) => ({
          deviceId: row.device_id,
          tapName: row.tap_name,
          allowedLiters: row.allowed_liters === null ? null : parseFloat(row.allowed_liters),
          dispensedLiters: parseFloat(row.dispensed_liters || 0),
          dispensedCost: parseFloat(row.dispensed_cost || 0),
          currentValveState: row.current_valve_state,
        })),
        paymentStatus: user.payment_status,
        valveStatus: user.valve_status,
        valveCommand: user.valve_command,
        pricePerLiter: parseFloat(user.price_per_liter),
        totalLiters: parseFloat(user.total_liters),
        lastNotifiedLiters: parseFloat(user.last_notified_liters),
        balance: parseFloat(user.balance),
        monthlyBill: parseFloat(user.monthly_bill),
        currentMonth: user.current_month,
        latestTransactionId: user.latest_transaction_id,
        deviceOnline: user.device_online,
        lastDeviceSyncAt: user.last_device_sync_at,
        updatedAt: user.updated_at.getTime(),
        monthlyUsage,
      });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get user by UID
  router.get('/uid/:uid', requireAuth, async (req, res) => {
    try {
      const { uid } = req.params;
      if (req.auth.role !== 'admin' && req.auth.sub !== uid) {
        return res.status(403).json({ error: 'You are not allowed to access this user profile' });
      }

      const result = await pool.query('SELECT customer_id FROM users WHERE uid = $1', [uid]);

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      const customerId = result.rows[0].customer_id;
      res.redirect(`/api/users/${customerId}`);
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get all users (admin)
  router.get('/', requireAdmin, async (req, res) => {
    try {
      const result = await pool.query('SELECT * FROM users ORDER BY created_at DESC');
      const users = result.rows.map(user => ({
        customerId: user.customer_id,
        name: user.name,
        email: user.email,
        location: user.location,
        deviceId: user.device_id,
        phone: user.phone,
        paymentStatus: user.payment_status,
        valveStatus: user.valve_status,
        totalLiters: parseFloat(user.total_liters || 0),
        balance: parseFloat(user.balance || 0),
        deviceOnline: user.device_online,
        monthlyBill: parseFloat(user.monthly_bill),
        updatedAt: user.updated_at.getTime(),
      }));
      res.json(users);
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Register new user
  router.post('/register', async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const customerId = await registerWaterUser(client, req.body);

      await client.query('COMMIT');

      res.status(201).json({
        customerId,
        message: 'User registered successfully',
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  // Update user
  router.put('/:customerId', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId } = req.params;
      const safeUserFields = new Set(['name', 'phone', 'location', 'houseNumber', 'sectorId', 'email']);
      const isAdmin = req.auth?.role === 'admin';
      const updates = isAdmin
        ? req.body
        : Object.fromEntries(Object.entries(req.body).filter(([key]) => safeUserFields.has(key)));

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'No allowed fields were provided for update' });
      }

      let query = 'UPDATE users SET ';
      const values = [];
      const fields = [];
      let paramCount = 1;

      Object.keys(updates).forEach(key => {
        const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
        fields.push(`${dbKey} = $${paramCount}`);
        values.push(updates[key]);
        paramCount++;
      });

      fields.push(`updated_at = CURRENT_TIMESTAMP`);
      values.push(customerId);

      query += fields.join(', ') + ` WHERE customer_id = $${paramCount}`;

      const result = await pool.query(query, values);

      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      res.json({ message: 'User updated successfully' });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Link a tap to a customer
  router.post('/:customerId/taps', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId } = req.params;
      const { tapId, tapName, personalPin } = req.body;
      const normalizedTapId = tapId?.trim()?.toUpperCase();

      if (!normalizedTapId) {
        return res.status(400).json({ error: 'Enter a valid watering tap ID' });
      }

      if (personalPin !== undefined && personalPin !== null) {
        const normalizedPin = String(personalPin).trim();
        if (normalizedPin && !/^\d{4,10}$/.test(normalizedPin)) {
          return res.status(400).json({ error: 'Personal tap PIN must be 4 to 10 digits' });
        }
      }

      const userResult = await pool.query('SELECT device_id FROM users WHERE customer_id = $1', [customerId]);
      if (userResult.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      // Check if device exists and is admin_registered
      const deviceCheck = await pool.query(
        'SELECT customer_id, admin_registered FROM devices WHERE device_id = $1',
        [normalizedTapId]
      );

      if (deviceCheck.rows.length > 0) {
        if (deviceCheck.rows[0].customer_id && deviceCheck.rows[0].customer_id !== customerId) {
          return res.status(409).json({ error: 'This watering tap is already linked to another account' });
        }
      } else {
        return res.status(400).json({ error: 'This tap ID is not registered in the system. Contact the water administration to register this tap.' });
      }

      if (!deviceCheck.rows[0].admin_registered) {
        return res.status(400).json({ error: 'This tap has not been approved by the water administration yet.' });
      }

      await pool.query(
        `INSERT INTO devices (device_id, customer_id, online, last_seen, firmware_version, tap_name, personal_pin)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (device_id) DO UPDATE
         SET customer_id = EXCLUDED.customer_id,
             online = EXCLUDED.online,
             last_seen = EXCLUDED.last_seen,
             firmware_version = COALESCE(devices.firmware_version, EXCLUDED.firmware_version),
             tap_name = COALESCE(EXCLUDED.tap_name, devices.tap_name),
             personal_pin = COALESCE(EXCLUDED.personal_pin, devices.personal_pin),
             updated_at = CURRENT_TIMESTAMP`,
        [normalizedTapId, customerId, false, Date.now(), 'pending-link', tapName?.trim() || null, personalPin?.trim() || null]
      );

      const currentDeviceId = userResult.rows[0].device_id;
      await pool.query(
        `UPDATE users
         SET device_id = COALESCE(device_id, $1),
             device_online = false,
             updated_at = CURRENT_TIMESTAMP
         WHERE customer_id = $2`,
        [currentDeviceId || normalizedTapId, customerId]
      );

      res.status(201).json({ message: 'Tap linked successfully', tapId: normalizedTapId });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Unlink a tap from a customer
  router.patch('/:customerId/taps/:tapId', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId, tapId } = req.params;
      const normalizedTapId = decodeURIComponent(tapId).trim().toUpperCase();
      const { tapName, personalPin } = req.body;

      if (personalPin !== undefined && personalPin !== null) {
        const normalizedPin = String(personalPin).trim();
        if (normalizedPin && !/^\d{4,10}$/.test(normalizedPin)) {
          return res.status(400).json({ error: 'Personal tap PIN must be 4 to 10 digits' });
        }
      }

      const result = await pool.query(
        `UPDATE devices
         SET tap_name = COALESCE($1, tap_name),
             personal_pin = CASE
               WHEN $2::text IS NULL THEN personal_pin
               WHEN trim($2::text) = '' THEN NULL
               ELSE trim($2::text)
             END,
             updated_at = CURRENT_TIMESTAMP
         WHERE device_id = $3 AND customer_id = $4
         RETURNING device_id, tap_name, personal_pin`,
        [tapName?.trim() || null, personalPin ?? null, normalizedTapId, customerId]
      );

      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'This watering tap is not linked to your account' });
      }

      res.json({
        message: 'Tap details updated successfully',
        tap: {
          deviceId: result.rows[0].device_id,
          tapName: result.rows[0].tap_name,
          personalPinProtected: !!result.rows[0].personal_pin,
        },
      });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.delete('/:customerId/taps/:tapId', requireCustomerOrAdmin, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { customerId, tapId } = req.params;
      const decodedTapId = decodeURIComponent(tapId);
      const normalizedTapId = decodedTapId.trim().toUpperCase();
      
      console.log(`[DELETE TAP] Attempting to remove tap. customerId=${customerId}, rawTapId=${tapId}, decodedTapId=${decodedTapId}, normalizedTapId=${normalizedTapId}`);
      const deviceResult = await client.query(
        'SELECT device_id FROM devices WHERE device_id = $1 AND customer_id = $2',
        [normalizedTapId, customerId]
      );

      console.log(`[DELETE TAP] Device query result:`, deviceResult.rows);

      if (deviceResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'This watering tap is not linked to your account' });
      }

      await client.query(
        `UPDATE devices
         SET customer_id = NULL,
             tap_name = NULL,
             personal_pin = NULL,
             current_valve_state = 'CLOSED',
             updated_at = CURRENT_TIMESTAMP
         WHERE device_id = $1`,
        [normalizedTapId]
      );

      console.log(`[DELETE TAP] Device unlisted successfully`);

      const remainingDevices = await client.query(
        'SELECT device_id FROM devices WHERE customer_id = $1 AND device_id <> $2 ORDER BY created_at ASC',
        [customerId, normalizedTapId]
      );

      console.log(`[DELETE TAP] Remaining devices:`, remainingDevices.rows);

      const nextPrimary = remainingDevices.rows[0]?.device_id || null;
      await client.query(
        'UPDATE users SET device_id = $1, updated_at = CURRENT_TIMESTAMP WHERE customer_id = $2 AND device_id = $3',
        [nextPrimary, customerId, normalizedTapId]
      );

      console.log(`[DELETE TAP] User updated with new primary device:`, nextPrimary);

      await client.query('COMMIT');
      console.log(`[DELETE TAP] Transaction committed successfully`);
      res.json({ message: 'Tap unlinked successfully' });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  // Change password
  router.put('/:customerId/password', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId } = req.params;
      const { oldPassword, newPassword } = req.body;

      if (!oldPassword || !newPassword) {
        return res.status(400).json({ error: 'Old password and new password are required' });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters' });
      }

      const userResult = await pool.query('SELECT password_hash FROM users WHERE customer_id = $1', [customerId]);
      if (userResult.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      const user = userResult.rows[0];
      const isPasswordValid = await bcrypt.compare(oldPassword, user.password_hash);
      if (!isPasswordValid) {
        return res.status(401).json({ error: 'Current password is incorrect' });
      }

      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await pool.query('UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE customer_id = $2', [hashedPassword, customerId]);

      res.json({ message: 'Password changed successfully' });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Subscribe to user changes (webhook/polling endpoint)
  router.get('/:customerId/subscribe', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId } = req.params;
      const result = await pool.query(`
        SELECT u.*, s.name as sector_name, ld.name as district_name, p.name as province_name
        FROM users u
        LEFT JOIN sectors s ON s.id = u.sector_id
        LEFT JOIN location_districts ld ON ld.id = s.district_id
        LEFT JOIN provinces p ON p.id = ld.province_id
        WHERE u.customer_id = $1
      `, [customerId]);

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      const user = result.rows[0];

      // Get taps
      const tapsResult = await pool.query('SELECT device_id FROM devices WHERE customer_id = $1', [customerId]);
      const tapIds = tapsResult.rows.map(row => row.device_id);

      // Get monthly usage
      const usageResult = await pool.query(
        'SELECT month, day, liters FROM monthly_usage WHERE customer_id = $1 ORDER BY month, day',
        [customerId]
      );

      const monthlyUsage = {};
      usageResult.rows.forEach(row => {
        if (!monthlyUsage[row.month]) monthlyUsage[row.month] = {};
        monthlyUsage[row.month][row.day] = { liters: parseFloat(row.liters) };
      });

      res.json({
        customerId: user.customer_id,
        name: user.name,
        phone: user.phone,
        paymentStatus: user.payment_status,
        valveStatus: user.valve_status,
        valveCommand: user.valve_command,
        tapIds,
        monthlyUsage,
        deviceOnline: user.device_online,
        updatedAt: user.updated_at.getTime(),
      });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
