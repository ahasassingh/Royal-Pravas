import "dotenv/config";
import { assertIsolatedTestDatabase } from "./server/lib/test-db-guard.js";

/**
 * Test Database Isolation Safeguard (Vitest)
 *
 * Strictly enforces that Vitest database-mutating tests NEVER run against
 * the production database. No override flag is permitted.
 */
const testDbUrl = process.env.TEST_DATABASE_URL?.trim();
const prodDbUrl = process.env.DATABASE_URL?.trim();

if (testDbUrl) {
  await assertIsolatedTestDatabase({
    testDatabaseUrl: testDbUrl,
    productionDatabaseUrl: prodDbUrl,
  });
  process.env.DATABASE_URL = testDbUrl;
} else {
  delete process.env.DATABASE_URL;
}
