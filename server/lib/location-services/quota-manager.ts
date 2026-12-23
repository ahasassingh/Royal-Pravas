import { sql } from "drizzle-orm";
import * as schema from "../../../db/schema.js";
import { getDb } from "../../queries/connection.js";
import { LOCATION_SERVICE_CONFIG } from "./config.js";
import { LocationServiceError } from "./errors.js";

let consecutiveFailures = 0;
let circuitOpenUntilMs = 0;

export function assertCircuitClosed(provider: string) {
  if (Date.now() < circuitOpenUntilMs) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((circuitOpenUntilMs - Date.now()) / 1000),
    );
    throw new LocationServiceError(
      "CIRCUIT_BREAKER_OPEN",
      `Location provider (${provider}) temporarily paused after repeated failures.`,
      { provider, retryAfterSeconds },
    );
  }
}

export function recordProviderSuccess() {
  consecutiveFailures = 0;
  circuitOpenUntilMs = 0;
}

export function recordProviderFailure() {
  consecutiveFailures += 1;
  if (
    consecutiveFailures >= LOCATION_SERVICE_CONFIG.circuitBreakerFailureThreshold
  ) {
    circuitOpenUntilMs =
      Date.now() + LOCATION_SERVICE_CONFIG.circuitBreakerCooldownMs;
  }
}

export function resetLocationCircuitBreaker() {
  consecutiveFailures = 0;
  circuitOpenUntilMs = 0;
}

async function incrementAtomicQuota(params: {
  namespace: string;
  bucketKey: string;
  maxRequests: number;
  windowSeconds: number;
}): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const db = getDb();
  const windowMs = params.windowSeconds * 1000;
  const nowMs = Date.now();
  const windowStartMs = Math.floor(nowMs / windowMs) * windowMs;
  const windowStart = new Date(windowStartMs);
  const expiresAt = new Date(windowStartMs + windowMs);
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((expiresAt.getTime() - nowMs) / 1000),
  );

  const [row] = await db
    .insert(schema.publicRateLimits)
    .values({
      rateKey: params.bucketKey,
      namespace: params.namespace,
      windowStart,
      requestCount: 1,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: [
        schema.publicRateLimits.rateKey,
        schema.publicRateLimits.windowStart,
      ],
      set: {
        requestCount: sql`${schema.publicRateLimits.requestCount} + 1`,
        expiresAt,
      },
    })
    .returning({ requestCount: schema.publicRateLimits.requestCount });

  return {
    allowed: (row?.requestCount ?? 1) <= params.maxRequests,
    retryAfterSeconds,
  };
}

/**
 * Enforces cross-instance PostgreSQL-backed per-minute and daily provider budgets
 * so Vercel serverless instances share a single conservative quota cap.
 */
export async function consumeProviderQuota(provider: string): Promise<void> {
  try {
    const minCheck = await incrementAtomicQuota({
      namespace: "loc_global_min",
      bucketKey: provider,
      maxRequests: LOCATION_SERVICE_CONFIG.globalPerMinuteLimit,
      windowSeconds: 60,
    });
    if (!minCheck.allowed) {
      throw new LocationServiceError(
        "RATE_LIMITED",
        "Location service minute quota reached. Please try again shortly.",
        { provider, retryAfterSeconds: minCheck.retryAfterSeconds },
      );
    }

    const dayCheck = await incrementAtomicQuota({
      namespace: "loc_global_day",
      bucketKey: provider,
      maxRequests: LOCATION_SERVICE_CONFIG.globalDailyBudget,
      windowSeconds: 86_400,
    });
    if (!dayCheck.allowed) {
      throw new LocationServiceError(
        "QUOTA_EXHAUSTED",
        "Daily location service budget reached. Manual address entry remains available.",
        { provider, retryAfterSeconds: dayCheck.retryAfterSeconds },
      );
    }
  } catch (err) {
    if (err instanceof LocationServiceError) throw err;
    throw new LocationServiceError(
      "DATABASE_UNAVAILABLE",
      "Location quota database check unavailable.",
      { provider, cause: err },
    );
  }
}
