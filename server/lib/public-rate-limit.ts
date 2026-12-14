import { createHash } from "node:crypto";

interface RateBucket {
  count: number;
  windowStartMs: number;
}

const MAX_BUCKETS = 5000;
const publicFeasibilityBuckets = new Map<string, RateBucket>();

export interface PublicRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

function hashClientKey(rawKey: string): string {
  return createHash("sha256").update(rawKey).digest("hex").slice(0, 24);
}

export function extractPublicClientKey(req?: Request): string {
  if (!req || typeof req.headers?.get !== "function") {
    return "anonymous-local";
  }
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) return hashClientKey(`ip:${firstIp}`);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return hashClientKey(`ip:${realIp}`);
  const ua = req.headers.get("user-agent")?.trim() || "unknown";
  return hashClientKey(`ua:${ua.slice(0, 80)}`);
}

/**
 * Bounded sliding-window rate limiter for public feasibility evaluation.
 * Never persists raw IP addresses or customer PII.
 */
export function checkPublicFeasibilityRateLimit(
  clientKey: string,
  options?: { limit?: number; windowMs?: number; nowMs?: number },
): PublicRateLimitResult {
  const limit = options?.limit ?? 45;
  const windowMs = options?.windowMs ?? 60_000;
  const now = options?.nowMs ?? Date.now();

  if (publicFeasibilityBuckets.size > MAX_BUCKETS) {
    for (const [key, bucket] of publicFeasibilityBuckets.entries()) {
      if (now - bucket.windowStartMs >= windowMs) {
        publicFeasibilityBuckets.delete(key);
      }
    }
    if (publicFeasibilityBuckets.size > MAX_BUCKETS) {
      publicFeasibilityBuckets.clear();
    }
  }

  const existing = publicFeasibilityBuckets.get(clientKey);
  if (!existing || now - existing.windowStartMs >= windowMs) {
    publicFeasibilityBuckets.set(clientKey, { count: 1, windowStartMs: now });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= limit) {
    const remainingMs = Math.max(1000, windowMs - (now - existing.windowStartMs));
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(remainingMs / 1000),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetPublicFeasibilityRateLimiterForTests(): void {
  publicFeasibilityBuckets.clear();
}
