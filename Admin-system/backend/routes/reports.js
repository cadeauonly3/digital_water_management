const express = require('express');

module.exports = (pool) => {
  const router = express.Router();

  function publicRoute(handler) {
    return async (req, res) => {
      try {
        await handler(req, res);
      } catch (error) {
        console.error('Report error:', error);
        res.status(500).json({ error: error.message });
      }
    };
  }

  function getScope(query) {
    if (query.sectorId) return { level: 'sector', id: Number(query.sectorId) };
    if (query.districtId) return { level: 'district', id: Number(query.districtId) };
    if (query.provinceId) return { level: 'province', id: Number(query.provinceId) };
    return { level: 'country', id: null };
  }

  function buildScopeWhere(scope, placeholderIndex, alias = 'u') {
    if (scope.level === 'sector') return { sql: ` AND ${alias}.sector_id = $${placeholderIndex}`, params: [scope.id] };
    if (scope.level === 'district') return { sql: ` AND s.district_id = $${placeholderIndex}`, params: [scope.id] };
    if (scope.level === 'province') return { sql: ` AND ld.province_id = $${placeholderIndex}`, params: [scope.id] };
    return { sql: '', params: [] };
  }

  function mapUserRow(row, litersKey = 'liters') {
    return {
      customerId: row.customer_id,
      name: row.name,
      location: row.location,
      sector: row.sector_name,
      district: row.district_name,
      province: row.province_name,
      liters: parseFloat(row[litersKey] || 0),
    };
  }

  async function getScopedRevenue(monthSql, monthParam, scope) {
    const scopeWhere = buildScopeWhere(scope, 2, 'u');
    const params = [monthParam, ...scopeWhere.params];
    const result = await pool.query(
      `SELECT COALESCE(SUM(p.amount_paid), 0) AS total
       FROM payments p
       JOIN users u ON u.customer_id = p.customer_id
       LEFT JOIN sectors s ON s.id = u.sector_id
       LEFT JOIN location_districts ld ON ld.id = s.district_id
       WHERE p.status = 'VERIFIED' AND ${monthSql}${scopeWhere.sql}`,
      params
    );
    return parseFloat(result.rows[0].total || 0);
  }

  async function getBreakdown(monthConditionSql, monthParams, scope, includeDay, dayParam) {
    const params = [...monthParams];
    const dayClause = includeDay ? ` AND mu.day = $${params.length + 1}` : '';
    if (includeDay) params.push(dayParam);

    let query = '';

    if (scope.level === 'country') {
      query = `
        SELECT p.id, p.name, COALESCE(SUM(mu.liters), 0) AS total
        FROM provinces p
        LEFT JOIN location_districts ld ON ld.province_id = p.id
        LEFT JOIN sectors s ON s.district_id = ld.id
        LEFT JOIN users u ON u.sector_id = s.id
        LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND ${monthConditionSql}${dayClause}
        GROUP BY p.id, p.name
        ORDER BY total DESC, p.name ASC
      `;
    } else if (scope.level === 'province') {
      query = `
        SELECT ld.id, ld.name, COALESCE(SUM(mu.liters), 0) AS total
        FROM location_districts ld
        LEFT JOIN sectors s ON s.district_id = ld.id
        LEFT JOIN users u ON u.sector_id = s.id
        LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND ${monthConditionSql}${dayClause}
        WHERE ld.province_id = $${params.length + 1}
        GROUP BY ld.id, ld.name
        ORDER BY total DESC, ld.name ASC
      `;
      params.push(scope.id);
    } else if (scope.level === 'district') {
      query = `
        SELECT s.id, s.name, COALESCE(SUM(mu.liters), 0) AS total
        FROM sectors s
        LEFT JOIN users u ON u.sector_id = s.id
        LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND ${monthConditionSql}${dayClause}
        WHERE s.district_id = $${params.length + 1}
        GROUP BY s.id, s.name
        ORDER BY total DESC, s.name ASC
      `;
      params.push(scope.id);
    } else {
      query = `
        SELECT s.id, s.name, COALESCE(SUM(mu.liters), 0) AS total
        FROM sectors s
        LEFT JOIN users u ON u.sector_id = s.id
        LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND ${monthConditionSql}${dayClause}
        WHERE s.id = $${params.length + 1}
        GROUP BY s.id, s.name
      `;
      params.push(scope.id);
    }

    const result = await pool.query(query, params);
    return result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      totalLiters: parseFloat(row.total || 0),
    }));
  }

  router.get('/daily', publicRoute(async (req, res) => {
    const { date } = req.query;
    const targetDate = date ? new Date(date) : new Date();
    const monthKey = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}`;
    const dayKey = `day${String(targetDate.getDate()).padStart(2, '0')}`;
    const scope = getScope(req.query);
    const scopeWhere = buildScopeWhere(scope, 3, 'u');

    const usersResult = await pool.query(
      `SELECT u.customer_id, u.name, u.location,
              s.name AS sector_name, ld.name AS district_name, p.name AS province_name,
              COALESCE(mu.liters, 0) AS liters
       FROM users u
       LEFT JOIN sectors s ON s.id = u.sector_id
       LEFT JOIN location_districts ld ON ld.id = s.district_id
       LEFT JOIN provinces p ON p.id = ld.province_id
       LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND mu.month = $1 AND mu.day = $2
       WHERE 1=1${scopeWhere.sql}
       ORDER BY liters DESC, u.name ASC`,
      [monthKey, dayKey, ...scopeWhere.params]
    );

    const users = usersResult.rows.map((row) => mapUserRow(row));
    const activeUsers = users.filter((user) => user.liters > 0);
    const breakdown = await getBreakdown('mu.month = $1', [monthKey], scope, true, dayKey);

    res.json({
      date: date || `${monthKey}-${String(targetDate.getDate()).padStart(2, '0')}`,
      level: scope.level,
      totalUsage: activeUsers.reduce((sum, user) => sum + user.liters, 0),
      totalCustomers: users.length,
      activeCustomers: activeUsers.length,
      highestUser: activeUsers[0] || null,
      lowestUser: activeUsers.length > 0 ? activeUsers[activeUsers.length - 1] : null,
      breakdown,
      users,
    });
  }));

  router.get('/monthly', publicRoute(async (req, res) => {
    const now = new Date();
    const monthKey = req.query.month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const scope = getScope(req.query);
    const scopeWhere = buildScopeWhere(scope, 2, 'u');

    const usersResult = await pool.query(
      `SELECT u.customer_id, u.name, u.location,
              s.name AS sector_name, ld.name AS district_name, p.name AS province_name,
              COALESCE(SUM(mu.liters), 0) AS total_liters
       FROM users u
       LEFT JOIN sectors s ON s.id = u.sector_id
       LEFT JOIN location_districts ld ON ld.id = s.district_id
       LEFT JOIN provinces p ON p.id = ld.province_id
       LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND mu.month = $1
       WHERE 1=1${scopeWhere.sql}
       GROUP BY u.customer_id, u.name, u.location, s.name, ld.name, p.name
       ORDER BY total_liters DESC, u.name ASC`,
      [monthKey, ...scopeWhere.params]
    );

    const dailyBreakdownResult = await pool.query(
      `SELECT mu.day, COALESCE(SUM(mu.liters), 0) AS total
       FROM monthly_usage mu
       JOIN users u ON u.customer_id = mu.customer_id
       LEFT JOIN sectors s ON s.id = u.sector_id
       LEFT JOIN location_districts ld ON ld.id = s.district_id
       WHERE mu.month = $1${scopeWhere.sql}
       GROUP BY mu.day
       ORDER BY mu.day ASC`,
      [monthKey, ...scopeWhere.params]
    );

    const users = usersResult.rows.map((row) => mapUserRow(row, 'total_liters'));
    const activeUsers = users.filter((user) => user.liters > 0);
    const breakdown = await getBreakdown('mu.month = $1', [monthKey], scope, false, null);
    const totalRevenue = await getScopedRevenue('p.month = $1', monthKey, scope);

    res.json({
      month: monthKey,
      level: scope.level,
      totalUsage: activeUsers.reduce((sum, user) => sum + user.liters, 0),
      activeCustomers: activeUsers.length,
      totalCustomers: users.length,
      totalRevenue,
      highestUser: activeUsers[0] || null,
      lowestUser: activeUsers.length > 0 ? activeUsers[activeUsers.length - 1] : null,
      dailyBreakdown: dailyBreakdownResult.rows.map((row) => ({
        day: row.day,
        total: parseFloat(row.total || 0),
      })),
      breakdown,
      users,
    });
  }));

  router.get('/annual', publicRoute(async (req, res) => {
    const year = req.query.year || new Date().getFullYear().toString();
    const yearLike = `${year}-%`;
    const scope = getScope(req.query);
    const scopeWhere = buildScopeWhere(scope, 2, 'u');

    const usersResult = await pool.query(
      `SELECT u.customer_id, u.name, u.location,
              s.name AS sector_name, ld.name AS district_name, p.name AS province_name,
              COALESCE(SUM(mu.liters), 0) AS total_liters
       FROM users u
       LEFT JOIN sectors s ON s.id = u.sector_id
       LEFT JOIN location_districts ld ON ld.id = s.district_id
       LEFT JOIN provinces p ON p.id = ld.province_id
       LEFT JOIN monthly_usage mu ON mu.customer_id = u.customer_id AND mu.month LIKE $1
       WHERE 1=1${scopeWhere.sql}
       GROUP BY u.customer_id, u.name, u.location, s.name, ld.name, p.name
       ORDER BY total_liters DESC, u.name ASC`,
      [yearLike, ...scopeWhere.params]
    );

    const monthlyBreakdownResult = await pool.query(
      `SELECT mu.month, COALESCE(SUM(mu.liters), 0) AS total
       FROM monthly_usage mu
       JOIN users u ON u.customer_id = mu.customer_id
       LEFT JOIN sectors s ON s.id = u.sector_id
       LEFT JOIN location_districts ld ON ld.id = s.district_id
       WHERE mu.month LIKE $1${scopeWhere.sql}
       GROUP BY mu.month
       ORDER BY mu.month ASC`,
      [yearLike, ...scopeWhere.params]
    );

    const users = usersResult.rows.map((row) => mapUserRow(row, 'total_liters'));
    const breakdown = await getBreakdown('mu.month LIKE $1', [yearLike], scope, false, null);
    const totalRevenue = await getScopedRevenue('p.month LIKE $1', yearLike, scope);

    res.json({
      year,
      level: scope.level,
      totalUsage: users.reduce((sum, user) => sum + user.liters, 0),
      totalCustomers: users.length,
      totalRevenue,
      highestUser: users.find((user) => user.liters > 0) || null,
      lowestUser: [...users].reverse().find((user) => user.liters > 0) || null,
      monthlyBreakdown: monthlyBreakdownResult.rows.map((row) => ({
        month: row.month,
        total: parseFloat(row.total || 0),
      })),
      breakdown,
      users,
    });
  }));

  return router;
};
