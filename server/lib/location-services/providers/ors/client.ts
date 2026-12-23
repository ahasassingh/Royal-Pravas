import { getOrsApiKey } from "../../../env.js";
import { LOCATION_SERVICE_CONFIG } from "../../config.js";
import { LocationServiceError } from "../../errors.js";
import {
  assertCircuitClosed,
  consumeProviderQuota,
  recordProviderFailure,
  recordProviderSuccess,
} from "../../quota-manager.js";

export interface OrsHttpOptions {
  method: "GET" | "POST";
  url: string;
  body?: unknown;
  fetchImpl?: typeof fetch;
  skipQuota?: boolean;
}

export async function callOrsApi(opts: OrsHttpOptions): Promise<unknown> {
  const apiKey = getOrsApiKey();
  if (!apiKey) {
    throw new LocationServiceError(
      "PROVIDER_NOT_CONFIGURED",
      "OpenRouteService API key is not configured.",
      { provider: "ors" },
    );
  }

  assertCircuitClosed("ors");
  if (!opts.skipQuota) {
    await consumeProviderQuota("ors");
  }

  const fetchFn = opts.fetchImpl ?? fetch;
  const maxAttempts = 1 + LOCATION_SERVICE_CONFIG.maxTransientRetries;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      LOCATION_SERVICE_CONFIG.requestTimeoutMs,
    );

    try {
      const headers: Record<string, string> = {
        Authorization: apiKey,
        Accept: "application/json, application/geo+json",
      };
      if (opts.method === "POST") {
        headers["Content-Type"] = "application/json";
      }

      const res = await fetchFn(opts.url, {
        method: opts.method,
        headers,
        body: opts.method === "POST" ? JSON.stringify(opts.body) : undefined,
        signal: controller.signal,
      });

      if (res.status === 401 || res.status === 403) {
        recordProviderFailure();
        throw new LocationServiceError(
          "PROVIDER_AUTHENTICATION_FAILED",
          "Location provider authentication failed.",
          { provider: "ors", httpStatus: res.status },
        );
      }
      if (res.status === 429) {
        const retryAfter = Number(res.headers.get("retry-after")) || 60;
        recordProviderFailure();
        throw new LocationServiceError(
          "PROVIDER_RATE_LIMITED",
          "Location provider rate limit exceeded.",
          { provider: "ors", retryAfterSeconds: retryAfter, httpStatus: 429 },
        );
      }
      if (res.status === 404 || res.status === 410) {
        recordProviderFailure();
        throw new LocationServiceError(
          "PROVIDER_ENDPOINT_INVALID",
          `Location provider endpoint invalid or deprecated (HTTP ${res.status}).`,
          { provider: "ors", httpStatus: res.status },
        );
      }
      if (res.status === 400 || res.status === 422) {
        throw new LocationServiceError(
          "PROVIDER_INVALID_RESPONSE",
          `Location provider rejected request (HTTP ${res.status}).`,
          { provider: "ors", httpStatus: res.status },
        );
      }
      if (!res.ok) {
        if (attempt < maxAttempts && res.status >= 500) {
          continue;
        }
        recordProviderFailure();
        throw new LocationServiceError(
          "PROVIDER_UNAVAILABLE",
          `Location provider error (HTTP ${res.status}).`,
          { provider: "ors", httpStatus: res.status },
        );
      }

      const json = (await res.json()) as unknown;
      recordProviderSuccess();
      return json;
    } catch (err) {
      if (err instanceof LocationServiceError) {
        throw err;
      }
      const isAbort =
        err instanceof Error &&
        (err.name === "AbortError" ||
          err.message.toLowerCase().includes("abort"));
      if (isAbort) {
        if (attempt < maxAttempts) {
          continue;
        }
        recordProviderFailure();
        throw new LocationServiceError(
          "PROVIDER_TIMEOUT",
          "Location provider request timed out.",
          { provider: "ors", cause: err },
        );
      }
      if (attempt < maxAttempts) {
        continue;
      }
      recordProviderFailure();
      throw new LocationServiceError(
        "PROVIDER_UNAVAILABLE",
        "Location provider network request failed.",
        { provider: "ors", cause: err },
      );
    } finally {
      clearTimeout(timer);
    }
  }

  throw new LocationServiceError(
    "PROVIDER_UNAVAILABLE",
    "Location provider unavailable.",
    { provider: "ors" },
  );
}
