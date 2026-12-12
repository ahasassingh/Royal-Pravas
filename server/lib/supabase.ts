import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env.js";

let _supabase: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!_supabase) {
    if (!env.supabaseUrl || !env.supabaseAnonKey) {
      throw new Error("Missing SUPABASE_URL / SUPABASE_ANON_KEY environment variables");
    }
    _supabase = createClient(env.supabaseUrl, env.supabaseAnonKey);
  }
  return _supabase;
}
