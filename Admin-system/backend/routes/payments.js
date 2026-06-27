const express = require('express');
const { requireAdmin } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  router.get('/', requireAdmin, async (req, res) => {
    try {
      const { page = 1, limit = 20, month, customerId, status } = req.query;
      const offset = (parseInt(page) - 1) * parseInt(limit);

      let query = `
        SELECT p.*, u.name as customer_name, u.location
        FROM payments p
        JOIN users u ON u.customer_id = p.customer_id
        WHERE 1=1
      `;
      const params = [];
      let paramCount = 0;

      if (status) {
        paramCount++;
        query += ` AND p.status = $${paramCount}`;
        params.push(status.toUpperCase());
      }

      if (month) {
        paramCount++;
        query += ` AND p.month = $${paramCount}`;
        params.push(month);
      }

      if (customerId) {
        paramCount++;
        query += ` AND p.customer_id = $${paramCount}`;
        params.push(customerId);
      }

      query += ' ORDER BY p.paid_at DESC';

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

      const totals = await pool.query(`
        SELECT
          COALESCE(SUM(amount_paid) FILTER (WHERE status = 'VERIFIED'), 0) as total_amount,
          COUNT(*) FILTER (WHERE status = 'VERIFIED') as verified_transactions,
          COUNT(*) as total_transactions
        FROM payments
      `);

      res.json({
        payments: result.rows.map(p => ({
          id: p.id,
          customerId: p.customer_id,
          customerName: p.customer_name,
          location: p.location,
          transactionId: p.transaction_id,
          month: p.month,
          totalLiters: parseFloat(p.total_liters || 0),
          amountPaid: parseFloat(p.amount_paid),
          paidAt: p.paid_at,
          method: p.payment_method,
          status: p.status,
        })),
        total: parseInt(countResult.rows[0].count),
        totalAmount: parseFloat(totals.rows[0].total_amount),
        totalTransactions: parseInt(totals.rows[0].verified_transactions),
        totalAllTransactions: parseInt(totals.rows[0].total_transactions),
        page: parseInt(page),
        totalPages: Math.ceil(parseInt(countResult.rows[0].count) / parseInt(limit)),
      });
    } catch (error) {
      console.error('Payments error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
