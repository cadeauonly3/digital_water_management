const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { requireAdmin, requireAuth } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  async function getOrCreateDeviceAuth(deviceId, db = pool) {
    const existing = await db.query(
      'SELECT auth_token FROM device_auth_users WHERE device_id = $1',
      [deviceId]
    );
    if (existing.rows.length > 0) {
      return existing.rows[0].auth_token;
    }
    const token = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    await db.query(
      'INSERT INTO device_auth_users (device_id, auth_token) VALUES ($1, $2) ON CONFLICT (device_id) DO UPDATE SET auth_token = EXCLUDED.auth_token',
      [deviceId, hash]
    );
    return token;
  }

  async function requireDeviceAuth(req, res, next) {
    const deviceId = req.params.deviceId;
    const apiKey = req.headers['x-api-key'];
    if (!deviceId || !apiKey) {
      return res.status(401).json({ error: 'Device authentication required' });
    }
    try {
      const result = await pool.query(
        'SELECT auth_token FROM device_auth_users WHERE device_id = $1',
        [deviceId]
      );
      if (result.rows.length === 0) {
        return res.status(401).json({ error: 'Device not registered' });
      }
      const hash = crypto.createHash('sha256').update(apiKey.trim()).digest('hex');
      if (hash !== result.rows[0].auth_token) {
        return res.status(401).json({ error: 'Invalid device API key' });
      }
      next();
    } catch (error) {
      console.error('Device auth error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  async function getAuthorizedDevice(req, deviceId, db = pool) {
    const result = await db.query('SELECT device_id, customer_id FROM devices WHERE device_id = $1', [deviceId]);
    if (result.rows.length === 0) return { status: 404, error: 'Device not found' };

    const device = result.rows[0];
    const customerId = req.auth?.customerId;
    const isAdmin = req.auth?.role === 'admin';
    const isOwner = customerId && customerId === device.customer_id;

    if (isAdmin || isOwner) {
      return { device };
    }

    // Check if the user has shared access to this device
    const shareResult = await db.query(
      `SELECT sda.id, sda.can_open_close, sda.can_set_limit
       FROM shared_device_access sda
       JOIN water_shares ws ON ws.id = sda.share_id
       WHERE sda.device_id = $1 AND sda.customer_id = $2 AND ws.status = 'active'`,
      [deviceId, customerId]
    );

    if (shareResult.rows.length > 0) {
      return {
        device,
        sharedAccess: {
          canOpenClose: shareResult.rows[0].can_open_close,
          canSetLimit: shareResult.rows[0].can_set_limit,
        },
      };
    }

    return { status: 403, error: 'You are not allowed to access this tap' };
  }

  function monthKeyFromTimestamp(timestamp) {
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }

  function dayKeyFromTimestamp(timestamp) {
    const date = new Date(timestamp);
    return `day${String(date.getDate()).padStart(2, '0')}`;
  }

  function litersToCost(liters, pricePerJerrycan, litersPerJerrycan) {
    const safeJerrycan = Number(litersPerJerrycan || 20);
    const safePrice = Number(pricePerJerrycan || 50);
    return (Number(liters || 0) / safeJerrycan) * safePrice;
  }

  async function createNotification(db, customerId, type, title, body) {
    if (!customerId) return;
    await db.query(
      `INSERT INTO notifications (customer_id, type, title, body, read, created_at)
       VALUES ($1, $2, $3, $4, false, $5)`,
      [customerId, type, title, body, Date.now()]
    );
  }

  async function getPendingCommand(deviceId, db = pool) {
    const result = await db.query(
      `SELECT id, command_type, command_payload, created_at
       FROM device_commands
       WHERE device_id = $1 AND status IN ('pending', 'delivered')
       ORDER BY created_at DESC
       LIMIT 1`,
      [deviceId]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      commandType: row.command_type,
      commandPayload: row.command_payload || {},
      createdAt: row.created_at,
    };
  }

  async function getDesiredControlState(deviceId, db = pool) {
    const result = await db.query(
      `SELECT
         d.device_id,
         d.customer_id,
         d.tap_name,
         d.allowed_liters,
         d.dispensed_liters,
         d.dispensed_cost,
         d.price_per_jerrycan,
         d.liters_per_jerrycan,
         d.auto_close_enabled,
         d.manual_closed,
         d.current_valve_state,
         u.payment_status
       FROM devices d
       LEFT JOIN users u ON u.customer_id = d.customer_id
       WHERE d.device_id = $1`,
      [deviceId]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    const allowedLiters = row.allowed_liters === null ? null : Number(row.allowed_liters);
    const dispensedLiters = Number(row.dispensed_liters || 0);
    const limitReached = allowedLiters !== null && dispensedLiters >= allowedLiters;

    let desiredValveCommand = 'OPEN';
    let reason = 'ready';

    if (row.payment_status && row.payment_status !== 'PAID') {
      desiredValveCommand = 'CLOSE';
      reason = 'payment_required';
    } else if (row.manual_closed) {
      desiredValveCommand = 'CLOSE';
      reason = 'manual_closed';
    } else if (row.auto_close_enabled && limitReached) {
      desiredValveCommand = 'CLOSE';
      reason = 'allowance_reached';
    }

    return {
      customerId: row.customer_id,
      tapName: row.tap_name || row.device_id,
      paymentStatus: row.payment_status,
      valveStatus: desiredValveCommand === 'OPEN' ? 'OPEN' : 'CLOSED',
      valveCommand: desiredValveCommand,
      allowedLiters,
      dispensedLiters,
      dispensedCost: Number(row.dispensed_cost || 0),
      pricePerJerrycan: Number(row.price_per_jerrycan || 50),
      litersPerJerrycan: Number(row.liters_per_jerrycan || 20),
      autoCloseEnabled: row.auto_close_enabled,
      manualClosed: row.manual_closed,
      limitReached,
      reason,
    };
  }

  async function getDeviceSnapshot(deviceId) {
    const deviceResult = await pool.query(
      `SELECT d.*, u.name AS customer_name
       FROM devices d
       LEFT JOIN users u ON u.customer_id = d.customer_id
       WHERE d.device_id = $1`,
      [deviceId]
    );
    if (deviceResult.rows.length === 0) return null;

    const row = deviceResult.rows[0];
    const telemetryResult = await pool.query(
      `SELECT recorded_at, liters_delta, flow_rate_lpm, valve_open, wifi_rssi, firmware_version, sensor_payload
       FROM device_telemetry WHERE device_id = $1 ORDER BY recorded_at DESC LIMIT 1`,
      [deviceId]
    );
    const commandResult = await pool.query(
      `SELECT id, command_type, command_payload, status, created_at, delivered_at, acknowledged_at
       FROM device_commands WHERE device_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [deviceId]
    );

    const latestTelemetry = telemetryResult.rows[0] || null;
    const latestCommand = commandResult.rows[0] || null;
    const controlState = await getDesiredControlState(deviceId);

    return {
      deviceId: row.device_id,
      customerId: row.customer_id,
      customerName: row.customer_name || row.customer_id,
      tapName: row.tap_name || row.device_id,
      online: row.online,
      lastSeen: row.last_seen,
      lastTelemetryAt: row.last_telemetry_at,
      flowRateLpm: row.flow_rate_lpm === null ? null : Number(row.flow_rate_lpm),
      firmwareVersion: row.firmware_version,
      wifiRssi: row.wifi_rssi,
      sensorPayload: row.sensor_payload || {},
      allowedLiters: row.allowed_liters === null ? null : Number(row.allowed_liters),
      dispensedLiters: Number(row.dispensed_liters || 0),
      dispensedCost: Number(row.dispensed_cost || 0),
      pricePerJerrycan: Number(row.price_per_jerrycan || 50),
      litersPerJerrycan: Number(row.liters_per_jerrycan || 20),
      autoCloseEnabled: row.auto_close_enabled,
      manualClosed: row.manual_closed,
      pinProtected: !!row.personal_pin,
      currentValveState: row.current_valve_state,
      lastNotifiedJerrycans: Number(row.last_notified_jerrycans || 0),
      lastCommandAckAt: row.last_command_ack_at,
      controlState,
      latestTelemetry: latestTelemetry
        ? {
            recordedAt: latestTelemetry.recorded_at,
            litersDelta: Number(latestTelemetry.liters_delta || 0),
            flowRateLpm: Number(latestTelemetry.flow_rate_lpm || 0),
            valveOpen: latestTelemetry.valve_open,
            wifiRssi: latestTelemetry.wifi_rssi,
            firmwareVersion: latestTelemetry.firmware_version,
            sensorPayload: latestTelemetry.sensor_payload || {},
          }
        : null,
      latestCommand: latestCommand
        ? {
            id: latestCommand.id,
            commandType: latestCommand.command_type,
            commandPayload: latestCommand.command_payload || {},
            status: latestCommand.status,
            createdAt: latestCommand.created_at,
            deliveredAt: latestCommand.delivered_at,
            acknowledgedAt: latestCommand.acknowledged_at,
          }
        : null,
    };
  }

  router.get('/:deviceId', requireAuth, async (req, res) => {
    try {
      const authResult = await getAuthorizedDevice(req, req.params.deviceId);
      if (authResult.error) return res.status(authResult.status).json({ error: authResult.error });

      const snapshot = await getDeviceSnapshot(req.params.deviceId);
      if (!snapshot) return res.status(404).json({ error: 'Device not found' });
      res.json(snapshot);
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.get('/:deviceId/telemetry', requireAuth, async (req, res) => {
    try {
      const { deviceId } = req.params;
      const authResult = await getAuthorizedDevice(req, deviceId);
      if (authResult.error) return res.status(authResult.status).json({ error: authResult.error });

      const limit = Math.min(Number(req.query.limit || 20), 200);
      const result = await pool.query(
        `SELECT recorded_at, liters_delta, flow_rate_lpm, valve_open, wifi_rssi, firmware_version, sensor_payload, raw_payload
         FROM device_telemetry WHERE device_id = $1 ORDER BY recorded_at DESC LIMIT $2`,
        [deviceId, limit]
      );

      res.json(
        result.rows.map((row) => ({
          recordedAt: row.recorded_at,
          litersDelta: Number(row.liters_delta || 0),
          flowRateLpm: Number(row.flow_rate_lpm || 0),
          valveOpen: row.valve_open,
          wifiRssi: row.wifi_rssi,
          firmwareVersion: row.firmware_version,
          sensorPayload: row.sensor_payload || {},
          rawPayload: row.raw_payload || {},
        }))
      );
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.get('/:deviceId/control', requireAuth, async (req, res) => {
    try {
      const { deviceId } = req.params;
      const authResult = await getAuthorizedDevice(req, deviceId);
      if (authResult.error) return res.status(authResult.status).json({ error: authResult.error });

      const deviceState = await getDesiredControlState(deviceId);
      if (!deviceState) return res.status(404).json({ error: 'Device not found' });

      const pendingCommand = await getPendingCommand(deviceId);
      res.json({ ...deviceState, pendingCommand });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.put('/:deviceId/settings', requireAuth, async (req, res) => {
    try {
      const { deviceId } = req.params;
      const authResult = await getAuthorizedDevice(req, deviceId);
      if (authResult.error) return res.status(authResult.status).json({ error: authResult.error });

      const {
        tapName,
        allowedLiters,
        autoCloseEnabled,
        resetUsage,
        personalPin,
      } = req.body;

      let pinHash = undefined;
      if (personalPin !== undefined) {
        const pin = String(personalPin).trim();
        if (pin && !/^\d{4,10}$/.test(pin)) {
          return res.status(400).json({ error: 'PIN must be 4 to 10 digits' });
        }
        pinHash = pin ? await bcrypt.hash(pin, 10) : null;
      }

      const result = await pool.query(
        `UPDATE devices
         SET tap_name = COALESCE($1, tap_name),
             allowed_liters = $2,
             auto_close_enabled = COALESCE($3, auto_close_enabled),
             personal_pin = CASE WHEN $6::text IS NOT NULL THEN $6 WHEN $6 IS NULL AND $7 THEN NULL ELSE personal_pin END,
             dispensed_liters = CASE WHEN $4 THEN 0 ELSE dispensed_liters END,
             dispensed_cost = CASE WHEN $4 THEN 0 ELSE dispensed_cost END,
             last_notified_jerrycans = CASE WHEN $4 THEN 0 ELSE last_notified_jerrycans END,
             manual_closed = CASE WHEN $4 THEN false ELSE manual_closed END,
             updated_at = CURRENT_TIMESTAMP
         WHERE device_id = $5`,
        [
          tapName?.trim() || null,
          allowedLiters === '' || allowedLiters === undefined ? null : Number(allowedLiters),
          typeof autoCloseEnabled === 'boolean' ? autoCloseEnabled : null,
          !!resetUsage,
          deviceId,
          pinHash !== undefined ? pinHash : '__NO_CHANGE__',
          personalPin !== undefined,
        ]
      );

      if (result.rowCount === 0) return res.status(404).json({ error: 'Device not found' });
      res.json(await getDeviceSnapshot(deviceId));
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.post('/:deviceId/commands', requireAuth, async (req, res) => {
    try {
      const { deviceId } = req.params;
      const authResult = await getAuthorizedDevice(req, deviceId);
      if (authResult.error) return res.status(authResult.status).json({ error: authResult.error });

      const { commandType, commandPayload } = req.body;
      if (!commandType) return res.status(400).json({ error: 'commandType is required' });

      const deviceResult = await pool.query('SELECT customer_id FROM devices WHERE device_id = $1', [deviceId]);
      if (deviceResult.rows.length === 0) return res.status(404).json({ error: 'Device not found' });

      const customerId = deviceResult.rows[0].customer_id;
      const now = Date.now();
      const payload = commandPayload || {};

      if (commandType === 'set_valve') {
        const desiredValve = payload?.valveCommand === 'OPEN' ? 'OPEN' : 'CLOSE';
        const manualClosed = desiredValve === 'CLOSE';

        // If user is trying to OPEN a tap that was manually closed by admin, require PIN
        if (desiredValve === 'OPEN') {
          const deviceCheck = await pool.query(
            'SELECT customer_id, manual_closed, personal_pin FROM devices WHERE device_id = $1',
            [deviceId]
          );
          const isOwner = deviceCheck.rows.length > 0 && deviceCheck.rows[0].customer_id === req.auth?.customerId;
          if (isOwner && deviceCheck.rows[0].manual_closed && deviceCheck.rows[0].personal_pin) {
            const userPin = String(payload?.pin || '').trim();
            if (!userPin) {
              return res.status(403).json({ error: 'This tap was closed by administration. Enter the correct tap PIN to open it.' });
            }
            const pinMatch = await bcrypt.compare(userPin, deviceCheck.rows[0].personal_pin);
            if (!pinMatch) {
              return res.status(403).json({ error: 'Incorrect tap PIN' });
            }
          }
        }

        await pool.query(
          `UPDATE devices
           SET manual_closed = $1,
               current_valve_state = $2,
               updated_at = CURRENT_TIMESTAMP
           WHERE device_id = $3`,
          [manualClosed, desiredValve === 'OPEN' ? 'OPEN' : 'CLOSED', deviceId]
        );

        // Also update the user's valve_status if this is their primary device
        await pool.query(
          `UPDATE users
           SET valve_status = $1,
               valve_command = $2,
               updated_at = CURRENT_TIMESTAMP
           WHERE customer_id = $3 AND device_id = $4`,
          [desiredValve === 'OPEN' ? 'OPEN' : 'CLOSED', desiredValve, customerId, deviceId]
        );
      }

      const result = await pool.query(
        `INSERT INTO device_commands (device_id, customer_id, command_type, command_payload, status, created_at)
         VALUES ($1, $2, $3, $4::jsonb, 'pending', $5)
         RETURNING id, command_type, command_payload, status, created_at`,
        [deviceId, customerId, commandType, JSON.stringify(payload), now]
      );

      const device = await getDeviceSnapshot(deviceId);
      await createNotification(
        pool,
        customerId,
        'tap_action',
        `${device?.tapName || deviceId} (${deviceId}) command`,
        `${payload?.valveCommand === 'OPEN' ? 'Open' : 'Close'} requested for tap ${device?.tapName || deviceId} (${deviceId}).`
      );

      const row = result.rows[0];
      res.status(201).json({
        id: row.id,
        commandType: row.command_type,
        commandPayload: row.command_payload || {},
        status: row.status,
        createdAt: row.created_at,
      });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.post('/:deviceId/commands/:commandId/ack', requireDeviceAuth, async (req, res) => {
    try {
      const { deviceId, commandId } = req.params;
      const { status, responsePayload } = req.body;
      const now = Date.now();

      const result = await pool.query(
        `UPDATE device_commands
         SET status = $1,
             acknowledged_at = $2,
             response_payload = $3::jsonb,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $4 AND device_id = $5
         RETURNING id, command_type, command_payload`,
        [status || 'acknowledged', now, JSON.stringify(responsePayload || {}), Number(commandId), deviceId]
      );

      if (result.rowCount === 0) return res.status(404).json({ error: 'Command not found' });

      const command = result.rows[0];
      const valveCommand = command.command_payload?.valveCommand;
      if (command.command_type === 'set_valve' && valveCommand) {
        await pool.query(
          `UPDATE devices
           SET current_valve_state = $1,
               last_command_ack_at = $2,
               updated_at = CURRENT_TIMESTAMP
           WHERE device_id = $3`,
          [valveCommand === 'OPEN' ? 'OPEN' : 'CLOSED', now, deviceId]
        );

        // Also update the user's valve_status if this is their primary device
        await pool.query(
          `UPDATE users
           SET valve_status = $1,
               valve_command = $2,
               updated_at = CURRENT_TIMESTAMP
           WHERE device_id = $3`,
          [valveCommand === 'OPEN' ? 'OPEN' : 'CLOSED', valveCommand, deviceId]
        );
      } else {
        await pool.query(
          'UPDATE devices SET last_command_ack_at = $1, updated_at = CURRENT_TIMESTAMP WHERE device_id = $2',
          [now, deviceId]
        );
      }

      res.json({ message: 'Command acknowledged' });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Unassign device from user (User calls this to "delete" a tap from their app)
  router.delete('/:deviceId/unassign', requireAdmin, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { deviceId } = req.params;
      const { customerId } = req.body; // In a real app, get this from auth middleware

      if (!customerId) {
        return res.status(400).json({ error: 'Customer ID is required' });
      }

      const deviceResult = await client.query(
        'SELECT customer_id FROM devices WHERE device_id = $1',
        [deviceId]
      );

      if (deviceResult.rows.length === 0) {
        return res.status(404).json({ error: 'Device not found' });
      }

      if (deviceResult.rows[0].customer_id !== customerId) {
        return res.status(403).json({ error: 'This device is not assigned to you' });
      }

      // Unassign
      await client.query(
        'UPDATE devices SET customer_id = NULL, tap_name = NULL, personal_pin = NULL, updated_at = CURRENT_TIMESTAMP WHERE device_id = $1',
        [deviceId]
      );

      // If it was the user's primary device, clear it from users table too
      await client.query(
        'UPDATE users SET device_id = NULL WHERE customer_id = $1 AND device_id = $2',
        [customerId, deviceId]
      );

      await client.query('COMMIT');
      res.json({ message: 'Tap unassigned successfully', deviceId });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Unassign error:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  router.post('/:deviceId/telemetry', requireDeviceAuth, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { deviceId } = req.params;
      const {
        customerId: providedCustomerId,
        online,
        firmwareVersion,
        wifiRssi,
        flowRateLpm,
        litersDelta,
        month,
        day,
        valveOpen,
        sensors,
        rawPayload,
        recordedAt,
      } = req.body;

      const now = Number(recordedAt || Date.now());
      const normalizedDeviceId = deviceId.trim().toUpperCase();
      const deviceResult = await client.query('SELECT * FROM devices WHERE device_id = $1', [normalizedDeviceId]);
      if (deviceResult.rows.length === 0) return res.status(404).json({ error: 'Device not found' });

      const device = deviceResult.rows[0];
      const customerId = device.customer_id || providedCustomerId || null;
      const litersDeltaValue = Number(litersDelta || 0);
      const monthValue = month || monthKeyFromTimestamp(now);
      const dayValue = day || dayKeyFromTimestamp(now);
      const nextDispensedLiters = Number(device.dispensed_liters || 0) + litersDeltaValue;
      const pricePerJerrycan = Number(device.price_per_jerrycan || 50);
      const litersPerJerrycan = Number(device.liters_per_jerrycan || 20);
      const nextDispensedCost = litersToCost(nextDispensedLiters, pricePerJerrycan, litersPerJerrycan);

      await client.query(
        `UPDATE devices SET
          customer_id = COALESCE(customer_id, $1),
          online = COALESCE($2, online),
          last_seen = $3,
          last_telemetry_at = $3,
          flow_rate_lpm = COALESCE($4, flow_rate_lpm),
          firmware_version = COALESCE($5, firmware_version),
          wifi_rssi = COALESCE($6, wifi_rssi),
          sensor_payload = COALESCE($7::jsonb, sensor_payload),
          dispensed_liters = $8,
          dispensed_cost = $9,
          current_valve_state = CASE WHEN COALESCE($10, false) THEN 'OPEN' ELSE 'CLOSED' END,
          updated_at = CURRENT_TIMESTAMP
         WHERE device_id = $11`,
        [
          customerId,
          typeof online === 'boolean' ? online : true,
          now,
          flowRateLpm ?? null,
          firmwareVersion ?? null,
          wifiRssi ?? null,
          sensors ? JSON.stringify(sensors) : null,
          nextDispensedLiters,
          nextDispensedCost,
          valveOpen,
          normalizedDeviceId,
        ]
      );

      await client.query(
        `INSERT INTO device_telemetry (
          device_id, customer_id, recorded_at, liters_delta, flow_rate_lpm, valve_open,
          wifi_rssi, firmware_version, sensor_payload, raw_payload
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb)`,
        [
          normalizedDeviceId,
          customerId,
          now,
          litersDeltaValue,
          flowRateLpm ?? 0,
          typeof valveOpen === 'boolean' ? valveOpen : null,
          wifiRssi ?? null,
          firmwareVersion ?? null,
          sensors ? JSON.stringify(sensors) : '{}',
          rawPayload ? JSON.stringify(rawPayload) : JSON.stringify(req.body),
        ]
      );

      if (customerId) {
        // Determine who gets billed for this device's usage (checks active shares)
        let billingCustomerId = customerId;

        // Always update device owner's online status
        await client.query(
          `UPDATE users
           SET device_online = COALESCE($1, device_online),
               last_device_sync_at = $2,
               updated_at = CURRENT_TIMESTAMP
           WHERE customer_id = $3`,
          [typeof online === 'boolean' ? online : true, now, customerId]
        );

        if (litersDeltaValue > 0) {
          // Check if device has an active water share for billing
          const shareResult = await client.query(
            `SELECT from_customer_id FROM water_shares
             WHERE to_device_id = $1 AND status = 'active'
             LIMIT 1`,
            [normalizedDeviceId]
          );
          if (shareResult.rows.length > 0) {
            const fromCustomerId = shareResult.rows[0].from_customer_id;
            if (fromCustomerId !== customerId) {
              billingCustomerId = fromCustomerId;
            }
          }

          // Record daily usage under billing customer
          const usageResult = await client.query(
            'SELECT liters FROM monthly_usage WHERE customer_id = $1 AND month = $2 AND day = $3',
            [billingCustomerId, monthValue, dayValue]
          );
          const currentLiters = Number(usageResult.rows[0]?.liters || 0);
          const newDayLiters = currentLiters + litersDeltaValue;

          await client.query(
            `INSERT INTO monthly_usage (customer_id, month, day, liters)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (customer_id, month, day)
             DO UPDATE SET liters = EXCLUDED.liters, updated_at = CURRENT_TIMESTAMP`,
            [billingCustomerId, monthValue, dayValue, newDayLiters]
          );

          const totalResult = await client.query(
            'SELECT COALESCE(SUM(liters), 0) AS total FROM monthly_usage WHERE customer_id = $1 AND month = $2',
            [billingCustomerId, monthValue]
          );
          const totalLiters = Number(totalResult.rows[0].total || 0);

          // Calculate cost delta and update billing customer's balance
          const userResult = await client.query(
            'SELECT price_per_liter, balance FROM users WHERE customer_id = $1',
            [billingCustomerId]
          );
          const pricePerLiter = Number(userResult.rows[0]?.price_per_liter || 2.5);
          const currentBalance = Number(userResult.rows[0]?.balance || 0);
          const costDelta = litersDeltaValue * pricePerLiter;

          await client.query(
            `UPDATE users
             SET total_liters = $1,
                 balance = $2,
                 monthly_bill = $2,
                 updated_at = CURRENT_TIMESTAMP
             WHERE customer_id = $3`,
            [totalLiters, currentBalance + costDelta, billingCustomerId]
          );
        }

        const previousJerrycans = Number(device.last_notified_jerrycans || 0);
        const currentJerrycans = Math.floor(nextDispensedLiters / litersPerJerrycan);
        if (currentJerrycans > previousJerrycans) {
          await client.query(
            'UPDATE devices SET last_notified_jerrycans = $1, updated_at = CURRENT_TIMESTAMP WHERE device_id = $2',
            [currentJerrycans, normalizedDeviceId]
          );
          await createNotification(
            client,
            customerId,
            'usage_alert',
            `${device.tap_name || normalizedDeviceId} (${normalizedDeviceId}) usage update`,
            `${currentJerrycans} jerrycan(s) fetched from ${device.tap_name || normalizedDeviceId} (${normalizedDeviceId}). Current cost: ${Math.round(nextDispensedCost)} FRW.`
          );

          // Also notify source user if water is being used from a shared device
          if (billingCustomerId && billingCustomerId !== customerId) {
            await createNotification(
              client,
              billingCustomerId,
              'share_usage',
              `Water used from shared tap`,
              `${currentJerrycans} jerrycan(s) used from ${device.tap_name || normalizedDeviceId} (${normalizedDeviceId}). Charged to your account.`
            );
          }
        }
      }

      const desiredState = await getDesiredControlState(normalizedDeviceId, client);

      if (desiredState?.reason === 'allowance_reached' && !device.manual_closed) {
        await client.query(
          `UPDATE devices
           SET manual_closed = true,
               current_valve_state = 'CLOSED',
               updated_at = CURRENT_TIMESTAMP
           WHERE device_id = $1`,
          [normalizedDeviceId]
        );
        await createNotification(
          client,
          customerId,
          'cutoff_warning',
          `${device.tap_name || normalizedDeviceId} (${normalizedDeviceId}) closed`,
          `Water allowance ended for ${device.tap_name || normalizedDeviceId} (${normalizedDeviceId}). Tap closed automatically after ${Number(device.allowed_liters || 0)} L.`
        );
      }

      const pendingCommand = await getPendingCommand(normalizedDeviceId, client);
      if (pendingCommand) {
        await client.query(
          `UPDATE device_commands
           SET status = 'delivered',
               delivered_at = COALESCE(delivered_at, $1),
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $2 AND status = 'pending'`,
          [now, pendingCommand.id]
        );
      }

      await client.query('COMMIT');

      const finalState = await getDesiredControlState(normalizedDeviceId);
      res.json({
        message: 'Telemetry received',
        deviceId: normalizedDeviceId,
        customerId,
        tapName: device.tap_name || normalizedDeviceId,
        allowedLiters: finalState?.allowedLiters ?? null,
        dispensedLiters: nextDispensedLiters,
        dispensedCost: nextDispensedCost,
        desiredValveCommand: finalState?.valveCommand || 'CLOSE',
        paymentStatus: finalState?.paymentStatus || 'UNPAID',
        pendingCommand,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  // Verify personal PIN for tap access
  router.post('/:deviceId/verify-pin', requireAuth, async (req, res) => {
    try {
      const { deviceId } = req.params;
      const { pin } = req.body;
      const authResult = await getAuthorizedDevice(req, deviceId);
      if (authResult.error) return res.status(authResult.status).json({ error: authResult.error });

      if (!pin) {
        return res.status(400).json({ error: 'PIN is required' });
      }

      const result = await pool.query(
        'SELECT personal_pin, customer_id FROM devices WHERE device_id = $1',
        [deviceId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Device not found' });
      }

      const device = result.rows[0];
      if (!device.personal_pin) {
        return res.json({ verified: true, message: 'No PIN set on this tap' });
      }

      const pinMatch = await bcrypt.compare(pin.trim(), device.personal_pin);
      if (!pinMatch) {
        return res.status(403).json({ verified: false, error: 'Incorrect PIN' });
      }

      res.json({ verified: true, message: 'PIN verified successfully' });
    } catch (error) {
      console.error('PIN verify error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.post('/:deviceId/usage', async (req, res) => {
    req.body = {
      ...req.body,
      litersDelta: req.body.liters,
      recordedAt: req.body.recordedAt || Date.now(),
      online: req.body.online ?? true,
    };
    return router.stack.find((layer) => layer.route?.path === '/:deviceId/telemetry').route.stack[0].handle(req, res);
  });

  return router;
};
