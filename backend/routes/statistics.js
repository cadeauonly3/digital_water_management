const express = require('express');
const { requireAuth } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  // Get daily usage for current month
  router.get('/daily', requireAuth, async (req, res) => {
    try {
      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      const now = new Date();
      const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

      const result = await pool.query(
        'SELECT day, liters FROM monthly_usage WHERE customer_id = $1 AND month = $2 ORDER BY day',
        [customerId, month]
      );

      res.json(result.rows.map(row => ({
        day: row.day,
        liters: parseFloat(row.liters || 0),
      })));
    } catch (error) {
      console.error('Error fetching daily stats:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get weekly usage for current month
  router.get('/weekly', requireAuth, async (req, res) => {
    try {
      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      const now = new Date();
      const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

      const result = await pool.query(
        'SELECT day, liters FROM monthly_usage WHERE customer_id = $1 AND month = $2 ORDER BY day',
        [customerId, month]
      );

      const weeks = { 'Week 1': 0, 'Week 2': 0, 'Week 3': 0, 'Week 4': 0, 'Week 5': 0 };
      result.rows.forEach(row => {
        const dayNum = parseInt(row.day.replace('day', ''));
        if (dayNum <= 7) weeks['Week 1'] += parseFloat(row.liters || 0);
        else if (dayNum <= 14) weeks['Week 2'] += parseFloat(row.liters || 0);
        else if (dayNum <= 21) weeks['Week 3'] += parseFloat(row.liters || 0);
        else if (dayNum <= 28) weeks['Week 4'] += parseFloat(row.liters || 0);
        else weeks['Week 5'] += parseFloat(row.liters || 0);
      });

      const weeklyData = Object.entries(weeks).map(([week, liters]) => ({ week, liters }));
      res.json(weeklyData);
    } catch (error) {
      console.error('Error fetching weekly stats:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get monthly usage (last 12 months)
  router.get('/monthly', requireAuth, async (req, res) => {
    try {
      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      const result = await pool.query(
        `SELECT month, SUM(liters) as total_liters
         FROM monthly_usage
         WHERE customer_id = $1
         GROUP BY month
         ORDER BY month DESC
         LIMIT 12`,
        [customerId]
      );

      res.json(result.rows.map(row => ({
        month: row.month,
        totalLiters: parseFloat(row.total_liters || 0),
      })).reverse());
    } catch (error) {
      console.error('Error fetching monthly stats:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get yearly usage
  router.get('/yearly', requireAuth, async (req, res) => {
    try {
      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      const result = await pool.query(
        `SELECT SUBSTRING(month, 1, 4) as year, SUM(liters) as total_liters
         FROM monthly_usage
         WHERE customer_id = $1
         GROUP BY SUBSTRING(month, 1, 4)
         ORDER BY year DESC
         LIMIT 5`,
        [customerId]
      );

      res.json(result.rows.map(row => ({
        year: row.year,
        totalLiters: parseFloat(row.total_liters || 0),
      })).reverse());
    } catch (error) {
      console.error('Error fetching yearly stats:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get comparison with previous period
  router.get('/comparison', requireAuth, async (req, res) => {
    try {
      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      const now = new Date();
      const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

      // Previous month
      const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

      // Current month total
      const currentResult = await pool.query(
        'SELECT SUM(liters) as total FROM monthly_usage WHERE customer_id = $1 AND month = $2',
        [customerId, currentMonth]
      );
      const currentTotal = parseFloat(currentResult.rows[0]?.total || 0);

      // Previous month total
      const prevResult = await pool.query(
        'SELECT SUM(liters) as total FROM monthly_usage WHERE customer_id = $1 AND month = $2',
        [customerId, prevMonth]
      );
      const prevTotal = parseFloat(prevResult.rows[0]?.total || 0);

      // Current week
      const currentDay = now.getDate();
      const currentWeekStart = currentDay - ((currentDay - 1) % 7);
      const currentWeekResult = await pool.query(
        `SELECT SUM(liters) as total FROM monthly_usage
         WHERE customer_id = $1 AND month = $2
         AND CAST(SUBSTRING(day, 4) AS INTEGER) >= $3
         AND CAST(SUBSTRING(day, 4) AS INTEGER) < $3 + 7`,
        [customerId, currentMonth, currentWeekStart]
      );
      const currentWeekTotal = parseFloat(currentWeekResult.rows[0]?.total || 0);

      // Previous week
      const prevWeekStart = currentWeekStart - 7;
      const prevWeekResult = await pool.query(
        `SELECT SUM(liters) as total FROM monthly_usage
         WHERE customer_id = $1 AND month = $2
         AND CAST(SUBSTRING(day, 4) AS INTEGER) >= $3
         AND CAST(SUBSTRING(day, 4) AS INTEGER) < $3 + 7`,
        [customerId, currentMonth, prevWeekStart]
      );
      const prevWeekTotal = parseFloat(prevWeekResult.rows[0]?.total || 0);

      // Current year
      const currentYear = `${now.getFullYear()}`;
      const currentYearResult = await pool.query(
        `SELECT SUM(liters) as total FROM monthly_usage
         WHERE customer_id = $1 AND SUBSTRING(month, 1, 4) = $2`,
        [customerId, currentYear]
      );
      const currentYearTotal = parseFloat(currentYearResult.rows[0]?.total || 0);

      // Previous year
      const prevYear = `${now.getFullYear() - 1}`;
      const prevYearResult = await pool.query(
        `SELECT SUM(liters) as total FROM monthly_usage
         WHERE customer_id = $1 AND SUBSTRING(month, 1, 4) = $2`,
        [customerId, prevYear]
      );
      const prevYearTotal = parseFloat(prevYearResult.rows[0]?.total || 0);

      const calcChange = (current, previous) => {
        if (previous === 0) return current > 0 ? 100 : 0;
        return ((current - previous) / previous) * 100;
      };

      res.json({
        daily: { current: 0, previous: 0, change: 0 },
        weekly: {
          current: currentWeekTotal,
          previous: prevWeekTotal,
          change: Math.round(calcChange(currentWeekTotal, prevWeekTotal) * 100) / 100,
        },
        monthly: {
          current: currentTotal,
          previous: prevTotal,
          change: Math.round(calcChange(currentTotal, prevTotal) * 100) / 100,
        },
        yearly: {
          current: currentYearTotal,
          previous: prevYearTotal,
          change: Math.round(calcChange(currentYearTotal, prevYearTotal) * 100) / 100,
        },
      });
    } catch (error) {
      console.error('Error fetching comparison:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get predictions
  router.get('/predictions', requireAuth, async (req, res) => {
    try {
      const customerId = req.auth.customerId;
      if (!customerId) return res.status(400).json({ error: 'Customer ID not found' });

      // Get last 3 months of data for prediction
      const result = await pool.query(
        `SELECT month, SUM(liters) as total_liters
         FROM monthly_usage
         WHERE customer_id = $1
         GROUP BY month
         ORDER BY month DESC
         LIMIT 3`,
        [customerId]
      );

      const monthlyData = result.rows.map(r => parseFloat(r.total_liters || 0)).reverse();

      let predictedNextDay = 0;
      let predictedNextMonth = 0;
      let predictedNextYear = 0;

      if (monthlyData.length > 0) {
        const avgMonthly = monthlyData.reduce((a, b) => a + b, 0) / monthlyData.length;
        const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
        predictedNextDay = Math.round((avgMonthly / daysInMonth) * 100) / 100;
        predictedNextMonth = Math.round(avgMonthly * 100) / 100;
        predictedNextYear = Math.round(avgMonthly * 12 * 100) / 100;
      }

      res.json({
        predictedNextDay,
        predictedNextMonth,
        predictedNextYear,
        basedOnMonths: monthlyData.length,
      });
    } catch (error) {
      console.error('Error fetching predictions:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
