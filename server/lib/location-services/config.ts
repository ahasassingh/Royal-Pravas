export const LOCATION_SERVICE_CONFIG = {
  requestTimeoutMs: 8_000,
  maxTransientRetries: 1,
  globalPerMinuteLimit: 30,
  globalDailyBudget: 1_500,
  clientAutocompletePerMin: 20,
  clientGeocodePerMin: 12,
  clientReversePerMin: 10,
  circuitBreakerFailureThreshold: 5,
  circuitBreakerCooldownMs: 60_000,
  dedupCacheTtlMs: 30_000,
  sameLocationThresholdMetres: 30,
} as const;

export const CITY_FOCUS_POINTS: Record<
  string,
  { latitude: number; longitude: number; radiusKm: number }
> = {
  pune: { latitude: 18.51, longitude: 73.85, radiusKm: 38 },
  "pimpri-chinchwad": { latitude: 18.6298, longitude: 73.7997, radiusKm: 30 },
  mumbai: { latitude: 19.04, longitude: 72.86, radiusKm: 32 },
  mahabaleshwar: { latitude: 17.9307, longitude: 73.72, radiusKm: 25 },
  shirdi: { latitude: 19.6, longitude: 74.55, radiusKm: 45 },
  nashik: { latitude: 19.96, longitude: 73.7, radiusKm: 40 },
  bhimashankar: { latitude: 19.072, longitude: 73.5357, radiusKm: 25 },
  "ajanta-ellora": { latitude: 20.25, longitude: 75.45, radiusKm: 65 },
  "chhatrapati sambhajinagar": {
    latitude: 19.8762,
    longitude: 75.3433,
    radiusKm: 45,
  },
};

export function resolveCityFocusPoint(cityOrKey?: string | null) {
  if (!cityOrKey) return CITY_FOCUS_POINTS.pune;
  const key = cityOrKey.trim().toLowerCase().replace(/\s+/g, " ");
  if (CITY_FOCUS_POINTS[key]) return CITY_FOCUS_POINTS[key]!;
  for (const [k, v] of Object.entries(CITY_FOCUS_POINTS)) {
    if (key.includes(k)) return v;
  }
  return CITY_FOCUS_POINTS.pune;
}
