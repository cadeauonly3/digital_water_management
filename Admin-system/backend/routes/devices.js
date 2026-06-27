const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { requireAdmin } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  router.get('/', requireAdmin, async (req, res) => {
    try {
      const { search, status, page = 1, limit = 20 } = req.query;
      const offset = (parseInt(page) - 1) * parseInt(limit);
      let query = `
        SELECT d.*, u.name as customer_name, u.customer_id as assigned_customer_id,
          u.location, u.phone
        FROM devices d
        LEFT JOIN users u ON u.customer_id = d.customer_id
        WHERE 1=1
      `;
      const params = [];
      let paramCount = 0;

      if (search) {
        paramCount++;
        query += ` AND (d.device_id ILIKE $${paramCount} OR d.tap_name ILIKE $${paramCount})`;
        params.push(`%${search}%`);
      }

      if (status === 'registered') {
        query += ' AND d.admin_registered = true AND d.customer_id IS NULL';
      } else if (status === 'linked') {
        query += ' AND d.customer_id IS NOT NULL';
      } else if (status === 'unregistered') {
        query += ' AND (d.admin_registered = false OR d.admin_registered IS NULL)';
      }

      query += ' ORDER BY d.created_at DESC';

      const countResult = await pool.query(
        `SELECT COUNT(*) FROM (${query}) as sub`,
        params
      );

      paramCount++;
      query += ` LIMIT $${paramCount}`;
      params.push(parseInt(limit));
      paramCount++;
      query += ` OFFSET $${paramCount}`;
      params.push(offset);

      const result = await pool.query(query, params);
      const total = parseInt(countResult.rows[0].count);

      res.json({
        devices: result.rows.map(d => ({
          deviceId: d.device_id,
          customerId: d.customer_id,
          tapName: d.tap_name,
          online: d.online,
          lastSeen: d.last_seen,
          allowedLiters: d.allowed_liters === null ? null : parseFloat(d.allowed_liters),
          dispensedLiters: parseFloat(d.dispensed_liters || 0),
          dispensedCost: parseFloat(d.dispensed_cost || 0),
          adminRegistered: d.admin_registered,
          pinProtected: !!d.personal_pin,
          customerName: d.customer_name,
          assignedCustomerId: d.assigned_customer_id,
          location: d.location,
          phone: d.phone,
          currentValveState: d.current_valve_state,
          createdAt: d.created_at,
        })),
        total,
        page: parseInt(page),
        totalPages: Math.ceil(total / parseInt(limit)),
      });
    } catch (error) {
      console.error('Devices list error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.post('/', requireAdmin, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { deviceId, tapName } = req.body;

      if (!deviceId || !deviceId.trim()) {
        return res.status(400).json({ error: 'Device ID is required' });
      }

      const normalizedId = deviceId.trim().toUpperCase();

      // Generate device API key
      const apiKey = crypto.randomBytes(32).toString('hex');
      const apiKeyHash = crypto.createHash('sha256').update(apiKey).digest('hex');

      const existing = await client.query('SELECT device_id FROM devices WHERE device_id = $1', [normalizedId]);

      if (existing.rows.length > 0) {
        await client.query(
          `UPDATE devices SET admin_registered = true,
            tap_name = COALESCE($1, tap_name),
            updated_at = CURRENT_TIMESTAMP
           WHERE device_id = $2`,
          [tapName?.trim() || null, normalizedId]
        );
      } else {
        await client.query(
          `INSERT INTO devices (device_id, tap_name, online, admin_registered, current_valve_state)
           VALUES ($1, $2, false, true, 'CLOSED')`,
          [normalizedId, tapName?.trim() || null]
        );
      }

      // Store API key hash
      await client.query(
        `INSERT INTO device_auth_users (device_id, auth_token)
         VALUES ($1, $2)
         ON CONFLICT (device_id) DO UPDATE SET auth_token = EXCLUDED.auth_token`,
        [normalizedId, apiKeyHash]
      );

      await client.query('COMMIT');
      res.status(201).json({
        message: 'Device registered successfully',
        deviceId: normalizedId,
        apiKey,
        warning: 'Save this API key - it will not be shown again',
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Device create error:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  router.put('/:deviceId', requireAdmin, async (req, res) => {
    try {
      const { deviceId } = req.params;
      const { tapName, allowedLiters, autoCloseEnabled, personalPin } = req.body;

      let pinHash = undefined;
      if (personalPin !== undefined) {
        const normalizedPin = String(personalPin).trim();
        if (normalizedPin && !/^\d{4,10}$/.test(normalizedPin)) {
          return res.status(400).json({ error: 'Personal PIN must be 4 to 10 digits' });
        }
        pinHash = normalizedPin ? await bcrypt.hash(normalizedPin, 10) : null;
      }

      const result = await pool.query(
        `UPDATE devices SET
          tap_name = COALESCE($1, tap_name),
          allowed_liters = CASE WHEN $2::text IS NOT NULL THEN $2::decimal ELSE allowed_liters END,
          auto_close_enabled = COALESCE($3, auto_close_enabled),
          personal_pin = CASE WHEN $6::text IS NOT NULL THEN $6 WHEN $6 IS NULL AND $7 THEN NULL ELSE personal_pin END,
          updated_at = CURRENT_TIMESTAMP
         WHERE device_id = $5 RETURNING *`,
        [
          tapName?.trim() || null,
          allowedLiters !== undefined && allowedLiters !== null ? allowedLiters : null,
          typeof autoCloseEnabled === 'boolean' ? autoCloseEnabled : null,
          null,
          deviceId,
          pinHash !== undefined ? pinHash : '__NO_CHANGE__',
          personalPin !== undefined,
        ]
      );

      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Device not found' });
      }

      res.json({ message: 'Device updated successfully', deviceId });
    } catch (error) {
      console.error('Device update error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.delete('/:deviceId', requireAdmin, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { deviceId } = req.params;
      const normalizedDeviceId = deviceId.trim().toUpperCase();

      const existing = await client.query(
        'SELECT device_id FROM devices WHERE device_id = $1',
        [normalizedDeviceId]
      );
      if (existing.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Device not found' });
      }

      // Delete related records first
      await client.query('DELETE FROM device_telemetry WHERE device_id = $1', [normalizedDeviceId]);
      await client.query('DELETE FROM device_commands WHERE device_id = $1', [normalizedDeviceId]);
      await client.query('DELETE FROM device_auth_users WHERE device_id = $1', [normalizedDeviceId]);

      // Delete the device itself
      await client.query('DELETE FROM devices WHERE device_id = $1', [normalizedDeviceId]);

      await client.query('COMMIT');
      res.json({ message: 'Device permanently deleted from system', deviceId: normalizedDeviceId });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Device delete error:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  router.get('/:deviceId', requireAdmin, async (req, res) => {
    try {
      const { deviceId } = req.params;
      const result = await pool.query(`
        SELECT d.*, u.name as customer_name, u.email as customer_email, u.phone as customer_phone,
          u.location as customer_location, u.district_id,
          dst.name as district_name
        FROM devices d
        LEFT JOIN users u ON u.customer_id = d.customer_id
        LEFT JOIN districts dst ON dst.id = u.district_id
        WHERE d.device_id = $1
      `, [deviceId]);

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Device not found' });
      }

      const d = result.rows[0];
      res.json({
        deviceId: d.device_id,
        customerId: d.customer_id,
        tapName: d.tap_name,
        online: d.online,
        lastSeen: d.last_seen,
        flowRateLpm: d.flow_rate_lpm === null ? null : parseFloat(d.flow_rate_lpm),
        allowedLiters: d.allowed_liters === null ? null : parseFloat(d.allowed_liters),
        dispensedLiters: parseFloat(d.dispensed_liters || 0),
        dispensedCost: parseFloat(d.dispensed_cost || 0),
        autoCloseEnabled: d.auto_close_enabled,
        manualClosed: d.manual_closed,
        adminRegistered: d.admin_registered,
        personalPin: '',
        pinProtected: !!d.personal_pin,
        customerName: d.customer_name,
        customerEmail: d.customer_email,
        customerPhone: d.customer_phone,
        customerLocation: d.customer_location,
        districtId: d.district_id,
        districtName: d.district_name,
        currentValveState: d.current_valve_state,
      });
    } catch (error) {
      console.error('Device detail error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Assign a tap to a user
  router.put('/:deviceId/assign', requireAdmin, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { deviceId } = req.params;
      const { customerId } = req.body;

      if (!customerId || !customerId.trim()) {
        return res.status(400).json({ error: 'Customer ID is required' });
      }

      const normalizedDeviceId = deviceId.trim().toUpperCase();

      // Check if device exists
      const deviceCheck = await client.query(
        'SELECT device_id, customer_id, admin_registered FROM devices WHERE device_id = $1',
        [normalizedDeviceId]
      );

      if (deviceCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Device not found' });
      }

      if (!deviceCheck.rows[0].admin_registered) {
        return res.status(400).json({ error: 'Tap is not admin-registered. Register it first.' });
      }

      // Check if user exists
      const userCheck = await client.query(
        'SELECT customer_id, device_id FROM users WHERE customer_id = $1',
        [customerId.trim()]
      );

      if (userCheck.rows.length === 0) {
        return res.status(404).json({ error: 'User not found with that Customer ID' });
      }

      // Check if tap is already assigned to a different user
      if (deviceCheck.rows[0].customer_id && deviceCheck.rows[0].customer_id !== customerId.trim()) {
        // Unassign from previous user first
        await client.query(
          `UPDATE devices SET
             customer_id = NULL,
             tap_name = NULL,
             personal_pin = NULL,
             dispensed_liters = 0,
             dispensed_cost = 0,
             auto_close_enabled = false,
               manual_closed = false,
              current_valve_state = 'CLOSED',  // reset to CLOSED when unassigning
             updated_at = CURRENT_TIMESTAMP
           WHERE device_id = $1`,
          [normalizedDeviceId]
        );
      }

      // Assign to new user – open by default so user can start using it immediately
      await client.query(
        `UPDATE devices SET
           customer_id = $1,
           online = false,
           current_valve_state = 'OPEN',
           manual_closed = false,
           updated_at = CURRENT_TIMESTAMP
         WHERE device_id = $2`,
        [customerId.trim(), normalizedDeviceId]
      );

      // Update user's primary device if they don't have one
      await client.query(
        `UPDATE users
         SET device_id = COALESCE(device_id, $1),
             updated_at = CURRENT_TIMESTAMP
         WHERE customer_id = $2`,
        [normalizedDeviceId, customerId.trim()]
      );

      await client.query('COMMIT');

      res.json({
        message: 'Tap assigned successfully',
        deviceId: normalizedDeviceId,
        customerId: customerId.trim(),
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Device assign error:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  // Unassign a tap from its current user (makes it free)
  router.put('/:deviceId/unassign', requireAdmin, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { deviceId } = req.params;
      const normalizedDeviceId = deviceId.trim().toUpperCase();

      // Get device info to know the current customer
      const deviceResult = await client.query(
        'SELECT customer_id FROM devices WHERE device_id = $1',
        [normalizedDeviceId]
      );

      if (deviceResult.rows.length === 0) {
        return res.status(404).json({ error: 'Device not found' });
      }

      const oldCustomerId = deviceResult.rows[0].customer_id;

      // Clear device from user if it was their primary
      if (oldCustomerId) {
        await client.query(
          `UPDATE users
           SET device_id = NULL,
               updated_at = CURRENT_TIMESTAMP
           WHERE customer_id = $1 AND device_id = $2`,
          [oldCustomerId, normalizedDeviceId]
        );
      }

      // Unassign device
      await client.query(
        `UPDATE devices SET
           customer_id = NULL,
           tap_name = NULL,
           personal_pin = NULL,
           dispensed_liters = 0,
           dispensed_cost = 0,
           allowed_liters = NULL,
           auto_close_enabled = false,
           manual_closed = false,
           current_valve_state = 'CLOSED',
           updated_at = CURRENT_TIMESTAMP
         WHERE device_id = $1`,
        [normalizedDeviceId]
      );

      await client.query('COMMIT');

      res.json({
        message: 'Tap unassigned successfully. It is now free to be assigned to another user.',
        deviceId: normalizedDeviceId,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Device unassign error:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  // Open or close a tap's valve
  router.put('/:deviceId/valve', requireAdmin, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { deviceId } = req.params;
      const { valveState, pin } = req.body;
      const normalizedDeviceId = deviceId.trim().toUpperCase();

      if (!valveState || !['OPEN', 'CLOSED'].includes(valveState)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Valve state must be "OPEN" or "CLOSED"' });
      }

      const existing = await client.query(
        'SELECT device_id, customer_id, personal_pin FROM devices WHERE device_id = $1',
        [normalizedDeviceId]
      );
      if (existing.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Device not found' });
      }

      const device = existing.rows[0];

      // If closing, require the tap's personal PIN
      if (valveState === 'CLOSED') {
        if (device.personal_pin) {
          if (!pin) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'This tap has a PIN. Enter the tap PIN to close it.' });
          }
          const pinMatch = await bcrypt.compare(String(pin).trim(), String(device.personal_pin).trim());
          if (!pinMatch) {
            await client.query('ROLLBACK');
            return res.status(403).json({ error: 'Incorrect tap PIN. Cannot close the tap.' });
          }
        }
      }

      await client.query(
        `UPDATE devices SET
           current_valve_state = $1,
           manual_closed = $2,
           updated_at = CURRENT_TIMESTAMP
         WHERE device_id = $3`,
        [valveState, valveState === 'CLOSED', normalizedDeviceId]
      );

      await client.query(
        `INSERT INTO device_commands (device_id, command_type, command_payload, status, created_at)
         VALUES ($1, 'set_valve', $2, 'pending', EXTRACT(EPOCH FROM NOW()) * 1000)`,
        [normalizedDeviceId, JSON.stringify({ valveCommand: valveState })]
      );

      await client.query('COMMIT');
      res.json({
        message: `Tap valve set to ${valveState}`,
        deviceId: normalizedDeviceId,
        valveState,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Device valve control error:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  return router;
};
