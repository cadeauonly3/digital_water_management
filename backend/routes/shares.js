const express = require('express');
const { requireAuth } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  async function createNotification(db, customerId, type, title, body) {
    if (!customerId) return;
    await db.query(
      `INSERT INTO notifications (customer_id, type, title, body, read, created_at)
       VALUES ($1, $2, $3, $4, false, $5)`,
      [customerId, type, title, body, Date.now()]
    );
  }

  // Get shares sent by current user
  router.get('/sent', requireAuth, async (req, res) => {
    try {
      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      const result = await pool.query(
        `SELECT ws.*, u.name AS to_name, d.tap_name AS device_name
         FROM water_shares ws
         LEFT JOIN users u ON u.customer_id = ws.to_customer_id
         LEFT JOIN devices d ON d.device_id = ws.to_device_id
         WHERE ws.from_customer_id = $1
         ORDER BY ws.created_at DESC`,
        [customerId]
      );

      const rows = result.rows.map(row => ({
        id: row.id,
        fromCustomerId: row.from_customer_id,
        toCustomerId: row.to_customer_id,
        toName: row.to_name || row.to_customer_id,
        fromDeviceId: row.from_device_id,
        toDeviceId: row.to_device_id,
        toDeviceName: row.device_name || row.to_device_name || row.to_device_id,
        allocatedLiters: parseFloat(row.allocated_liters || 0),
        status: row.status,
        createdAt: row.created_at,
      }));
      res.json(rows);
    } catch (error) {
      console.error('Error fetching sent shares:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get shares received by current user (as recipient)
  router.get('/received', requireAuth, async (req, res) => {
    try {
      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      const result = await pool.query(
        `SELECT ws.*, u.name AS from_name, d.tap_name AS device_name
         FROM water_shares ws
         LEFT JOIN users u ON u.customer_id = ws.from_customer_id
         LEFT JOIN devices d ON d.device_id = ws.to_device_id
         WHERE ws.to_customer_id = $1
         ORDER BY ws.created_at DESC`,
        [customerId]
      );

      const rows = result.rows.map(row => ({
        id: row.id,
        shareId: row.id,
        fromCustomerId: row.from_customer_id,
        fromName: row.from_name || row.from_customer_id,
        toCustomerId: row.to_customer_id,
        fromDeviceId: row.from_device_id,
        toDeviceId: row.to_device_id,
        toDeviceName: row.device_name || row.to_device_name || row.to_device_id,
        allocatedLiters: parseFloat(row.allocated_liters || 0),
        status: row.status,
        createdAt: row.created_at,
      }));
      res.json(rows);
    } catch (error) {
      console.error('Error fetching received shares:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get pending requests for current user
  router.get('/requests', requireAuth, async (req, res) => {
    try {
      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      const result = await pool.query(
        `SELECT ws.*, u.name AS from_name, d.tap_name AS device_name
         FROM water_shares ws
         LEFT JOIN users u ON u.customer_id = ws.from_customer_id
         LEFT JOIN devices d ON d.device_id = ws.to_device_id
         WHERE ws.to_customer_id = $1 AND ws.status = 'pending'
         ORDER BY ws.created_at DESC`,
        [customerId]
      );

      const rows = result.rows.map(row => ({
        id: row.id,
        fromCustomerId: row.from_customer_id,
        fromName: row.from_name || row.from_customer_id,
        toCustomerId: row.to_customer_id,
        toDeviceId: row.to_device_id,
        toDeviceName: row.device_name || row.to_device_name || row.to_device_id,
        allocatedLiters: parseFloat(row.allocated_liters || 0),
        status: row.status,
        createdAt: row.created_at,
      }));
      res.json(rows);
    } catch (error) {
      console.error('Error fetching requests:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Create a share (share water to another tap)
  router.post('/', requireAuth, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const fromCustomerId = req.auth.customerId;
      if (!fromCustomerId) {
        return res.status(400).json({ error: 'Your customer ID not found' });
      }

      const { toDeviceId, allocatedLiters, toCustomerId: providedToCustomerId } = req.body;
      if (!toDeviceId) {
        return res.status(400).json({ error: 'Target tap ID is required' });
      }

      const normalizedDeviceId = toDeviceId.trim().toUpperCase();

      // Check device exists
      const deviceResult = await client.query(
        'SELECT customer_id, tap_name FROM devices WHERE device_id = $1',
        [normalizedDeviceId]
      );
      if (deviceResult.rows.length === 0) {
        return res.status(404).json({ error: 'Tap not found in the system' });
      }

      const toCustomerId = providedToCustomerId || deviceResult.rows[0].customer_id;
      if (!toCustomerId) {
        return res.status(400).json({ error: 'Target tap is not assigned to any user' });
      }

      const deviceName = deviceResult.rows[0].tap_name || normalizedDeviceId;

      // Check if share already exists between these parties for this device
      const existingShare = await client.query(
        `SELECT id, status FROM water_shares
         WHERE from_customer_id = $1 AND to_device_id = $2 AND status IN ('pending', 'active')`,
        [fromCustomerId, normalizedDeviceId]
      );
      if (existingShare.rows.length > 0) {
        return res.status(409).json({ error: 'A share already exists for this tap' });
      }

      const now = Date.now();

      // If sharing to own tap - auto approve
      const isOwnTap = fromCustomerId === toCustomerId;
      const status = isOwnTap ? 'active' : 'pending';

      const result = await client.query(
        `INSERT INTO water_shares (from_customer_id, to_customer_id, from_device_id, to_device_id, to_device_name, allocated_liters, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [fromCustomerId, toCustomerId, null, normalizedDeviceId, deviceName, allocatedLiters || 0, status, now]
      );

      const shareId = result.rows[0].id;

      // Give access to the device for the sharer
      await client.query(
        `INSERT INTO shared_device_access (share_id, device_id, customer_id, can_open_close, can_set_limit)
         VALUES ($1, $2, $3, $4, $5)`,
        [shareId, normalizedDeviceId, fromCustomerId, true, true]
      );

      if (isOwnTap) {
        // For own taps, give full access
        await createNotification(
          client, fromCustomerId, 'share_active',
          `Water shared to ${deviceName}`,
          `You are now sharing water to your tap ${deviceName} (${normalizedDeviceId}).`
        );
      } else {
        // Notify recipient
        const fromUser = await client.query('SELECT name FROM users WHERE customer_id = $1', [fromCustomerId]);
        const fromName = fromUser.rows[0]?.name || fromCustomerId;
        await createNotification(
          client, toCustomerId, 'share_request',
          `Water share request from ${fromName}`,
          `${fromName} wants to share water to your tap ${deviceName} (${normalizedDeviceId}).`
        );
      }

      await client.query('COMMIT');

      res.status(201).json({
        id: shareId,
        fromCustomerId,
        toCustomerId,
        toDeviceId: normalizedDeviceId,
        toDeviceName: deviceName,
        allocatedLiters: allocatedLiters || 0,
        status,
        createdAt: now,
        message: isOwnTap
          ? 'Water shared to your own tap successfully'
          : 'Share request sent, waiting for approval',
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error creating share:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  // Approve a share request
  router.post('/:id/approve', requireAuth, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const customerId = req.auth.customerId;
      const shareId = parseInt(req.params.id);

      const shareResult = await client.query(
        'SELECT * FROM water_shares WHERE id = $1 AND to_customer_id = $2 AND status = $3',
        [shareId, customerId, 'pending']
      );
      if (shareResult.rows.length === 0) {
        return res.status(404).json({ error: 'Share request not found or already processed' });
      }

      const share = shareResult.rows[0];

      await client.query(
        'UPDATE water_shares SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        ['active', shareId]
      );

      await createNotification(
        client, share.from_customer_id, 'share_approved',
        'Share request approved',
        `Your water share to ${share.to_device_name || share.to_device_id} has been approved.`
      );

      await client.query('COMMIT');

      res.json({ message: 'Share request approved', shareId });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error approving share:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  // Decline a share request
  router.post('/:id/decline', requireAuth, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const customerId = req.auth.customerId;
      const shareId = parseInt(req.params.id);

      const shareResult = await client.query(
        'SELECT * FROM water_shares WHERE id = $1 AND to_customer_id = $2 AND status = $3',
        [shareId, customerId, 'pending']
      );
      if (shareResult.rows.length === 0) {
        return res.status(404).json({ error: 'Share request not found or already processed' });
      }

      const share = shareResult.rows[0];

      await client.query(
        'UPDATE water_shares SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        ['declined', shareId]
      );

      // Remove access
      await client.query(
        'DELETE FROM shared_device_access WHERE share_id = $1',
        [shareId]
      );

      await createNotification(
        client, share.from_customer_id, 'share_declined',
        'Share request declined',
        `Your water share to ${share.to_device_name || share.to_device_id} was declined.`
      );

      await client.query('COMMIT');

      res.json({ message: 'Share request declined', shareId });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error declining share:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  // Stop a share (either party can stop)
  router.post('/:id/stop', requireAuth, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const customerId = req.auth.customerId;
      const shareId = parseInt(req.params.id);

      const shareResult = await client.query(
        'SELECT * FROM water_shares WHERE id = $1 AND (from_customer_id = $2 OR to_customer_id = $2) AND status = $3',
        [shareId, customerId, 'active']
      );
      if (shareResult.rows.length === 0) {
        return res.status(404).json({ error: 'Active share not found' });
      }

      const share = shareResult.rows[0];

      await client.query(
        'UPDATE water_shares SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        ['stopped', shareId]
      );

      // Remove access
      await client.query(
        'DELETE FROM shared_device_access WHERE share_id = $1',
        [shareId]
      );

      const targetCustomer = customerId === share.from_customer_id ? share.to_customer_id : share.from_customer_id;
      await createNotification(
        client, targetCustomer, 'share_stopped',
        'Water sharing stopped',
        `Water sharing for ${share.to_device_name || share.to_device_id} has been stopped.`
      );

      await client.query('COMMIT');

      res.json({ message: 'Share stopped successfully', shareId });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error stopping share:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  // Get shared taps (taps shared TO current user by others)
  router.get('/shared-taps', requireAuth, async (req, res) => {
    try {
      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      const result = await pool.query(
        `SELECT ws.id AS share_id, ws.from_customer_id, ws.to_device_id, ws.to_device_name,
                ws.allocated_liters, ws.created_at, u.name AS from_name,
                d.current_valve_state, d.tap_name, d.dispensed_liters, d.dispensed_cost,
                d.allowed_liters, d.online, d.flow_rate_lpm, d.price_per_jerrycan, d.liters_per_jerrycan
         FROM water_shares ws
         LEFT JOIN users u ON u.customer_id = ws.from_customer_id
         LEFT JOIN devices d ON d.device_id = ws.to_device_id
         WHERE ws.to_customer_id = $1 AND ws.status = 'active'
         ORDER BY ws.created_at DESC`,
        [customerId]
      );

      const rows = result.rows.map(row => ({
        shareId: row.share_id,
        fromCustomerId: row.from_customer_id,
        fromName: row.from_name || row.from_customer_id,
        deviceId: row.to_device_id,
        deviceName: row.to_device_name || row.tap_name || row.to_device_id,
        allocatedLiters: parseFloat(row.allocated_liters || 0),
        currentValveState: row.current_valve_state || 'CLOSED',
        dispensedLiters: parseFloat(row.dispensed_liters || 0),
        dispensedCost: parseFloat(row.dispensed_cost || 0),
        allowedLiters: row.allowed_liters === null ? null : parseFloat(row.allowed_liters),
        online: row.online,
        flowRateLpm: row.flow_rate_lpm === null ? null : parseFloat(row.flow_rate_lpm),
        pricePerJerrycan: parseFloat(row.price_per_jerrycan || 50),
        litersPerJerrycan: parseFloat(row.liters_per_jerrycan || 20),
        createdAt: row.created_at,
      }));
      res.json(rows);
    } catch (error) {
      console.error('Error fetching shared taps:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get tap info by device ID (for lookup before sharing)
  router.get('/tap-info/:tapId', requireAuth, async (req, res) => {
    try {
      const { tapId } = req.params;
      const normalizedId = tapId.trim().toUpperCase();

      const result = await pool.query(
        `SELECT d.device_id, d.tap_name, d.customer_id, d.online, d.dispensed_liters,
                d.current_valve_state, u.name AS owner_name
         FROM devices d
         LEFT JOIN users u ON u.customer_id = d.customer_id
         WHERE d.device_id = $1`,
        [normalizedId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Tap not found' });
      }

      const row = result.rows[0];
      res.json({
        deviceId: row.device_id,
        deviceName: row.tap_name || row.device_id,
        ownerName: row.owner_name || 'Unknown',
        ownerCustomerId: row.customer_id,
        balance: parseFloat(row.dispensed_liters || 0),
        online: row.online,
        dispensedLiters: row.dispensed_liters ? parseFloat(row.dispensed_liters) : undefined,
        currentValveState: row.current_valve_state || undefined,
      });
    } catch (error) {
      console.error('Error fetching tap info:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Update share allowance (allocated liters)
  router.put('/:id/allowance', requireAuth, async (req, res) => {
    try {
      const shareId = parseInt(req.params.id);
      const customerId = req.auth.customerId;
      const { allocatedLiters } = req.body;

      if (allocatedLiters === undefined || allocatedLiters < 0) {
        return res.status(400).json({ error: 'Valid allocatedLiters is required' });
      }

      const result = await pool.query(
        `UPDATE water_shares SET allocated_liters = $1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $2 AND (from_customer_id = $3 OR to_customer_id = $3)
         RETURNING id, allocated_liters`,
        [allocatedLiters, shareId, customerId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Share not found' });
      }

      res.json({ message: 'Allowance updated', allocatedLiters: parseFloat(result.rows[0].allocated_liters) });
    } catch (error) {
      console.error('Error updating allowance:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Control valve for a shared tap
  router.post('/:id/valve', requireAuth, async (req, res) => {
    try {
      const shareId = parseInt(req.params.id);
      const customerId = req.auth.customerId;
      const { valveCommand } = req.body;

      if (!valveCommand || !['OPEN', 'CLOSE'].includes(valveCommand)) {
        return res.status(400).json({ error: 'valveCommand must be OPEN or CLOSE' });
      }

      const shareResult = await pool.query(
        `SELECT ws.to_device_id, ws.status FROM water_shares ws
         WHERE ws.id = $1 AND ws.to_customer_id = $2 AND ws.status = 'active'`,
        [shareId, customerId]
      );

      if (shareResult.rows.length === 0) {
        return res.status(404).json({ error: 'Active share not found for this device' });
      }

      const deviceId = shareResult.rows[0].to_device_id;

      await pool.query(
        `UPDATE devices SET current_valve_state = $1, updated_at = CURRENT_TIMESTAMP WHERE device_id = $2`,
        [valveCommand, deviceId]
      );

      res.json({ message: `Valve ${valveCommand.toLowerCase()}ed`, deviceId, valveState: valveCommand });
    } catch (error) {
      console.error('Error controlling valve:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
