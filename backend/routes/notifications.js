const express = require('express');
const { requireCustomerOrAdmin, requireAdmin } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  // Get notifications
  router.get('/:customerId', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId } = req.params;
      const result = await pool.query(
        'SELECT * FROM notifications WHERE customer_id = $1 ORDER BY created_at DESC',
        [customerId]
      );

      const notifications = result.rows.map(row => ({
        id: row.id.toString(),
        type: row.type,
        title: row.title,
        body: row.body,
        read: row.read,
        createdAt: row.created_at ? Number(row.created_at) : Date.now(),
      }));

      res.json(notifications);
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Mark notification as read
  router.put('/:customerId/:notificationId/read', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId, notificationId } = req.params;
      const result = await pool.query(
        'UPDATE notifications SET read = true, updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND customer_id = $2',
        [parseInt(notificationId), customerId]
      );

      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Notification not found' });
      }

      res.json({ message: 'Notification marked as read' });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Mark all notifications as read
  router.put('/:customerId/read-all', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId } = req.params;
      await pool.query(
        'UPDATE notifications SET read = true, updated_at = CURRENT_TIMESTAMP WHERE customer_id = $1',
        [customerId]
      );

      res.json({ message: 'All notifications marked as read' });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get unread count
  router.get('/:customerId/unread-count', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId } = req.params;
      const result = await pool.query(
        'SELECT COUNT(*) as count FROM notifications WHERE customer_id = $1 AND read = false',
        [customerId]
      );

      res.json({ unreadCount: parseInt(result.rows[0].count) });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Create notification (for system)
  router.post('/', async (req, res) => {
    try {
      const { customerId, type, title, body, read } = req.body;

      const result = await pool.query(
        `INSERT INTO notifications (customer_id, type, title, body, read, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, customer_id, type, title, body, read, created_at`,
        [customerId, type, title, body, read || false, Date.now()]
      );

      const notification = result.rows[0];
      res.status(201).json({
        id: notification.id.toString(),
        customerId: notification.customer_id,
        type: notification.type,
        title: notification.title,
        body: notification.body,
        read: notification.read,
        createdAt: notification.created_at ? Number(notification.created_at) : Date.now(),
      });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Delete a single notification
  router.delete('/:customerId/:notificationId', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId, notificationId } = req.params;
      const result = await pool.query(
        'DELETE FROM notifications WHERE id = $1 AND customer_id = $2',
        [parseInt(notificationId), customerId]
      );

      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Notification not found' });
      }

      res.json({ message: 'Notification deleted' });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Delete all notifications for a customer
  router.delete('/:customerId', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId } = req.params;
      const result = await pool.query(
        'DELETE FROM notifications WHERE customer_id = $1',
        [customerId]
      );

      res.json({ message: 'All notifications deleted', deletedCount: result.rowCount });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
