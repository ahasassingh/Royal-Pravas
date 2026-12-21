interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const inFlight = new Map<string, Promise<unknown>>();
const shortCache = new Map<string, CacheEntry<unknown>>();
const MAX_CACHE_ENTRIES = 250;

export async function deduplicateRequest<T>(
  key: string,
  ttlMs: number,
  fn: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const cached = shortCache.get(key) as CacheEntry<T> | undefined;
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }
  if (cached) {
    shortCache.delete(key);
  }

  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const promise = fn()
    .then((result) => {
      if (shortCache.size >= MAX_CACHE_ENTRIES) {
        const firstKey = shortCache.keys().next().value;
        if (firstKey !== undefined) {
          shortCache.delete(firstKey);
        }
      }
      shortCache.set(key, { value: result, expiresAt: Date.now() + ttlMs });
      return result;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
}

export function clearLocationDeduplicationCache() {
  inFlight.clear();
  shortCache.clear();
}
