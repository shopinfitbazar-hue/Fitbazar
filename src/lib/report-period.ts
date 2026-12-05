export type NepalDateRange = {
  startDate: string;
  endDate: string;
  periodStart: Date;
  periodEnd: Date;
};

function isDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseNepalDateRange(startDate: unknown, endDate: unknown): NepalDateRange | null {
  if (typeof startDate !== "string" || typeof endDate !== "string" || !isDateKey(startDate) || !isDateKey(endDate)) return null;
  if (endDate < startDate) return null;

  const periodStart = new Date(`${startDate}T00:00:00.000+05:45`);
  const periodEnd = new Date(`${endDate}T00:00:00.000+05:45`);
  periodEnd.setUTCDate(periodEnd.getUTCDate() + 1);
  if (periodEnd.getTime() - periodStart.getTime() > 366 * 24 * 60 * 60 * 1000) return null;
  return { startDate, endDate, periodStart, periodEnd };
}

function nepalDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function shiftDateKey(value: string, days: number) {
  const date = new Date(`${value}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function getPreviousNepalDayRange(now = new Date()) {
  const yesterday = shiftDateKey(nepalDateKey(now), -1);
  return parseNepalDateRange(yesterday, yesterday)!;
}
