export function getMonthlyConversionRate(visits: number, conversions: number) {
  if (visits <= 0 || conversions <= 0) return 0;
  return Math.round((conversions / visits) * 1000) / 10;
}
