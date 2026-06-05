const express = require('express');

module.exports = (pool) => {
  const router = express.Router();

  router.get('/provinces', async (req, res) => {
    try {
      const result = await pool.query('SELECT id, name FROM provinces ORDER BY name');
      res.json(result.rows);
    } catch (error) {
      console.error('Provinces error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.get('/districts', async (req, res) => {
    try {
      const { provinceId } = req.query;
      if (!provinceId) return res.status(400).json({ error: 'provinceId is required' });
      const result = await pool.query(
        'SELECT id, name FROM location_districts WHERE province_id = $1 ORDER BY name',
        [provinceId]
      );
      res.json(result.rows);
    } catch (error) {
      console.error('Districts error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.get('/sectors', async (req, res) => {
    try {
      const { districtId } = req.query;
      if (!districtId) return res.status(400).json({ error: 'districtId is required' });
      const result = await pool.query(
        'SELECT id, name FROM sectors WHERE district_id = $1 ORDER BY name',
        [districtId]
      );
      res.json(result.rows);
    } catch (error) {
      console.error('Sectors error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.get('/tree', async (req, res) => {
    try {
      const provinces = await pool.query('SELECT id, name FROM provinces ORDER BY name');
      const districts = await pool.query('SELECT id, name, province_id FROM location_districts ORDER BY name');
      const sectors = await pool.query('SELECT id, name, district_id FROM sectors ORDER BY name');
      const tree = provinces.rows.map(p => ({
        ...p,
        districts: districts.rows.filter(d => d.province_id === p.id).map(d => ({
          id: d.id, name: d.name,
          sectors: sectors.rows.filter(s => s.district_id === d.id).map(s => ({ id: s.id, name: s.name })),
        })),
      }));
      res.json(tree);
    } catch (error) {
      console.error('Tree error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
