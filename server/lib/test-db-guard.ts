import { Pool } from "pg";

export interface DbIdentity {
  databaseName: string;
  databaseOid: string;
  postmasterStartTime: string;
  serverAddr: string | null;
  serverPort: number | null;
}

function normalizeUrlParts(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    const port = u.port || "5432";
    const dbName = u.pathname.replace(/^\//, "");
    return `${host}:${port}/${dbName}`;
  } catch {
    return rawUrl.trim();
  }
}

export async function fetchDatabaseIdentity(
  connectionString: string,
): Promise<DbIdentity> {
  const isLocal =
    connectionString.includes("localhost") ||
    connectionString.includes("127.0.0.1");
  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 8000,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
  try {
    const res = await pool.query<{
      db_name: string;
      db_oid: string;
      start_time: string;
      server_addr: string | null;
      server_port: number | null;
    }>(`
      SELECT
        current_database()::text AS db_name,
        (SELECT oid::text FROM pg_database WHERE datname = current_database()) AS db_oid,
        pg_postmaster_start_time()::text AS start_time,
        inet_server_addr()::text AS server_addr,
        inet_server_port() AS server_port
    `);
    const row = res.rows[0];
    if (!row) {
      throw new Error("Unable to inspect PostgreSQL database identity.");
    }
    return {
      databaseName: row.db_name,
      databaseOid: row.db_oid,
      postmasterStartTime: row.start_time,
      serverAddr: row.server_addr,
      serverPort: row.server_port,
    };
  } finally {
    await pool.end();
  }
}

/**
 * Fails closed if TEST_DATABASE_URL is missing, malformed, or resolves to the
 * same PostgreSQL instance/database identity as production DATABASE_URL
 * (even when using different pooler/direct connection strings).
 */
export async function assertIsolatedTestDatabase(params: {
  testDatabaseUrl: string | undefined;
  productionDatabaseUrl?: string | undefined;
}): Promise<DbIdentity> {
  const testUrl = params.testDatabaseUrl?.trim();
  if (!testUrl) {
    throw new Error(
      "TEST_DB_ISOLATION_ERROR: TEST_DATABASE_URL is required for database-mutating tests.",
    );
  }

  const prodUrl = params.productionDatabaseUrl?.trim();
  if (prodUrl && testUrl === prodUrl) {
    throw new Error(
      "TEST_DB_ISOLATION_ERROR: TEST_DATABASE_URL must not match production DATABASE_URL.",
    );
  }
  if (prodUrl && normalizeUrlParts(testUrl) === normalizeUrlParts(prodUrl)) {
    throw new Error(
      "TEST_DB_ISOLATION_ERROR: TEST_DATABASE_URL targets the same host/database as production DATABASE_URL.",
    );
  }

  const testIdentity = await fetchDatabaseIdentity(testUrl);

  if (prodUrl) {
    const prodIdentity = await fetchDatabaseIdentity(prodUrl);
    const sameDatabaseInstance =
      testIdentity.databaseName === prodIdentity.databaseName &&
      testIdentity.databaseOid === prodIdentity.databaseOid &&
      testIdentity.postmasterStartTime === prodIdentity.postmasterStartTime;

    if (sameDatabaseInstance) {
      throw new Error(
        `TEST_DB_ISOLATION_ERROR: TEST_DATABASE_URL resolves to the same PostgreSQL database instance as production (${prodIdentity.databaseName}, oid=${prodIdentity.databaseOid}).`,
      );
    }
  }

  return testIdentity;
}
