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
  pune: { latitude: 18.5204, longitude: 73.8567, radiusKm: 45 },
  "pimpri-chinchwad": { latitude: 18.6298, longitude: 73.7997, radiusKm: 35 },
  mumbai: { latitude: 19.076, longitude: 72.8777, radiusKm: 45 },
  mahabaleshwar: { latitude: 17.9307, longitude: 73.6477, radiusKm: 30 },
  shirdi: { latitude: 19.7645, longitude: 74.4762, radiusKm: 30 },
  nashik: { latitude: 19.9975, longitude: 73.7898, radiusKm: 40 },
  bhimashankar: { latitude: 19.072, longitude: 73.5357, radiusKm: 30 },
  "chhatrapati sambhajinagar": {
    latitude: 19.8762,
    longitude: 75.3433,
    radiusKm: 45,
  },
};

export function resolveCityFocusPoint(city?: string | null) {
  if (!city) return CITY_FOCUS_POINTS.pune;
  const key = city.trim().toLowerCase().replace(/\s+/g, " ");
  return CITY_FOCUS_POINTS[key] ?? CITY_FOCUS_POINTS.pune;
}
