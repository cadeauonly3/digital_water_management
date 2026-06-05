const express = require('express');
const { requireAdmin } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  router.get('/', async (req, res) => {
    try {
      const result = await pool.query('SELECT key, value FROM settings');
      const settings = {};
      result.rows.forEach(row => {
        settings[row.key] = row.value;
      });

      // Always return computed pricing fields for consistency
      const litersPerJerrycan = settings.litersPerJerrycan ? parseFloat(settings.litersPerJerrycan) : 20;
      const pricePerLiter = settings.pricePerLiter ? parseFloat(settings.pricePerLiter) : 2.5;
      const pricePerJerrycan = Math.round(pricePerLiter * litersPerJerrycan * 100) / 100;

      res.json({
        ...settings,
        pricePerLiter: String(pricePerLiter),
        pricePerJerrycan: String(pricePerJerrycan),
        litersPerJerrycan: String(litersPerJerrycan),
      });
    } catch (error) {
      console.error('Settings error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.put('/price', requireAdmin, async (req, res) => {
    try {
      const { pricePerLiter } = req.body;

      if (!pricePerLiter || pricePerLiter <= 0) {
        return res.status(400).json({ error: 'Valid price per liter is required' });
      }

      // Read the current liters per jerrycan from settings (default 20)
      const lpjResult = await pool.query("SELECT value FROM settings WHERE key = 'litersPerJerrycan'");
      const litersPerJerrycan = lpjResult.rows.length > 0 ? parseFloat(lpjResult.rows[0].value) : 20;

      // Compute price per jerrycan
      const pricePerJerrycan = Math.round(pricePerLiter * litersPerJerrycan * 100) / 100;

      await pool.query(
        "INSERT INTO settings (key, value) VALUES ('pricePerLiter', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP",
        [pricePerLiter.toString()]
      );

      await pool.query(
        "INSERT INTO settings (key, value) VALUES ('pricePerJerrycan', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP",
        [pricePerJerrycan.toString()]
      );

      await pool.query(
        'UPDATE users SET price_per_liter = $1, updated_at = CURRENT_TIMESTAMP',
        [pricePerLiter]
      );

      await pool.query(
        `UPDATE devices
         SET price_per_jerrycan = ROUND(($1::decimal * COALESCE(NULLIF(liters_per_jerrycan, 0), 20)), 2),
             updated_at = CURRENT_TIMESTAMP`,
        [pricePerLiter]
      );

      res.json({ pricePerLiter, pricePerJerrycan, litersPerJerrycan, message: 'Price updated successfully' });
    } catch (error) {
      console.error('Price update error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.get('/summary', async (req, res) => {
    try {
      const priceResult = await pool.query("SELECT value FROM settings WHERE key = 'pricePerLiter'");
      const pricePerLiter = priceResult.rows.length > 0 ? parseFloat(priceResult.rows[0].value) : 2.5;

      const totalRevenue = await pool.query(
        "SELECT COALESCE(SUM(amount_paid), 0) as total FROM payments WHERE status = 'VERIFIED'"
      );

      const currentMonthPayments = await pool.query(`
        SELECT COALESCE(SUM(amount_paid), 0) as total FROM payments
        WHERE status = 'VERIFIED'
        AND month = to_char(CURRENT_DATE, 'YYYY-MM')
      `);

      res.json({
        pricePerLiter,
        totalRevenue: parseFloat(totalRevenue.rows[0].total),
        currentMonthRevenue: parseFloat(currentMonthPayments.rows[0].total),
      });
    } catch (error) {
      console.error('Settings summary error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
