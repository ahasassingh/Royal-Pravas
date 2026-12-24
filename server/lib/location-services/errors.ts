export type LocationDiagnosticCode =
  | "PROVIDER_NOT_CONFIGURED"
  | "PROVIDER_AUTHENTICATION_FAILED"
  | "PROVIDER_ENDPOINT_INVALID"
  | "PROVIDER_RATE_LIMITED"
  | "APPLICATION_RATE_LIMITED"
  | "PROVIDER_TIMEOUT"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_INVALID_RESPONSE"
  | "CIRCUIT_BREAKER_OPEN"
  | "DATABASE_UNAVAILABLE"
  | "LOCATION_NOT_FOUND";

export type LocationServiceErrorCode =
  | LocationDiagnosticCode
  | "AUTH_ERROR"
  | "QUOTA_EXHAUSTED"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "INVALID_COORDINATES"
  | "UNREACHABLE_ROUTE"
  | "MALFORMED_RESPONSE";

export class LocationServiceError extends Error {
  readonly code: LocationServiceErrorCode;
  readonly retryAfterSeconds?: number;
  readonly provider?: string;
  readonly httpStatus?: number;

  constructor(
    code: LocationServiceErrorCode,
    message: string,
    options?: {
      retryAfterSeconds?: number;
      provider?: string;
      httpStatus?: number;
      cause?: unknown;
    },
  ) {
    super(redactSensitiveText(message));
    this.name = "LocationServiceError";
    this.code = code;
    this.retryAfterSeconds = options?.retryAfterSeconds;
    this.provider = options?.provider;
    this.httpStatus = options?.httpStatus;
    if (options?.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

export function classifyLocationDiagnosticCode(
  err: LocationServiceError,
): LocationDiagnosticCode {
  switch (err.code) {
    case "PROVIDER_NOT_CONFIGURED":
    case "PROVIDER_AUTHENTICATION_FAILED":
    case "PROVIDER_ENDPOINT_INVALID":
    case "PROVIDER_RATE_LIMITED":
    case "APPLICATION_RATE_LIMITED":
    case "PROVIDER_TIMEOUT":
    case "PROVIDER_UNAVAILABLE":
    case "PROVIDER_INVALID_RESPONSE":
    case "CIRCUIT_BREAKER_OPEN":
    case "DATABASE_UNAVAILABLE":
    case "LOCATION_NOT_FOUND":
      return err.code;
    case "AUTH_ERROR":
      return "PROVIDER_AUTHENTICATION_FAILED";
    case "QUOTA_EXHAUSTED":
    case "RATE_LIMITED":
      return "APPLICATION_RATE_LIMITED";
    case "TIMEOUT":
      return "PROVIDER_TIMEOUT";
    case "MALFORMED_RESPONSE":
      return "PROVIDER_INVALID_RESPONSE";
    case "INVALID_COORDINATES":
    case "UNREACHABLE_ROUTE":
      return "LOCATION_NOT_FOUND";
  }
}

export function redactSensitiveText(input: string): string {
  return input
    .replace(/postgres(?:ql)?:\/\/[^\s,;]+/gi, "[REDACTED_DSN]")
    .replace(/(api_key|authorization|bearer|password)\s*[=:]\s*[^\s,;]+/gi, "$1=[REDACTED]")
    .replace(/[A-Za-z0-9+/=_-]{32,}/g, "[REDACTED_TOKEN]");
}

export function extractSanitizedPgErrorDetails(err: unknown): {
  errorClass: string;
  sqlState: string | null;
  isTimeout: boolean;
  message: string;
} {
  const obj = err && typeof err === "object" ? (err as Record<string, unknown>) : null;
  const cause =
    obj?.cause && typeof obj.cause === "object"
      ? (obj.cause as Record<string, unknown>)
      : null;
  const sqlState =
    (typeof obj?.code === "string" && obj.code) ||
    (typeof cause?.code === "string" && cause.code) ||
    null;
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof cause?.message === "string"
        ? cause.message
        : String(err ?? "Unknown database error");
  const lower = rawMessage.toLowerCase();
  const isTimeout =
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    sqlState === "57014";
  return {
    errorClass: err instanceof Error ? err.constructor.name : typeof err,
    sqlState,
    isTimeout,
    message: redactSensitiveText(rawMessage).slice(0, 240),
  };
}
