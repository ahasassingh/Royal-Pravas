import { describe, expect, it } from "vitest";
import { assertIsolatedTestDatabase } from "../lib/test-db-guard.js";

describe("Test Database Isolation Guard", () => {
  it("fails closed when TEST_DATABASE_URL is missing", async () => {
    await expect(
      assertIsolatedTestDatabase({
        testDatabaseUrl: undefined,
        productionDatabaseUrl: "postgresql://user:pass@prod.example.com:5432/postgres",
      }),
    ).rejects.toThrow(/TEST_DATABASE_URL is required/i);
  });

  it("rejects identical connection strings", async () => {
    const url = "postgresql://user:pass@prod.example.com:5432/postgres";
    await expect(
      assertIsolatedTestDatabase({
        testDatabaseUrl: url,
        productionDatabaseUrl: url,
      }),
    ).rejects.toThrow(/must not match production/i);
  });

  it("rejects different credentials or query params pointing to the same host/database", async () => {
    await expect(
      assertIsolatedTestDatabase({
        testDatabaseUrl:
          "postgresql://readonly:otherpass@prod.example.com:5432/postgres?sslmode=require",
        productionDatabaseUrl:
          "postgresql://postgres:secret@prod.example.com:5432/postgres",
      }),
    ).rejects.toThrow(/same host\/database/i);
  });
});
