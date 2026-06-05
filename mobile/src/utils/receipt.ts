import type { PaymentRecord } from '../types';
import { formatCurrency, formatLiters, litersToJerrycans, formatJerrycans } from './format';

export function buildReceiptHtml(
  record: PaymentRecord,
  customerName: string
): string {
  const date = new Date(record.paidAt).toLocaleString();
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: Arial, sans-serif; padding: 24px; color: #134E4A; }
    h1 { color: #0D9488; font-size: 22px; }
    .row { margin: 8px 0; }
    .label { color: #64748B; font-size: 12px; }
    .value { font-size: 16px; font-weight: bold; }
    hr { border: none; border-top: 1px solid #CCFBF1; margin: 16px 0; }
  </style>
</head>
<body>
  <h1>Smart Water - Payment Receipt</h1>
  <hr />
  <div class="row"><div class="label">Water Customer ID</div><div class="value">${record.customerId}</div></div>
  <div class="row"><div class="label">Customer Name</div><div class="value">${customerName}</div></div>
  <div class="row"><div class="label">Billing Month</div><div class="value">${record.month}</div></div>
  <div class="row"><div class="label">Total Usage</div><div class="value">${formatJerrycans(litersToJerrycans(record.totalLiters))}</div></div>
  <div class="row"><div class="label">Amount Paid</div><div class="value">${formatCurrency(record.amountPaid)}</div></div>
  <div class="row"><div class="label">Transaction ID</div><div class="value">${record.transactionId}</div></div>
  <div class="row"><div class="label">Date</div><div class="value">${date}</div></div>
  <hr />
  <p style="font-size:12px;color:#64748B;">Thank you for your payment. Your water supply has been restored.</p>
</body>
</html>`;
}
