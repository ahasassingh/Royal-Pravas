import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../../db/schema.js";
import { env } from "../lib/env.js";

let client: postgres.Sql | null = null;
let db: any = null;

export function getDb() {
  if (!db) {
    const connectionString = env.databaseUrl || process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set");
    }
    // For local dev / serverless environment, sometimes we need to configure connection options
    client = postgres(connectionString, {
      max: process.env.VERCEL ? 1 : 10,
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false,
    });
    db = drizzle(client, { schema });
  }
  return db;
}
