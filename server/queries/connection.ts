import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../../db/schema.js";
import { env } from "../lib/env.js";

let pool: Pool | null = null;
let db: NodePgDatabase<typeof schema> | null = null;

export function getDb() {
  if (!db) {
    const isAutomatedTest =
      process.env.VITEST === "true" || process.env.PLAYWRIGHT_TEST === "true";
    if (isAutomatedTest && !process.env.TEST_DATABASE_URL?.trim()) {
      throw new Error(
        "TEST_DB_ISOLATION_ERROR: Refusing to connect to production DATABASE_URL during automated tests without TEST_DATABASE_URL.",
      );
    }
    const connectionString =
      (isAutomatedTest ? process.env.TEST_DATABASE_URL?.trim() : undefined) ||
      env.databaseUrl ||
      process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set");
    }
    const isLocal =
      connectionString.includes("localhost") ||
      connectionString.includes("127.0.0.1");

    pool = new Pool({
      connectionString,
      max: process.env.VERCEL ? 5 : 10,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 10000,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
    pool.on("error", (err) => {
      console.error("Postgres pool error:", err);
    });
    db = drizzle(pool, { schema });
  }
  return db;
}
