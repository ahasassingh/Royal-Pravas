import "dotenv/config";

function required(name: string, fallbackName?: string): string {
  const value = process.env[name] || (fallbackName ? process.env[fallbackName] : undefined);
  if (!value && process.env.NODE_ENV === "production") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value ?? "";
}

export const env = {
  appSecret: process.env.APP_SECRET ?? "",
  isProduction: process.env.NODE_ENV === "production",
  databaseUrl: required("DATABASE_URL"),
  supabaseUrl: required("SUPABASE_URL", "VITE_SUPABASE_URL"),
  supabaseAnonKey: required("SUPABASE_ANON_KEY", "VITE_SUPABASE_ANON_KEY"),
  ownerUnionId: process.env.OWNER_UNION_ID ?? "",
  smtpUser: process.env.SMTP_USER ?? "",
  smtpPass: process.env.SMTP_PASS ?? "",
  smtpTo: process.env.SMTP_TO ?? "",
};
