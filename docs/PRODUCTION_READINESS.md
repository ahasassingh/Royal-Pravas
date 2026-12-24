# Royal Pravas — Production Readiness & Deployment Checklist (`PRODUCTION_READINESS.md`)

**Date:** 2026-12-25  
**Readiness Verdict:** **CONDITIONALLY READY — MANUAL ACTION REQUIRED**

## 1. Why Conditionally Ready

All customer-facing UI/UX batches (`UI-0` through `UI-9`), TypeScript checks, ESLint, Vite/Node builds, route-level code splitting, live OpenRouteService routing checks, and Playwright browser tests pass. However, **24 database-mutating Vitest integration tests remain skipped** because `TEST_DATABASE_URL` is not configured in this environment.

## 2. Required Environment Variables (Names Only)

- `DATABASE_URL` — Live Supabase PostgreSQL connection string
- `TEST_DATABASE_URL` — Isolated staging/local PostgreSQL connection string (required to run DB-mutating integration tests; never point to production)
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- `RATE_LIMIT_HMAC_SECRET` — Required in production for atomic PostgreSQL public rate limiting (`checkPublicRateLimit` fails closed if missing)
- `LOCAL_TOUR_DYNAMIC_ROUTING_ENABLED` (`"true"`) & `LOCAL_TOUR_ROUTING_PROVIDER` (`"ors"`)
- `ORS_API_KEY` — OpenRouteService API key
- `GEMINI_API_KEY` & `GEMINI_MODEL` (defaults to `gemini-3.8-flash`)
- `ENQUIRY_ONLY_MODE` (`"true"` to keep bookings/payments enquiry-only)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `ADMIN_NOTIFICATION_EMAIL`

## 3. Performance & Bundle Summary (Measured `npm run build:node`)

- `dist/public/assets/index-*.js`: **745.79 kB** (`208.84 kB` gzip) — reduced from `1,769.83 kB` via route-level `React.lazy` code splitting
- `dist/public/assets/AdminDashboard-*.js`: **429.28 kB** (`64.24 kB` gzip) — isolated to `/admin`
- `dist/public/assets/TripPlanningWorkspace-*.js`: **150.20 kB** (`23.08 kB` gzip) — isolated to `/admin/trip-planning/:tripPlanId`
- `dist/public/assets/index-*.css`: **126.27 kB** (`21.18 kB` gzip)

## 4. Known Limitations & Remaining Admin Actions

1. **Isolated Test Database:** Configure `TEST_DATABASE_URL` (see `TEST_DATABASE_SETUP.md`) and run `npx vitest run --no-file-parallelism` to execute the 24 skipped DB-mutating integration tests before final sign-off.
2. **Client-Side Rendering (CSR):** Per-route `<title>` and `<meta name="description">` are updated dynamically via `usePageMeta`, and `public/robots.txt` + `public/sitemap.xml` are included; crawlers that do not execute JS will see the base `index.html` metadata.
3. **Optional Image Optimization:** Local tour hero images in `public/images/local-tours/*.jpg` (`~800 KB–1.0 MB`) and missing attraction thumbnails can be compressed/uploaded in Admin Attractions without code changes.

## 5. Deployment & Safe Rollback Checklist

1. Verify all environment variables above in Vercel Production settings (especially `RATE_LIMIT_HMAC_SECRET`, `ENQUIRY_ONLY_MODE=true`, `LOCAL_TOUR_DYNAMIC_ROUTING_ENABLED=true`, `ORS_API_KEY`, `GEMINI_API_KEY`).
2. Push to GitHub / deploy via Vercel after user approval.
3. Smoke-test `/`, `/local-tours`, `/local-tours/pune-darshan-custom/configure`, `/packages`, `/ai-planner`, and `/contact` on the deployed URL.
4. **Rollback:** Use Vercel Instant Rollback to the previous production deployment, or revert the UI redesign commit (`git revert <commit-sha>`) without touching database migrations (no schema migrations were altered in UI-0..UI-9).
