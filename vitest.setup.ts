import "dotenv/config";

/**
 * Test Database Isolation Safeguard (Vitest)
 *
 * Never allow Vitest integration tests to mutate the production DATABASE_URL.
 * - If TEST_DATABASE_URL is configured (and distinct from production DATABASE_URL),
 *   route all test DB connections to TEST_DATABASE_URL.
 * - Otherwise, clear DATABASE_URL inside the Vitest process so DB-mutating
 *   integration suites safely skip instead of writing test fixtures to production.
 */
const testDbUrl = process.env.TEST_DATABASE_URL?.trim();
const prodDbUrl = process.env.DATABASE_URL?.trim();
const allowProdOverride = process.env.ALLOW_PROD_DB_TESTS === "true";

if (testDbUrl) {
  if (prodDbUrl && testDbUrl === prodDbUrl && !allowProdOverride) {
    throw new Error(
      "TEST_DB_ISOLATION_ERROR: TEST_DATABASE_URL must not equal production DATABASE_URL.",
    );
  }
  process.env.DATABASE_URL = testDbUrl;
} else if (!allowProdOverride) {
  delete process.env.DATABASE_URL;
}
