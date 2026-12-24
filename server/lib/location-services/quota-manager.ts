import { sql } from "drizzle-orm";
import * as schema from "../../../db/schema.js";
import { getDb } from "../../queries/connection.js";
import { LOCATION_SERVICE_CONFIG } from "./config.js";
import {
  extractSanitizedPgErrorDetails,
  LocationServiceError,
} from "./errors.js";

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
  const rateKey = `${params.namespace}:${params.bucketKey}`;
  const windowSeconds = Math.max(1, Math.round(params.windowSeconds));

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

  return {
    allowed: (row?.requestCount ?? 1) <= params.maxRequests,
    retryAfterSeconds: Math.max(1, row?.retrySeconds ?? windowSeconds),
  };
}

/**
 * Enforces cross-instance PostgreSQL-backed per-minute and daily provider budgets
 * so Vercel serverless instances share a single conservative quota cap.
 */
export async function consumeProviderQuota(provider: string): Promise<void> {
  const startedAt = Date.now();
  let activeNamespace = "loc_global_min";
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

    activeNamespace = "loc_global_day";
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
    const pgDetails = extractSanitizedPgErrorDetails(err);
    console.error("[LOCATION_DATABASE_OPERATION_FAILED]", {
      event: "LOCATION_DATABASE_OPERATION_FAILED",
      subsystem: "provider_quota_manager",
      operation: "increment_provider_quota",
      namespace: activeNamespace,
      provider,
      sqlState: pgDetails.sqlState,
      errorClass: pgDetails.errorClass,
      isTimeout: pgDetails.isTimeout,
      providerRequestAttempted: false,
      durationMs: Date.now() - startedAt,
      message: pgDetails.message,
    });
    throw new LocationServiceError(
      "DATABASE_UNAVAILABLE",
      "Location quota database check unavailable.",
      { provider, cause: err },
    );
  }
}
