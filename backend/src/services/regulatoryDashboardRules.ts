const DAY_MS = 86_400_000;

function utcDateStart(value: string | Date): number | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function isUpcomingRegulatoryDeadline(
  dueDate: string | null | undefined,
  now: Date = new Date(),
  windowDays = 30,
): boolean {
  if (!dueDate || !Number.isInteger(windowDays) || windowDays < 0) return false;
  const dueDay = utcDateStart(dueDate);
  const today = utcDateStart(now);
  if (dueDay === null || today === null) return false;
  return dueDay >= today && dueDay <= today + windowDays * DAY_MS;
}
