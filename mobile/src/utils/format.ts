export function formatLiters(liters: number): string {
  return `${liters.toFixed(2)} L`;
}

export function litersToJerrycans(liters: number, litersPerJerrycan: number = 20): number {
  if (!liters || liters <= 0) return 0;
  return Math.round((liters / litersPerJerrycan) * 100) / 100; // Round to 2 decimals
}

export function jerrycansToLiters(jerrycans: number, litersPerJerrycan: number = 20): number {
  if (!jerrycans || jerrycans <= 0) return 0;
  return jerrycans * litersPerJerrycan;
}

export function formatJerrycans(jerrycans: number): string {
  if (!jerrycans || jerrycans <= 0) return '0 Jerrycans';
  if (jerrycans === 1) return '1 Jerrycan';
  return `${jerrycans.toLocaleString('en-RW', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Jerrycans`;
}

export function formatCurrency(amount: number): string {
  return `FRW ${amount.toLocaleString('en-RW', { maximumFractionDigits: 0 })}`;
}

export function formatRate(rate: number): string {
  return `FRW ${Number(rate).toFixed(2)}/L`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return monthKey;
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
  });
}

export function getDayKey(date = new Date()): string {
  return `day${String(date.getDate()).padStart(2, '0')}`;
}

export function generateTransactionId(): string {
  return `TXN-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export function safeFormatTime(value: number | string | Date | null | undefined): string {
  if (!value) return '-- : --';
  const date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return '-- : --';
  return date.toLocaleTimeString();
}

export function safeFormatDate(value: number | string | Date | null | undefined): string {
  if (!value) return '-- : --';
  const date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return '-- : --';
  return date.toLocaleDateString();
}
