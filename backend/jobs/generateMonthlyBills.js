module.exports = async (pool) => {
  function monthKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  async function sumMonthUsage(customerId, monthUsage) {
    const dailyBreakdown = [];

    for (const day in monthUsage) {
      dailyBreakdown.push({
        day,
        liters: parseFloat(monthUsage[day]?.liters) || 0,
      });
    }

    dailyBreakdown.sort((a, b) => a.day.localeCompare(b.day));

    if (dailyBreakdown.length === 0) {
      return {
        totalLiters: 0,
        highestDay: { day: 'day01', liters: 0 },
        lowestDay: { day: 'day01', liters: 0 },
        averageLiters: 0,
        dailyBreakdown,
      };
    }

    const totalLiters = dailyBreakdown.reduce((sum, item) => sum + item.liters, 0);
    let highestDay = dailyBreakdown[0];
    let lowestDay = dailyBreakdown[0];

    for (const item of dailyBreakdown) {
      if (item.liters > highestDay.liters) highestDay = item;
      if (item.liters < lowestDay.liters) lowestDay = item;
    }

    return {
      totalLiters,
      highestDay,
      lowestDay,
      averageLiters: totalLiters / dailyBreakdown.length,
      dailyBreakdown,
    };
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const previousMonth = new Date();
    previousMonth.setMonth(previousMonth.getMonth() - 1);
    const billMonth = monthKey(previousMonth);
    const newMonth = monthKey();

    // Get all users
    const usersResult = await client.query('SELECT * FROM users');

    for (const user of usersResult.rows) {
      const customerId = user.customer_id;

      // Get monthly usage for previous month
      const usageResult = await client.query(
        'SELECT day, liters FROM monthly_usage WHERE customer_id = $1 AND month = $2',
        [customerId, billMonth]
      );

      const monthlyUsage = {};
      usageResult.rows.forEach(row => {
        monthlyUsage[row.day] = { liters: parseFloat(row.liters) };
      });

      const summary = await sumMonthUsage(customerId, monthlyUsage);
      const pricePerLiter = user.price_per_liter || 2.5;
      const totalCost = summary.totalLiters * pricePerLiter;

      // Insert bill
      await client.query(
        `INSERT INTO bills (
          customer_id, month, total_liters, total_cost, 
          highest_day_value, highest_day_liters, 
          lowest_day_value, lowest_day_liters, 
          average_liters, payment_status, generated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (customer_id, month) DO UPDATE SET
          total_liters = EXCLUDED.total_liters,
          total_cost = EXCLUDED.total_cost,
          highest_day_value = EXCLUDED.highest_day_value,
          highest_day_liters = EXCLUDED.highest_day_liters,
          lowest_day_value = EXCLUDED.lowest_day_value,
          lowest_day_liters = EXCLUDED.lowest_day_liters,
          average_liters = EXCLUDED.average_liters,
          payment_status = EXCLUDED.payment_status`,
        [
          customerId,
          billMonth,
          summary.totalLiters,
          totalCost,
          summary.highestDay.day,
          summary.highestDay.liters,
          summary.lowestDay.day,
          summary.lowestDay.liters,
          summary.averageLiters,
          totalCost > 0 ? 'UNPAID' : 'PAID',
          Date.now(),
        ]
      );

      // Update user
      await client.query(
        `UPDATE users SET
          monthly_bill = $1,
          balance = $2,
          payment_status = $3,
          valve_status = $4,
          valve_command = $5,
          current_month = $6,
          updated_at = CURRENT_TIMESTAMP
        WHERE customer_id = $7`,
        [
          totalCost,
          totalCost,
          totalCost > 0 ? 'UNPAID' : 'PAID',
          totalCost > 0 ? 'CLOSED' : 'OPEN',
          totalCost > 0 ? 'CLOSE' : 'OPEN',
          newMonth,
          customerId,
        ]
      );

      // Create notification
      await client.query(
        `INSERT INTO notifications (customer_id, type, title, body, read, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          customerId,
          'bill_ready',
          'Monthly bill ready',
          `Your ${billMonth} bill is FRW ${totalCost.toFixed(0)} for ${summary.totalLiters.toFixed(2)} L.`,
          false,
          Date.now(),
        ]
      );
    }

    await client.query('COMMIT');
    console.log(`✓ Generated bills for ${usersResult.rows.length} users for month: ${billMonth}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
