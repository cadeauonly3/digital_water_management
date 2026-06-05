const express = require('express');
const { requireAuth } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  function generateTransactionId() {
    return 'PP-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9).toUpperCase();
  }

  // Get prepaid balance
  router.get('/balance', requireAuth, async (req, res) => {
    try {
      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      let result = await pool.query(
        'SELECT balance_liters, total_purchased_liters FROM water_balance WHERE customer_id = $1',
        [customerId]
      );

      if (result.rows.length === 0) {
        await pool.query(
          'INSERT INTO water_balance (customer_id, balance_liters, total_purchased_liters) VALUES ($1, 0, 0)',
          [customerId]
        );
        return res.json({ balanceLiters: 0, totalPurchasedLiters: 0 });
      }

      res.json({
        balanceLiters: parseFloat(result.rows[0].balance_liters),
        totalPurchasedLiters: parseFloat(result.rows[0].total_purchased_liters),
      });
    } catch (error) {
      console.error('Error fetching balance:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Buy prepaid water
  router.post('/purchase', requireAuth, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      const { liters, amount } = req.body;
      if (!liters || liters <= 0) {
        return res.status(400).json({ error: 'Valid liters amount is required' });
      }

      const transactionId = generateTransactionId();
      const now = Date.now();

      await client.query(
        'INSERT INTO water_purchases (customer_id, liters, amount, transaction_id, status, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
        [customerId, liters, amount || 0, transactionId, 'COMPLETED', now]
      );

      await client.query(
        `INSERT INTO water_balance (customer_id, balance_liters, total_purchased_liters)
         VALUES ($1, $2, $3)
         ON CONFLICT (customer_id) DO UPDATE
         SET balance_liters = water_balance.balance_liters + $2,
             total_purchased_liters = water_balance.total_purchased_liters + $3,
             updated_at = CURRENT_TIMESTAMP`,
        [customerId, liters, liters]
      );

      await createNotification(client, customerId, 'payment_success',
        `Water purchase successful`,
        `You purchased ${liters}L of water. Transaction: ${transactionId}`
      );

      await client.query('COMMIT');

      res.status(201).json({
        transactionId,
        liters,
        amount: amount || 0,
        message: `Successfully purchased ${liters}L of water`,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error purchasing water:', error);
      res.status(500).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  // Get purchase history
  router.get('/purchases', requireAuth, async (req, res) => {
    try {
      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      const result = await pool.query(
        'SELECT * FROM water_purchases WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 50',
        [customerId]
      );

      res.json(result.rows.map(row => ({
        id: row.id,
        customerId: row.customer_id,
        liters: parseFloat(row.liters),
        amount: parseFloat(row.amount),
        transactionId: row.transaction_id,
        status: row.status,
        createdAt: row.created_at,
      })));
    } catch (error) {
      console.error('Error fetching purchases:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get price per liter
  router.get('/price', async (req, res) => {
    try {
      const result = await pool.query('SELECT value FROM settings WHERE key = $1', ['pricePerLiter']);
      const pricePerLiter = result.rows.length > 0 ? parseFloat(result.rows[0].value) : 2.5;
      res.json({ pricePerLiter });
    } catch (error) {
      console.error('Error fetching price:', error);
      res.status(500).json({ error: error.message });
    }
  });

  async function createNotification(db, customerId, type, title, body) {
    if (!customerId) return;
    await db.query(
      `INSERT INTO notifications (customer_id, type, title, body, read, created_at)
       VALUES ($1, $2, $3, $4, false, $5)`,
      [customerId, type, title, body, Date.now()]
    );
  }

  return router;
};
