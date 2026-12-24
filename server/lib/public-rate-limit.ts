import { createHmac } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { getDb } from "../queries/connection.js";
import { extractSanitizedPgErrorDetails } from "./location-services/errors.js";

export type PublicRateLimitNamespace =
  | "lt_eval"
  | "lt_submit"
  | "loc_autocomplete"
  | "loc_geocode"
  | "loc_reverse";

export interface PublicRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
  reason?: string;
}

const memoryFallbackBuckets = new Map<
  string,
  { count: number; windowStartMs: number }
>();

function isProductionRuntime(): boolean {
  return (
    process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL)
  );
}

function getRateLimitKeySecret(): string | null {
  const configured =
    process.env.RATE_LIMIT_HMAC_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (configured) return configured;

  if (isProductionRuntime()) {
    return null;
  }
  return "royal-pravas-dev-only-rl-v1";
}

/**
 * Extracts a trusted client IP:
 * - On Vercel (process.env.VERCEL), ONLY trusts `x-vercel-forwarded-for`,
 *   which is controlled and sanitized by Vercel's edge proxy. Spoofed
 *   `x-forwarded-for` / `x-real-ip` headers are ignored.
 * - In local development/tests, falls back to `x-vercel-forwarded-for`,
 *   `x-real-ip`, or `x-forwarded-for`.
 * - Never incorporates User-Agent so header rotation cannot grant a new quota.
 */
export function extractTrustedClientIp(req?: Request): string {
  if (!req || typeof req.headers?.get !== "function") {
    return "local-test-client";
  }

  const vercelIp = req.headers
    .get("x-vercel-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  if (vercelIp) return vercelIp;

  if (process.env.VERCEL) {
    return "vercel-unattributed-client";
  }

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;

  return "anonymous-shared";
}

export function buildPublicRateLimitKey(
  namespace: PublicRateLimitNamespace,
  req?: Request,
): string | null {
  const secret = getRateLimitKeySecret();
  if (!secret) return null;
  const ip = extractTrustedClientIp(req);
  const digest = createHmac("sha256", secret)
    .update(`${namespace}:${ip}`)
    .digest("hex")
    .slice(0, 32);
  return `${namespace}:${digest}`;
}

/**
 * Atomic fixed-window PostgreSQL rate limiter.
 * - Uses single-statement INSERT ... ON CONFLICT DO UPDATE with PG NOW().
 * - Fails CLOSED in production if HMAC secret is missing or DB errors.
 */
export async function checkPublicRateLimit(params: {
  namespace: PublicRateLimitNamespace;
  req?: Request;
  limit?: number;
  windowMs?: number;
  overrideKey?: string;
  nowMs?: number;
  forceInMemory?: boolean;
}): Promise<PublicRateLimitResult> {
  const limit = params.limit ?? (params.namespace === "lt_submit" ? 10 : 45);
  const windowMs = params.windowMs ?? 60_000;
  const nowMs = params.nowMs ?? Date.now();
  const rateKey =
    params.overrideKey ?? buildPublicRateLimitKey(params.namespace, params.req);

  if (!rateKey) {
    console.error(
      "[PUBLIC RATE LIMIT] Missing RATE_LIMIT_HMAC_SECRET / SUPABASE_SERVICE_ROLE_KEY in production; failing closed.",
    );
    return {
      allowed: false,
      retryAfterSeconds: 60,
      remaining: 0,
      reason: "rate_limiter_misconfigured",
    };
  }

  if (params.forceInMemory || !process.env.DATABASE_URL?.trim()) {
    const existing = memoryFallbackBuckets.get(rateKey);
    if (!existing || nowMs - existing.windowStartMs >= windowMs) {
      memoryFallbackBuckets.set(rateKey, { count: 1, windowStartMs: nowMs });
      return { allowed: true, retryAfterSeconds: 0, remaining: limit - 1 };
    }
    if (existing.count >= limit) {
      const rem = Math.max(1000, windowMs - (nowMs - existing.windowStartMs));
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(rem / 1000),
        remaining: 0,
      };
    }
    existing.count += 1;
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, limit - existing.count),
    };
  }

  try {
    const db = getDb();
    const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));

    if (Math.random() < 0.1) {
      await db
        .delete(schema.publicRateLimits)
        .where(lt(schema.publicRateLimits.expiresAt, sql`NOW()`))
        .catch(() => undefined);
    }

    const [row] = await db
      .insert(schema.publicRateLimits)
      .values({
        rateKey,
        namespace: params.namespace,
        windowStart: sql`NOW()`,
        requestCount: 1,
        expiresAt: sql`NOW() + (${windowSeconds} * interval '1 second')`,
      })
      .onConflictDoUpdate({
        target: schema.publicRateLimits.rateKey,
        set: {
          windowStart: sql`CASE WHEN ${schema.publicRateLimits.expiresAt} <= NOW() THEN NOW() ELSE ${schema.publicRateLimits.windowStart} END`,
          requestCount: sql`CASE WHEN ${schema.publicRateLimits.expiresAt} <= NOW() THEN 1 ELSE ${schema.publicRateLimits.requestCount} + 1 END`,
          expiresAt: sql`CASE WHEN ${schema.publicRateLimits.expiresAt} <= NOW() THEN NOW() + (${windowSeconds} * interval '1 second') ELSE ${schema.publicRateLimits.expiresAt} END`,
        },
      })
      .returning({
        requestCount: schema.publicRateLimits.requestCount,
        retrySeconds: sql<number>`GREATEST(1, CEIL(EXTRACT(EPOCH FROM (${schema.publicRateLimits.expiresAt} - NOW()))))::int`,
      });

    const count = row?.requestCount ?? 1;
    if (count > limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          row?.retrySeconds ?? Math.ceil(windowMs / 1000),
        ),
        remaining: 0,
      };
    }

    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, limit - count),
    };
  } catch (err) {
    const pgDetails = extractSanitizedPgErrorDetails(err);
    console.error("[LOCATION_DATABASE_OPERATION_FAILED]", {
      event: "LOCATION_DATABASE_OPERATION_FAILED",
      subsystem: "public_rate_limiter",
      operation: "increment_rate_limit",
      namespace: params.namespace,
      sqlState: pgDetails.sqlState,
      errorClass: pgDetails.errorClass,
      isTimeout: pgDetails.isTimeout,
      providerRequestAttempted: false,
      message: pgDetails.message,
    });
    return {
      allowed: false,
      retryAfterSeconds: 30,
      remaining: 0,
      reason: "rate_limiter_unavailable",
    };
  }
}

export function resetPublicFeasibilityRateLimiterForTests(): void {
  memoryFallbackBuckets.clear();
}
