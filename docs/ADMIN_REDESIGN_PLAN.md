# Royal Pravas — Admin Panel UI/UX Redesign Plan (`ADMIN_REDESIGN_PLAN.md`)

**Date:** 2026-12-25  
**Scope:** Complete redesign of the Royal Pravas administrative workspace across AD-0 through AD-10.

## 1. Existing Architecture Findings
- `src/pages/AdminDashboard.tsx` (1,761 lines) previously combined authentication guards, sidebar navigation, overview metrics, leads, bookings, holiday packages, settings, sub-admin management, and `LocalToursAdminSection` in a single file using local `selectedTab` state.
- `md` breakpoint sidebar (`256px`) compressed content severely on `803×1021` tablets, and mobile rendered a horizontal scroll row of 16 tab buttons instead of an accessible drawer.
- `AdminDashboard.tsx` eagerly fired `admin.getMetrics`, `lead.list`, `booking.list`, `package.list`, `admin.listSubAdmins`, and `tripPlan.list({ page: 1, pageSize: 100 })` on initial mount regardless of active tab.
- **AD-0 Issues Confirmed:**
  1. `lead.enquirySource === 'trip_planner' ? 'Trip Form' : 'AI Lead'` misclassified `quick_enquiry` leads as `AI Lead` and lacked a `Quick Enquiry` filter.
  2. Settings tab displayed hardcoded fake inputs (`admin@royaltours.com`, `+91 98765 43210`) with no save handler, plus hardcoded `Mock Razorpay Sandbox` and `Gemini 2.5 Flash` labels.
  3. `tripPlan.list({ pageSize: 100 })` could miss trip plans for leads beyond the first 100 trip plans.
  4. Development terminology (`Phase LT-C2`, `Phase 5`, etc.) appeared in operational UI descriptions.

## 2. Planned Phases (AD-0 through AD-10)
- **Batch 1 (Current):**
  - **AD-0:** Architecture audit & existing corrections (enquiry source mapping, read-only env-backed settings summary, bounded `tripPlan.listByLeadIds`, metric definitions, dev terminology cleanup).
  - **AD-1:** `.rp-admin` light-first design system, 9-group responsive sidebar, mobile drawer, white topbar, `Ctrl/Cmd+K` command palette, React Router `/admin/*` deep-link routes, transitional compatibility wrappers.
  - **AD-2:** Operational command centre (`admin.getDashboardSummary`, `Asia/Kolkata` greeting, 4 permission-scoped metric cards, Needs Your Attention queue, Recent Enquiries, Upcoming Trips, Quick Actions).
  - **Batch 1 & 1.1 (Completed):** AD-0, AD-1, AD-2, and Batch 1.1 PostgreSQL Enum & Dashboard Hotfix.
  - **Batch 2 (Completed):**
    - **AD-3:** Unified Enquiry Inbox (`/admin/enquiries`, `/admin/enquiries/leads`, `/admin/enquiries/local-tours`) with `UNION ALL` global pagination, permission-scoped detail drawer, AI itinerary preview, and preserved local tour quotation/revision workflows.
    - **AD-4:** Trip Planning Workspace 6-tab light redesign (`/admin/trip-planning/:tripPlanId`) inside `AdminLayout` with mobile section selector, unsaved-change guard, AI draft review, and exact BigInt decimal cost breakdown.
  - **Batch 3 (Completed):**
    - **AD-5:** Destination-Centric Local Tours Management (`/admin/local-tours/destinations`, `/admin/local-tours/destinations/:destinationIdentifier`) grouping fixed + customizable variants by `departureCity::destinationKey` via `contracts/admin-destinations.ts` and `localTour.admin.listDestinationSummaries`, with `DestinationList`, `DestinationWorkspace`, `DestinationOverview`, and `LocalPackageEditorDrawer`.
    - **AD-6:** Attractions, Location Management, Routing, Planning Policies & Test Tour Planner (`/admin/local-tours/attractions` hub and Workspace sub-tabs) featuring `AttractionCatalogue`, `CoordinateEditorDrawer` (road-access coordinates, `sameStopGroupKey`, candidate search & map pin), `AttractionAssignmentManager`, `PlanningRulesEditor` (hours/minutes inputs, driver safety, effective routing diagnostics), `TravelTimeManager` (table, directional matrix, intercity), and `TestTourPlanner` (sharing `resolveDynamicRoutingForEvaluation`).
  - **Batch 4 (Completed):**
    - **AD-7:** Resources & Pricing Management (`/admin/resources/vehicles`, `/admin/pricing/vehicles`, `/admin/resources/hotels`, `/admin/pricing/hotels`, `/admin/resources/addons`, `/admin/pricing/seasonal`) and Destination Workspace (`vehicles`, `accommodation`, `addons` sections) using integer paise inputs, Pricing Matrix, non-persisting server `previewVehiclePricing`, hotel assignments (`configured` vs `pending_quotation`), add-ons, and seasonal rule precedence.
    - **AD-8:** Holiday Packages (`/admin/holiday-packages` + 7-step `GuidedPackageEditor` preserving expired departure rules and enquiry-only mode) and Unified Booking Management (`/admin/bookings`, `/admin/bookings/holidays`, `/admin/bookings/local-tours`) via `admin.listUnifiedBookings` / `admin.getUnifiedBookingDetail` with source-specific authorization and immutable snapshots.
- **Batch 5 (Future Phases — Not Implemented Here):**
  - **AD-9:** Settings, permissions & service diagnostics.
  - **AD-10:** Final accessibility, performance, responsive & functional regression audit.

## 3. Rollback Strategy
- All AD-0..AD-2 changes are additive and backward-compatible. `/admin` and `/admin/trip-planning/:tripPlanId` remain intact, no database migrations are altered, and existing managers remain functional inside scoped transitional compatibility containers. Rollback is a single `git revert` or Vercel Instant Rollback.
