export function getTodayIsoIndia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function normalizeDepartureIsoDate(
  departureDate: Date | string | null | undefined,
): string | null {
  if (!departureDate) return null;
  if (departureDate instanceof Date) {
    if (Number.isNaN(departureDate.getTime())) return null;
    return departureDate.toISOString().slice(0, 10);
  }
  const str = String(departureDate).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1]!;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

export function isDepartureExpiredIndia(
  departureDate: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  const iso = normalizeDepartureIsoDate(departureDate);
  if (!iso) return false;
  return iso < getTodayIsoIndia(now);
}
