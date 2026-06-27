const express = require('express');
const crypto = require('crypto');
const { requireAdmin, requireAuth, requireCustomerOrAdmin } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  function getCurrentMonthKey() {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }

  function generateTransactionId() {
    return 'TXN-' + Date.now() + '-' + crypto.randomBytes(6).toString('hex');
  }

  // Process payment
  router.post('/', requireAuth, async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { customerId, method, customAmount } = req.body;
      const isAdmin = req.auth.role === 'admin';

      if (!isAdmin && req.auth.customerId !== customerId) {
        throw new Error('You are not allowed to make payments for this account');
      }

      // Get user
      const userResult = await client.query('SELECT * FROM users WHERE customer_id = $1', [customerId]);
      if (userResult.rows.length === 0) {
        throw new Error('User not found');
      }

      const user = userResult.rows[0];

      if (user.payment_status === 'PAID') {
        throw new Error('This bill is already paid');
      }

      const month = getCurrentMonthKey();
      const suggestedAmount = user.monthly_bill || user.total_liters * user.price_per_liter;
      let amountPaid = suggestedAmount;
      if (customAmount !== undefined && customAmount !== null) {
        amountPaid = parseFloat(customAmount);
        if (isNaN(amountPaid) || amountPaid <= 0) {
          throw new Error('Invalid payment amount');
        }
      }
      const transactionId = generateTransactionId();

      // Get monthly usage for current month
      const usageResult = await client.query(
        'SELECT SUM(liters) as total FROM monthly_usage WHERE customer_id = $1 AND month = $2',
        [customerId, month]
      );
      const totalLiters = usageResult.rows[0].total || user.total_liters;

      // Insert payment
      await client.query(
        `INSERT INTO payments (id, customer_id, transaction_id, month, total_liters, amount_paid, paid_at, payment_method, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          `payment-${Date.now()}`,
          customerId,
          transactionId,
          month,
          totalLiters,
          amountPaid,
          Date.now(),
          method || 'mobile_money',
          'VERIFIED',
        ]
      );

      // Update user
      await client.query(
        `UPDATE users SET 
          payment_status = $1, 
          valve_status = $2, 
          valve_command = $3,
          balance = $4,
          monthly_bill = $5,
          latest_transaction_id = $6,
          updated_at = CURRENT_TIMESTAMP
        WHERE customer_id = $7`,
        ['PAID', 'OPEN', 'OPEN', 0, 0, transactionId, customerId]
      );

      // Create notification
      await client.query(
        `INSERT INTO notifications (customer_id, type, title, body, read, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          customerId,
          'payment_success',
          'Payment successful',
          `Water supply restored. Paid FRW ${amountPaid.toLocaleString()} for ${month}.`,
          false,
          Date.now(),
        ]
      );

      await client.query('COMMIT');

      res.status(201).json({
        id: `payment-${Date.now()}`,
        customerId,
        transactionId,
        month,
        totalLiters,
        amountPaid,
        paidAt: Date.now(),
        method: method || 'mobile_money',
        status: 'VERIFIED',
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error:', error);
      res.status(400).json({ error: error.message });
    } finally {
      client.release();
    }
  });

  // Get payment history
  router.get('/history/:customerId', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId } = req.params;
      const result = await pool.query(
        'SELECT * FROM payments WHERE customer_id = $1 ORDER BY paid_at DESC',
        [customerId]
      );

      const payments = result.rows.map(row => ({
        id: row.id,
        customerId: row.customer_id,
        transactionId: row.transaction_id,
        month: row.month,
        totalLiters: parseFloat(row.total_liters),
        amountPaid: parseFloat(row.amount_paid),
        paidAt: row.paid_at,
        method: row.payment_method,
        status: row.status,
      }));

      res.json(payments);
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get global price per liter
  router.get('/price/global', async (req, res) => {
    try {
      const result = await pool.query('SELECT value FROM settings WHERE key = $1', ['pricePerLiter']);
      const price = result.rows.length > 0 ? parseFloat(result.rows[0].value) : 50;
      res.json({ pricePerLiter: price });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Set global price per liter (admin)
  router.put('/price/global', requireAdmin, async (req, res) => {
    try {
      const { price } = req.body;
      if (!price || Number(price) <= 0) {
        return res.status(400).json({ error: 'A valid global price per liter is required' });
      }

      await pool.query(
        'UPDATE settings SET value = $1, updated_at = CURRENT_TIMESTAMP WHERE key = $2',
        [price.toString(), 'pricePerLiter']
      );
      await pool.query(
        'UPDATE users SET price_per_liter = $1, updated_at = CURRENT_TIMESTAMP',
        [price]
      );
      await pool.query(
        `UPDATE devices
         SET price_per_jerrycan = ROUND(($1::decimal * COALESCE(NULLIF(liters_per_jerrycan, 0), 20)), 2),
             updated_at = CURRENT_TIMESTAMP`,
        [price]
      );
      res.json({ pricePerLiter: price });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
