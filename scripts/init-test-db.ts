import "dotenv/config";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { assertIsolatedTestDatabase } from "../server/lib/test-db-guard.js";

/**
 * Repeatable Test Database Initialization Script
 *
 * Applies all Drizzle SQL migrations (db/migrations/*.sql) to TEST_DATABASE_URL
 * after verifying that TEST_DATABASE_URL is strictly isolated from production DATABASE_URL.
 */
async function main() {
  const testUrl = process.env.TEST_DATABASE_URL?.trim();
  const prodUrl = process.env.DATABASE_URL?.trim();

  const identity = await assertIsolatedTestDatabase({
    testDatabaseUrl: testUrl,
    productionDatabaseUrl: prodUrl,
  });

  console.log(
    `Verified isolated test database: ${identity.databaseName} (oid=${identity.databaseOid})`,
  );

  const isLocal =
    testUrl!.includes("localhost") || testUrl!.includes("127.0.0.1");
  const pool = new Pool({
    connectionString: testUrl,
    max: 2,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  try {
    const migrationsDir = path.resolve(process.cwd(), "db/migrations");
    const sqlFiles = readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of sqlFiles) {
      const ddl = readFileSync(path.join(migrationsDir, file), "utf8");
      if (!ddl.trim()) continue;
      await pool.query(ddl);
      console.log(`Applied migration: ${file}`);
    }

    console.log(
      `Test database schema initialization complete (${sqlFiles.length} migration files).`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
