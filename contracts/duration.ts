/**
 * Computes human-readable trip duration (e.g. "1 Day" or "4 Days / 3 Nights")
 * automatically from YYYY-MM-DD departure and return dates.
 */
export function computeTripDurationLabel(
  departureDate: string,
  returnDate: string,
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(returnDate)) return null;

  const dep = new Date(`${departureDate}T00:00:00.000Z`);
  const ret = new Date(`${returnDate}T00:00:00.000Z`);
  if (
    Number.isNaN(dep.getTime()) ||
    Number.isNaN(ret.getTime()) ||
    !dep.toISOString().startsWith(departureDate) ||
    !ret.toISOString().startsWith(returnDate) ||
    ret < dep
  ) {
    return null;
  }

  const nights = Math.round((ret.getTime() - dep.getTime()) / 86_400_000);
  const days = nights + 1;
  if (days === 1) {
    return "1 Day";
  }
  return `${days} Days / ${nights} ${nights === 1 ? "Night" : "Nights"}`;
}
