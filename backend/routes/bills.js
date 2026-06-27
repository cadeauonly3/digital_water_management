const express = require('express');
const { requireCustomerOrAdmin } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  // Get bills for customer
  router.get('/:customerId', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId } = req.params;
      const result = await pool.query(
        'SELECT * FROM bills WHERE customer_id = $1 ORDER BY month DESC',
        [customerId]
      );

      const bills = result.rows.map(row => ({
        month: row.month,
        totalLiters: parseFloat(row.total_liters),
        totalCost: parseFloat(row.total_cost),
        highestDay: { day: row.highest_day_value, liters: parseFloat(row.highest_day_liters) },
        lowestDay: { day: row.lowest_day_value, liters: parseFloat(row.lowest_day_liters) },
        averageLiters: parseFloat(row.average_liters),
        paymentStatus: row.payment_status,
        generatedAt: row.generated_at,
      }));

      res.json(bills);
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get bill for specific month
  router.get('/:customerId/:month', requireCustomerOrAdmin, async (req, res) => {
    try {
      const { customerId, month } = req.params;
      const result = await pool.query(
        'SELECT * FROM bills WHERE customer_id = $1 AND month = $2',
        [customerId, month]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Bill not found' });
      }

      const row = result.rows[0];
      res.json({
        month: row.month,
        totalLiters: parseFloat(row.total_liters),
        totalCost: parseFloat(row.total_cost),
        highestDay: { day: row.highest_day_value, liters: parseFloat(row.highest_day_liters) },
        lowestDay: { day: row.lowest_day_value, liters: parseFloat(row.lowest_day_liters) },
        averageLiters: parseFloat(row.average_liters),
        paymentStatus: row.payment_status,
        generatedAt: row.generated_at,
      });
    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
