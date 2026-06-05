const express = require('express');
const { requireAdmin } = require('../middleware/auth');

module.exports = (pool) => {
  const router = express.Router();

  // Get all provinces with district/sector counts
  router.get('/provinces', async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT p.id, p.name,
          COUNT(DISTINCT ld.id) as district_count,
          COUNT(DISTINCT s.id) as sector_count,
          COUNT(DISTINCT u.customer_id) as customer_count
        FROM provinces p
        LEFT JOIN location_districts ld ON ld.province_id = p.id
        LEFT JOIN sectors s ON s.district_id = ld.id
        LEFT JOIN users u ON u.sector_id = s.id
        GROUP BY p.id
        ORDER BY p.name ASC
      `);
      res.json(result.rows.map(r => ({
        id: r.id,
        name: r.name,
        districtCount: parseInt(r.district_count),
        sectorCount: parseInt(r.sector_count),
        customerCount: parseInt(r.customer_count),
      })));
    } catch (error) {
      console.error('Provinces error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get districts by province
  router.get('/districts', async (req, res) => {
    try {
      const { provinceId } = req.query;
      let query = `
        SELECT ld.*, p.name as province_name,
          COUNT(DISTINCT s.id) as sector_count,
          COUNT(DISTINCT u.customer_id) as customer_count
        FROM location_districts ld
        JOIN provinces p ON p.id = ld.province_id
        LEFT JOIN sectors s ON s.district_id = ld.id
        LEFT JOIN users u ON u.sector_id = s.id
      `;
      const params = [];
      if (provinceId) {
        params.push(provinceId);
        query += ' WHERE ld.province_id = $1';
      }
      query += ' GROUP BY ld.id, p.name ORDER BY ld.name ASC';
      const result = await pool.query(query, params);
      res.json(result.rows.map(r => ({
        id: r.id,
        name: r.name,
        provinceId: r.province_id,
        provinceName: r.province_name,
        sectorCount: parseInt(r.sector_count),
        customerCount: parseInt(r.customer_count),
      })));
    } catch (error) {
      console.error('Districts error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get sectors by district
  router.get('/sectors', async (req, res) => {
    try {
      const { districtId } = req.query;
      let query = `
        SELECT s.*, ld.name as district_name,
          COUNT(DISTINCT u.customer_id) as customer_count
        FROM sectors s
        JOIN location_districts ld ON ld.id = s.district_id
        LEFT JOIN users u ON u.sector_id = s.id
      `;
      const params = [];
      if (districtId) {
        params.push(districtId);
        query += ' WHERE s.district_id = $1';
      }
      query += ' GROUP BY s.id, ld.name ORDER BY s.name ASC';
      const result = await pool.query(query, params);
      res.json(result.rows.map(r => ({
        id: r.id,
        name: r.name,
        districtId: r.district_id,
        districtName: r.district_name,
        customerCount: parseInt(r.customer_count),
      })));
    } catch (error) {
      console.error('Sectors error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Full hierarchy tree
  router.get('/tree', async (req, res) => {
    try {
      const provinces = await pool.query(`
        SELECT p.id, p.name
        FROM provinces p
        ORDER BY p.name
      `);

      const districts = await pool.query(`
        SELECT ld.id, ld.name, ld.province_id,
          COUNT(DISTINCT s.id) as sector_count
        FROM location_districts ld
        LEFT JOIN sectors s ON s.district_id = ld.id
        GROUP BY ld.id
        ORDER BY ld.name
      `);

      const sectors = await pool.query(`
        SELECT s.id, s.name, s.district_id
        FROM sectors s
        ORDER BY s.name
      `);

      const tree = provinces.rows.map(p => ({
        id: p.id,
        name: p.name,
        districts: districts.rows
          .filter(d => d.province_id === p.id)
          .map(d => ({
            id: d.id,
            name: d.name,
            sectorCount: parseInt(d.sector_count),
            sectors: sectors.rows
              .filter(s => s.district_id === d.id)
              .map(s => ({ id: s.id, name: s.name })),
          })),
      }));

      res.json(tree);
    } catch (error) {
      console.error('Tree error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Province report
  router.get('/provinces/:id/report', async (req, res) => {
    try {
      const { id } = req.params;
      const now = new Date();
      const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

      const province = await pool.query('SELECT * FROM provinces WHERE id = $1', [id]);
      if (province.rows.length === 0) return res.status(404).json({ error: 'Province not found' });

      const monthlyUsage = await pool.query(`
        SELECT COALESCE(SUM(mu.liters), 0) as total
        FROM monthly_usage mu
        JOIN users u ON u.customer_id = mu.customer_id
        JOIN sectors s ON s.id = u.sector_id
        JOIN location_districts ld ON ld.id = s.district_id
        WHERE ld.province_id = $1 AND mu.month = $2
      `, [id, monthKey]);

      const districtBreakdown = await pool.query(`
        SELECT ld.id, ld.name, COALESCE(SUM(mu.liters), 0) as total
        FROM location_districts ld
        LEFT JOIN sectors s ON s.district_id = ld.id
        LEFT JOIN users u ON u.sector_id = s.id
        LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND mu.month = $2
        WHERE ld.province_id = $1
        GROUP BY ld.id
        ORDER BY total DESC
      `, [id, monthKey]);

      const year = now.getFullYear().toString();
      const annualTrend = await pool.query(`
        SELECT mu.month, SUM(mu.liters) as total
        FROM monthly_usage mu
        JOIN users u ON u.customer_id = mu.customer_id
        JOIN sectors s ON s.id = u.sector_id
        JOIN location_districts ld ON ld.id = s.district_id
        WHERE ld.province_id = $1 AND mu.month LIKE $2
        GROUP BY mu.month ORDER BY mu.month
      `, [id, `${year}-%`]);

      res.json({
        province: { id: province.rows[0].id, name: province.rows[0].name },
        currentMonth: {
          month: monthKey,
          totalUsage: parseFloat(monthlyUsage.rows[0].total),
        },
        districtBreakdown: districtBreakdown.rows.map(r => ({
          id: r.id, name: r.name, totalLiters: parseFloat(r.total),
        })),
        annualTrend: annualTrend.rows.map(r => ({
          month: r.month, total: parseFloat(r.total),
        })),
      });
    } catch (error) {
      console.error('Province report error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // District report (Rwanda district)
  router.get('/districts/:id/report', async (req, res) => {
    try {
      const { id } = req.params;
      const now = new Date();
      const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

      const district = await pool.query(`
        SELECT ld.*, p.name as province_name
        FROM location_districts ld
        JOIN provinces p ON p.id = ld.province_id
        WHERE ld.id = $1
      `, [id]);
      if (district.rows.length === 0) return res.status(404).json({ error: 'District not found' });

      const monthlyUsage = await pool.query(`
        SELECT COALESCE(SUM(mu.liters), 0) as total
        FROM monthly_usage mu
        JOIN users u ON u.customer_id = mu.customer_id
        JOIN sectors s ON s.id = u.sector_id
        WHERE s.district_id = $1 AND mu.month = $2
      `, [id, monthKey]);

      const sectorBreakdown = await pool.query(`
        SELECT s.id, s.name, COALESCE(SUM(mu.liters), 0) as total,
          COUNT(DISTINCT u.customer_id) as customers
        FROM sectors s
        LEFT JOIN users u ON u.sector_id = s.id
        LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND mu.month = $2
        WHERE s.district_id = $1
        GROUP BY s.id
        ORDER BY total DESC
      `, [id, monthKey]);

      res.json({
        district: {
          id: district.rows[0].id,
          name: district.rows[0].name,
          provinceName: district.rows[0].province_name,
        },
        currentMonth: {
          month: monthKey,
          totalUsage: parseFloat(monthlyUsage.rows[0].total),
        },
        sectorBreakdown: sectorBreakdown.rows.map(r => ({
          id: r.id, name: r.name,
          totalLiters: parseFloat(r.total),
          customerCount: parseInt(r.customers),
        })),
      });
    } catch (error) {
      console.error('District report error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
