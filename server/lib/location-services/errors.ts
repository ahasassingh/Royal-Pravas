export type LocationServiceErrorCode =
  | "AUTH_ERROR"
  | "QUOTA_EXHAUSTED"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "INVALID_COORDINATES"
  | "UNREACHABLE_ROUTE"
  | "MALFORMED_RESPONSE"
  | "PROVIDER_UNAVAILABLE";

export class LocationServiceError extends Error {
  readonly code: LocationServiceErrorCode;
  readonly retryAfterSeconds?: number;
  readonly provider?: string;

  constructor(
    code: LocationServiceErrorCode,
    message: string,
    options?: {
      retryAfterSeconds?: number;
      provider?: string;
      cause?: unknown;
    },
  ) {
    super(redactSensitiveText(message));
    this.name = "LocationServiceError";
    this.code = code;
    this.retryAfterSeconds = options?.retryAfterSeconds;
    this.provider = options?.provider;
    if (options?.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

export function redactSensitiveText(input: string): string {
  return input
    .replace(/(api_key|authorization|bearer)\s*[=:]\s*[^\s,;]+/gi, "$1=[REDACTED]")
    .replace(/[A-Za-z0-9+/=_-]{32,}/g, "[REDACTED_TOKEN]");
}
