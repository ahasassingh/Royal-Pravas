import "dotenv/config";

function optional(name: string, fallbackName?: string): string {
  return process.env[name] || (fallbackName ? process.env[fallbackName] : undefined) || "";
}

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
export const DEFAULT_AI_EXECUTION_BUDGET_MS = 120_000;
export const DEFAULT_GEMINI_REQUEST_TIMEOUT_MS = 95_000;

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export function getGeminiApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() || "";
}

function parsePositiveIntEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

export function getAiExecutionBudgetMs(): number {
  return parsePositiveIntEnv(
    "AI_EXECUTION_BUDGET_MS",
    DEFAULT_AI_EXECUTION_BUDGET_MS,
    5_000,
    290_000,
  );
}

export function getGeminiRequestTimeoutMs(): number {
  return parsePositiveIntEnv(
    "GEMINI_REQUEST_TIMEOUT_MS",
    DEFAULT_GEMINI_REQUEST_TIMEOUT_MS,
    3_000,
    280_000,
  );
}

export function isLocalTourCustomerPricingEnabled(): boolean {
  return process.env.LOCAL_TOUR_CUSTOMER_PRICING_ENABLED?.trim().toLowerCase() === "true";
}

export function isEnquiryOnlyModeEnabled(): boolean {
  return process.env.ROYAL_PRAVAS_ONLINE_PAYMENTS_ENABLED?.trim().toLowerCase() !== "true";
}

export function getOrsApiKey(): string {
  return process.env.ORS_API_KEY?.trim() || "";
}

export function getOrsRoutingBaseUrl(): string {
  return (
    process.env.ORS_ROUTING_BASE_URL?.trim().replace(/\/+$/, "") ||
    "https://api.heigit.org/openrouteservice/v2"
  );
}

export function getOrsGeocodingBaseUrl(): string {
  return (
    process.env.ORS_GEOCODING_BASE_URL?.trim().replace(/\/+$/, "") ||
    "https://api.heigit.org/pelias/v1"
  );
}

export function getLocalTourRoutingProvider(): string {
  return process.env.LOCAL_TOUR_ROUTING_PROVIDER?.trim().toLowerCase() || "ors";
}

export function isLocalTourDynamicRoutingEnabled(): boolean {
  return process.env.LOCAL_TOUR_DYNAMIC_ROUTING_ENABLED?.trim().toLowerCase() === "true";
}

export const env = {
  appSecret: optional("APP_SECRET"),
  isProduction: process.env.NODE_ENV === "production",
  databaseUrl: optional("DATABASE_URL"),
  supabaseUrl: optional("SUPABASE_URL", "VITE_SUPABASE_URL"),
  supabaseAnonKey: optional("SUPABASE_ANON_KEY", "VITE_SUPABASE_ANON_KEY"),
  ownerUnionId: process.env.OWNER_UNION_ID ?? "",
  smtpUser: process.env.SMTP_USER ?? "",
  smtpPass: process.env.SMTP_PASS ?? "",
  smtpTo: process.env.SMTP_TO ?? "",
};
