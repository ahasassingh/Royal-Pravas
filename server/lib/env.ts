import "dotenv/config";

function optional(name: string, fallbackName?: string): string {
  return process.env[name] || (fallbackName ? process.env[fallbackName] : undefined) || "";
}

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export function getGeminiApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() || "";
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
