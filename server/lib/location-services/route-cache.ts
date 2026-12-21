import type {
  NormalizedRouteEndpoint,
  NormalizedRouteEstimate,
} from "../../../contracts/location-services.js";

const DEFAULT_ROUTE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_CACHE_ENTRIES = 1000;

interface CacheEntry {
  estimate: NormalizedRouteEstimate;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

export function buildRouteCacheKey(params: {
  provider: string;
  profile: string;
  origin: NormalizedRouteEndpoint;
  destination: NormalizedRouteEndpoint;
}): string {
  // Quantize to 5 decimals (~1.1m) without retaining raw residential addresses
  const oLat = params.origin.latitude.toFixed(5);
  const oLon = params.origin.longitude.toFixed(5);
  const dLat = params.destination.latitude.toFixed(5);
  const dLon = params.destination.longitude.toFixed(5);
  return `${params.provider}:${params.profile}:${oLat},${oLon}->${dLat},${dLon}`;
}

export function getCachedRouteEstimate(
  key: string,
): NormalizedRouteEstimate | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.estimate;
}

export function setCachedRouteEstimate(
  key: string,
  estimate: NormalizedRouteEstimate,
  ttlMs = DEFAULT_ROUTE_CACHE_TTL_MS,
): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, {
    estimate,
    expiresAt: Date.now() + ttlMs,
  });
}

export function clearRouteCache(): void {
  cache.clear();
}
