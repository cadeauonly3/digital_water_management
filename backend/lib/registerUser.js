async function getNextCustomerId(client) {
  await client.query(
    `INSERT INTO meta (key, value)
     VALUES ('lastCustomerNumber', '0')
     ON CONFLICT (key) DO NOTHING`
  );

  const currentResult = await client.query(
    'SELECT value::int AS value FROM meta WHERE key = $1 FOR UPDATE',
    ['lastCustomerNumber']
  );

  const maxExistingResult = await client.query(
    `SELECT COALESCE(MAX(split_part(customer_id, '-', 2)::int), 0) AS value
     FROM users`
  );

  const lastMeta = Number(currentResult.rows[0]?.value ?? 0);
  const lastExisting = Number(maxExistingResult.rows[0]?.value ?? 0);
  const last = Math.max(lastMeta, lastExisting);
  const next = last + 1;

  await client.query('UPDATE meta SET value = $1, updated_at = CURRENT_TIMESTAMP WHERE key = $2', [
    String(next),
    'lastCustomerNumber',
  ]);

  return `WC-${String(next).padStart(4, '0')}`;
}

function getCurrentMonthKey() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

async function registerWaterUser(client, payload) {
  const { name, phone, location, houseNumber, deviceId, tapName, pricePerLiter, email, uid, sectorId } = payload;

  if (!name || !phone || !email || !uid) {
    throw new Error('Missing required fields');
  }

  const customerId = await getNextCustomerId(client);
  const currentMonth = getCurrentMonthKey();
  const normalizedDeviceId = deviceId?.trim()?.toUpperCase() || null;

  if (normalizedDeviceId) {
    const deviceCheck = await client.query(
      'SELECT admin_registered, customer_id FROM devices WHERE device_id = $1',
      [normalizedDeviceId]
    );

    if (deviceCheck.rows.length === 0) {
      throw new Error(`Device ID ${normalizedDeviceId} is not recognized by the system. Please contact administration.`);
    }

    const device = deviceCheck.rows[0];
    if (!device.admin_registered) {
      throw new Error(`Device ID ${normalizedDeviceId} has not been activated for distribution yet.`);
    }

    if (device.customer_id) {
      throw new Error(`Device ID ${normalizedDeviceId} is already registered to another user.`);
    }
  }

  await client.query(
    `INSERT INTO users (
      customer_id, uid, email, name, phone, location, house_number, device_id,
      payment_status, valve_status, valve_command, price_per_liter,
      total_liters, last_notified_liters, balance, monthly_bill,
      current_month, device_online, last_device_sync_at, sector_id
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20
    )`,
    [
      customerId,
      uid,
      email.trim().toLowerCase(),
      name.trim(),
      phone.trim(),
      location?.trim() || null,
      houseNumber?.trim() || location?.trim() || null,
      normalizedDeviceId,
      'UNPAID',
      'CLOSED',
      'CLOSE',
      pricePerLiter || 2.5,
      0,
      0,
      0,
      0,
      currentMonth,
      false,
      0,
      sectorId || null,
    ]
  );

  if (normalizedDeviceId) {
    await client.query(
      `INSERT INTO devices (device_id, customer_id, online, last_seen)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (device_id) DO UPDATE
       SET customer_id = EXCLUDED.customer_id,
           online = EXCLUDED.online,
           last_seen = EXCLUDED.last_seen,
           updated_at = CURRENT_TIMESTAMP`,
      [normalizedDeviceId, customerId, false, Date.now()]
    );
    await client.query(
      `UPDATE devices
       SET tap_name = COALESCE(tap_name, $1),
           price_per_jerrycan = COALESCE(price_per_jerrycan, 50),
           liters_per_jerrycan = COALESCE(liters_per_jerrycan, 20),
           updated_at = CURRENT_TIMESTAMP
       WHERE device_id = $2`,
      [tapName?.trim() || normalizedDeviceId, normalizedDeviceId]
    );
  }

  return customerId;
}

module.exports = {
  getCurrentMonthKey,
  registerWaterUser,
};
