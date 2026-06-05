const express = require('express');
const { requireAdmin } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  router.get('/stats', requireAdmin, async (req, res) => {
    try {
      const totalCustomers = await pool.query('SELECT COUNT(*) as count FROM users');
      const totalDevices = await pool.query('SELECT COUNT(*) as count FROM devices');
      const adminDevices = await pool.query("SELECT COUNT(*) as count FROM devices WHERE admin_registered = true");
      const onlineDevices = await pool.query('SELECT COUNT(*) as count FROM devices WHERE online = true');
      const linkedDevices = await pool.query('SELECT COUNT(*) as count FROM devices WHERE customer_id IS NOT NULL');
      const unpaidCustomers = await pool.query("SELECT COUNT(*) as count FROM users WHERE payment_status = 'UNPAID'");
      const totalPayments = await pool.query('SELECT COALESCE(SUM(amount_paid), 0) as total FROM payments WHERE status = $1', ['VERIFIED']);

      const today = new Date();
      const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
      const todayKey = `day${String(today.getDate()).padStart(2, '0')}`;

      const todayUsage = await pool.query(
        'SELECT COALESCE(SUM(liters), 0) as total FROM monthly_usage WHERE month = $1 AND day = $2',
        [monthKey, todayKey]
      );

      const monthUsage = await pool.query(
        'SELECT COALESCE(SUM(liters), 0) as total FROM monthly_usage WHERE month = $1',
        [monthKey]
      );

      const yearKey = `${today.getFullYear()}-%`;
      const annualUsage = await pool.query(
        'SELECT COALESCE(SUM(liters), 0) as total FROM monthly_usage WHERE month LIKE $1',
        [yearKey]
      );

      const annualRevenue = await pool.query(
        "SELECT COALESCE(SUM(amount_paid), 0) as total FROM payments WHERE status = 'VERIFIED' AND month LIKE $1",
        [yearKey]
      );

      // Province-level usage
      const provinceUsage = await pool.query(`
        SELECT p.id, p.name, COALESCE(SUM(mu.liters), 0) as total_liters
        FROM provinces p
        LEFT JOIN location_districts ld ON ld.province_id = p.id
        LEFT JOIN sectors s ON s.district_id = ld.id
        LEFT JOIN users u ON u.sector_id = s.id
        LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND mu.month = $1
        GROUP BY p.id, p.name
        ORDER BY total_liters DESC
      `, [monthKey]);

      // District-level usage (Top 10)
      const districtUsage = await pool.query(`
        SELECT ld.id, ld.name, p.name as province_name, COALESCE(SUM(mu.liters), 0) as total_liters
        FROM location_districts ld
        JOIN provinces p ON p.id = ld.province_id
        LEFT JOIN sectors s ON s.district_id = ld.id
        LEFT JOIN users u ON u.sector_id = s.id
        LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND mu.month = $1
        GROUP BY ld.id, ld.name, p.name
        ORDER BY total_liters DESC
        LIMIT 10
      `, [monthKey]);

      // Lowest District-level usage (Bottom 10, with at least some usage)
      const lowestDistrictUsage = await pool.query(`
        SELECT ld.id, ld.name, p.name as province_name, COALESCE(SUM(mu.liters), 0) as total_liters
        FROM location_districts ld
        JOIN provinces p ON p.id = ld.province_id
        LEFT JOIN sectors s ON s.district_id = ld.id
        LEFT JOIN users u ON u.sector_id = s.id
        LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND mu.month = $1
        GROUP BY ld.id, ld.name, p.name
        HAVING SUM(mu.liters) > 0
        ORDER BY total_liters ASC
        LIMIT 10
      `, [monthKey]);

      const highLowUsage = await pool.query(`
        SELECT u.customer_id, u.name, u.location, COALESCE(SUM(mu.liters), 0) as total
        FROM users u
        LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND mu.month = $1
        GROUP BY u.customer_id, u.name, u.location
        ORDER BY total DESC
      `, [monthKey]);

      const dailyUsageThisMonth = await pool.query(`
        SELECT day, SUM(liters) as total
        FROM monthly_usage
        WHERE month = $1
        GROUP BY day
        ORDER BY day ASC
      `, [monthKey]);

      res.json({
        totalCustomers: parseInt(totalCustomers.rows[0].count),
        totalDevices: parseInt(totalDevices.rows[0].count),
        adminRegisteredDevices: parseInt(adminDevices.rows[0].count),
        onlineDevices: parseInt(onlineDevices.rows[0].count),
        linkedDevices: parseInt(linkedDevices.rows[0].count),
        unpaidCustomers: parseInt(unpaidCustomers.rows[0].count),
        totalPayments: parseFloat(totalPayments.rows[0].total),
        todayUsage: parseFloat(todayUsage.rows[0].total),
        monthUsage: parseFloat(monthUsage.rows[0].total),
        annualUsage: parseFloat(annualUsage.rows[0].total),
        annualRevenue: parseFloat(annualRevenue.rows[0].total),
        provinceUsage: provinceUsage.rows.map(r => ({
          id: r.id, name: r.name, totalLiters: parseFloat(r.total_liters),
        })),
        districtUsage: districtUsage.rows.map(r => ({
          id: r.id, name: r.name, provinceName: r.province_name, totalLiters: parseFloat(r.total_liters),
        })),
        lowestDistrictUsage: lowestDistrictUsage.rows.map(r => ({
          id: r.id, name: r.name, provinceName: r.province_name, totalLiters: parseFloat(r.total_liters),
        })),
        highLowUsage: highLowUsage.rows.map(r => ({
          customerId: r.customer_id, name: r.name, location: r.location, total: parseFloat(r.total),
        })),
        dailyUsage: dailyUsageThisMonth.rows.map(r => ({
          day: r.day, total: parseFloat(r.total),
        })),
      });
    } catch (error) {
      console.error('Dashboard stats error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
