import type { MonthlyReport, MonthlyUsage, WaterUser } from '../types';

export function buildMonthlyReport(
  user: WaterUser,
  month: string
): MonthlyReport | null {
  const usage = user.monthlyUsage?.[month];
  if (!usage) return null;

  const dailyBreakdown = Object.entries(usage)
    .map(([day, data]) => ({ day, liters: data.liters ?? 0 }))
    .sort((a, b) => a.day.localeCompare(b.day));

  if (dailyBreakdown.length === 0) return null;

  const totalLiters = dailyBreakdown.reduce((sum, d) => sum + d.liters, 0);
  const price = user.pricePerLiter ?? 0;

  let highest = dailyBreakdown[0];
  let lowest = dailyBreakdown[0];
  for (const d of dailyBreakdown) {
    if (d.liters > highest.liters) highest = d;
    if (d.liters < lowest.liters) lowest = d;
  }

  return {
    month,
    totalLiters,
    totalCost: totalLiters * price,
    highestDay: { day: highest.day, liters: highest.liters },
    lowestDay: { day: lowest.day, liters: lowest.liters },
    averageLiters: totalLiters / dailyBreakdown.length,
    dailyBreakdown,
  };
}

export function getMonthTotalLiters(usage?: MonthlyUsage): number {
  if (!usage) return 0;
  return Object.values(usage).reduce((sum, d) => sum + (d.liters ?? 0), 0);
}
