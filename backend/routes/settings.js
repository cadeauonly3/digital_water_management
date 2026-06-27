const express = require('express');
const { requireAdmin } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  // Get settings (public - used by mobile app)
  router.get('/', async (req, res) => {
    try {
      const result = await pool.query('SELECT key, value FROM settings');
      const settings = {};
      result.rows.forEach(row => {
        settings[row.key] = row.value;
      });
      res.json(settings);
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get single setting (public)
  router.get('/:key', async (req, res) => {
    try {
      const { key } = req.params;
      const result = await pool.query('SELECT value FROM settings WHERE key = $1', [key]);

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Setting not found' });
      }

      res.json({ key, value: result.rows[0].value });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Update setting (admin only)
  router.put('/:key', requireAdmin, async (req, res) => {
    try {
      const { key } = req.params;
      const { value } = req.body;

      const result = await pool.query(
        'UPDATE settings SET value = $1, updated_at = CURRENT_TIMESTAMP WHERE key = $2',
        [value, key]
      );

      if (result.rowCount === 0) {
        // Insert if doesn't exist
        await pool.query(
          'INSERT INTO settings (key, value) VALUES ($1, $2)',
          [key, value]
        );
      }

      res.json({ key, value });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
