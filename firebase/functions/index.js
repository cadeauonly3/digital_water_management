const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onValueWritten, onValueCreated } = require('firebase-functions/v2/database');
const { initializeApp } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');

initializeApp();
const db = getDatabase();

function monthKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function sumMonthUsage(monthUsage = {}) {
  const dailyBreakdown = Object.entries(monthUsage)
    .map(([day, entry]) => ({ day, liters: Number(entry?.liters) || 0 }))
    .sort((a, b) => a.day.localeCompare(b.day));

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

async function pushNotification(customerId, payload) {
  await db.ref(`notifications/${customerId}`).push({
    ...payload,
    read: false,
    createdAt: Date.now(),
  });
}

exports.generateMonthlyBills = onSchedule('5 0 1 * *', async () => {
  const usersSnap = await db.ref('users').once('value');
  if (!usersSnap.exists()) return;

  const previousMonth = new Date();
  previousMonth.setMonth(previousMonth.getMonth() - 1);
  const billMonth = monthKey(previousMonth);
  const newMonth = monthKey();
  const updates = {};
  const notifications = [];

  usersSnap.forEach((child) => {
    const customerId = child.key;
    const user = child.val();
    const monthUsage = user?.monthlyUsage?.[billMonth] || {};
    const summary = sumMonthUsage(monthUsage);
    const pricePerLiter = Number(user?.pricePerLiter ?? user?.settings?.pricePerLiter ?? 50);
    const totalCost = summary.totalLiters * pricePerLiter;

    updates[`users/${customerId}/monthlyBill`] = totalCost;
    updates[`users/${customerId}/balance`] = totalCost;
    updates[`users/${customerId}/paymentStatus`] = totalCost > 0 ? 'UNPAID' : 'PAID';
    updates[`users/${customerId}/valveStatus`] = totalCost > 0 ? 'CLOSED' : 'OPEN';
    updates[`users/${customerId}/valveCommand`] = totalCost > 0 ? 'CLOSE' : 'OPEN';
    updates[`users/${customerId}/currentMonth`] = newMonth;
    updates[`users/${customerId}/updatedAt`] = Date.now();
    updates[`bills/${customerId}/${billMonth}`] = {
      month: billMonth,
      totalLiters: summary.totalLiters,
      totalCost,
      highestDay: summary.highestDay,
      lowestDay: summary.lowestDay,
      averageLiters: summary.averageLiters,
      paymentStatus: totalCost > 0 ? 'UNPAID' : 'PAID',
      generatedAt: Date.now(),
    };

    notifications.push(
      pushNotification(customerId, {
        type: 'bill_ready',
        title: 'Monthly bill ready',
        body: `Your ${billMonth} bill is UGX ${totalCost.toFixed(0)} for ${summary.totalLiters.toFixed(2)} L.`,
      })
    );
  });

  await db.ref().update(updates);
  await Promise.all(notifications);
});

exports.onPaymentStatusChange = onValueWritten('/users/{customerId}/paymentStatus', async (event) => {
  const customerId = event.params.customerId;
  const before = event.data.before.val();
  const after = event.data.after.val();

  if (!after || before === after) return;

  const valveStatus = after === 'PAID' ? 'OPEN' : 'CLOSED';
  const valveCommand = after === 'PAID' ? 'OPEN' : 'CLOSE';

  await db.ref(`users/${customerId}`).update({
    valveStatus,
    valveCommand,
    updatedAt: Date.now(),
  });

  if (after === 'UNPAID') {
    await pushNotification(customerId, {
      type: 'cutoff_warning',
      title: 'Water supply restricted',
      body: 'Your account is unpaid. The system will close the valve automatically.',
    });
  }
});

exports.onTotalLitersChange = onValueWritten('/users/{customerId}/totalLiters', async (event) => {
  const customerId = event.params.customerId;
  const before = Number(event.data.before.val() || 0);
  const after = Number(event.data.after.val() || 0);
  if (after <= before) return;

  const userSnap = await db.ref(`users/${customerId}`).once('value');
  const user = userSnap.val();
  if (!user) return;

  const threshold = 5;
  const lastNotified = Number(user.lastNotifiedLiters || 0);
  const crossed = Math.floor(after / threshold) > Math.floor(lastNotified / threshold);
  if (!crossed) return;

  const newMark = Math.floor(after / threshold) * threshold;
  await db.ref(`users/${customerId}/lastNotifiedLiters`).set(newMark);
  await pushNotification(customerId, {
    type: 'usage_alert',
    title: 'Water usage alert',
    body: `You have used ${after.toFixed(2)} L. A new 5 L threshold has been reached.`,
  });
});

exports.paymentReminders = onSchedule('0 9 15 * *', async () => {
  const usersSnap = await db.ref('users').orderByChild('paymentStatus').equalTo('UNPAID').once('value');
  if (!usersSnap.exists()) return;

  const jobs = [];
  usersSnap.forEach((child) => {
    jobs.push(
      pushNotification(child.key, {
        type: 'payment_reminder',
        title: 'Payment reminder',
        body: 'Your water bill is due. Pay now to avoid an automatic cut-off.',
      })
    );
  });
  await Promise.all(jobs);
});

exports.onPaymentRecorded = onValueCreated('/payments/{customerId}/{paymentId}', async (event) => {
  const customerId = event.params.customerId;
  const payment = event.data.val();
  if (!payment || payment.status !== 'VERIFIED') return;

  await db.ref(`users/${customerId}`).update({
    paymentStatus: 'PAID',
    valveStatus: 'OPEN',
    valveCommand: 'OPEN',
    balance: 0,
    monthlyBill: 0,
    latestTransactionId: payment.transactionId || '',
    updatedAt: Date.now(),
  });

  const billMonth = payment.month || monthKey();
  await db.ref(`bills/${customerId}/${billMonth}/paymentStatus`).set('PAID');

  await pushNotification(customerId, {
    type: 'payment_success',
    title: 'Payment successful',
    body: `Payment received for ${billMonth}. Water service is now active.`,
  });
});

exports.onDeviceHeartbeat = onValueWritten('/devices/{deviceId}', async (event) => {
  const after = event.data.after.val();
  if (!after?.customerId) return;

  const online = Boolean(after.online);
  const lastSeen = Number(after.lastSeen || Date.now());
  await db.ref(`users/${after.customerId}`).update({
    deviceOnline: online,
    lastDeviceSyncAt: lastSeen,
    updatedAt: Date.now(),
  });
});
