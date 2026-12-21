import { and, gt, inArray, lt, sql } from "drizzle-orm";
import * as schema from "../../../db/schema.js";
import type { getDb } from "../../queries/connection.js";
import type {
  NormalizedRouteEndpoint,
  NormalizedRouteEstimate,
} from "../../../contracts/location-services.js";

const DEFAULT_ROUTE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes (in-memory, session-scoped)
const SHARED_ATTRACTION_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (non-personal landmarks only)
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
  coordinateVersion?: string;
}): string {
  // Quantize to 5 decimals (~1.1m) without retaining raw residential addresses
  const oLat = params.origin.latitude.toFixed(5);
  const oLon = params.origin.longitude.toFixed(5);
  const dLat = params.destination.latitude.toFixed(5);
  const dLon = params.destination.longitude.toFixed(5);
  const ver = params.coordinateVersion ? `:${params.coordinateVersion}` : "";
  return `${params.provider}:${params.profile}:${oLat},${oLon}->${dLat},${dLon}${ver}`;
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

/**
 * Reads non-personal attraction-to-attraction route estimates from PostgreSQL.
 * Customer residential pickup/drop coordinates must NEVER be passed here.
 */
export async function getSharedAttractionRouteCache(
  db: ReturnType<typeof getDb>,
  keys: string[],
): Promise<
  Map<
    string,
    {
      distanceMetres: number | null;
      durationSeconds: number | null;
      status: string;
    }
  >
> {
  const out = new Map<
    string,
    {
      distanceMetres: number | null;
      durationSeconds: number | null;
      status: string;
    }
  >();
  if (keys.length === 0) return out;
  try {
    const now = new Date();
    const rows = await db
      .select({
        cacheKey: schema.localTourRouteCache.cacheKey,
        distanceMetres: schema.localTourRouteCache.distanceMetres,
        durationSeconds: schema.localTourRouteCache.durationSeconds,
        status: schema.localTourRouteCache.status,
      })
      .from(schema.localTourRouteCache)
      .where(
        and(
          inArray(schema.localTourRouteCache.cacheKey, keys),
          gt(schema.localTourRouteCache.expiresAt, now),
        ),
      );
    for (const r of rows) {
      out.set(r.cacheKey, {
        distanceMetres: r.distanceMetres,
        durationSeconds: r.durationSeconds,
        status: r.status,
      });
    }
  } catch {
    // Non-fatal: fall back to live matrix if cache table is unavailable
  }
  return out;
}

export async function setSharedAttractionRouteCache(
  db: ReturnType<typeof getDb>,
  entries: Array<{
    cacheKey: string;
    provider: string;
    profile: string;
    distanceMetres: number | null;
    durationSeconds: number | null;
    status: string;
  }>,
  ttlMs = SHARED_ATTRACTION_CACHE_TTL_MS,
): Promise<void> {
  if (entries.length === 0) return;
  try {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMs);
    for (const e of entries) {
      await db
        .insert(schema.localTourRouteCache)
        .values({
          cacheKey: e.cacheKey,
          provider: e.provider,
          profile: e.profile,
          distanceMetres: e.distanceMetres,
          durationSeconds: e.durationSeconds,
          status: e.status,
          expiresAt,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: schema.localTourRouteCache.cacheKey,
          set: {
            distanceMetres: e.distanceMetres,
            durationSeconds: e.durationSeconds,
            status: e.status,
            expiresAt,
            updatedAt: now,
          },
        });
    }
    // Opportunistic expired cleanup
    await db
      .delete(schema.localTourRouteCache)
      .where(lt(schema.localTourRouteCache.expiresAt, now));
  } catch {
    // Non-fatal
  }
}

export async function invalidateSharedRouteCache(
  db: ReturnType<typeof getDb>,
): Promise<void> {
  clearRouteCache();
  try {
    await db.execute(sql`DELETE FROM "local_tour_route_cache"`);
  } catch {
    // Non-fatal
  }
}
