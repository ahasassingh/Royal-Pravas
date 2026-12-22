# Royal Pravas — Isolated Test Database Setup

Automated database-mutating tests (Vitest integration tests and DB-seeding Playwright specs) **never** run against the production `DATABASE_URL`. There is no override flag; tests fail closed unless `TEST_DATABASE_URL` points to a separate PostgreSQL database instance.

## Option A: Local PostgreSQL (Docker or Native)

```powershell
# Example using Docker
docker run --name royal-pravas-test-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=royal_pravas_test -p 5433:5432 -d postgres:16
```

Set in `.env` (or test shell environment):

```env
TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5433/royal_pravas_test
```

## Option B: Dedicated Staging Supabase Project

1. Create a separate staging project in Supabase (distinct project ref from production).
2. Copy its connection string into `.env`:

```env
TEST_DATABASE_URL=postgresql://postgres.<staging_ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
```

## Initialize & Run All Tests

```powershell
# 1. Verify isolation and apply all migrations (0000..0016) to TEST_DATABASE_URL
npx tsx scripts/init-test-db.ts

# 2. Seed Local Tours & attraction coordinates into TEST_DATABASE_URL
$env:DATABASE_URL = $env:TEST_DATABASE_URL
npm run db:seed:local-tours
npx tsx scripts/import-attraction-coordinates.ts --apply --verify

# 3. Run the complete Vitest suite (all 186+ tests including live DB integration tests)
npx vitest run --no-file-parallelism

# 4. Run Playwright against a server started with DATABASE_URL=$env:TEST_DATABASE_URL
$env:PORT="3105"; $env:NODE_ENV="production"; node dist/boot.js
npx playwright test
```
