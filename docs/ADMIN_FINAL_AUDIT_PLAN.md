# Royal Pravas — Admin Final Audit Plan (`ADMIN_FINAL_AUDIT_PLAN.md`)

**Date:** 2026-12-25  
**Scope:** Pre-implementation audit for Final Batch 5 (`AD-9` & `AD-10`).

---

## 1. Registered Admin Routes & Navigation Mapping

| Route | Nav Group / Item | Permission | Current Implementation |
|---|---|---|---|
| `/admin` | Dashboard -> Overview | `any_admin` | `DashboardOverview` (Light) |
| `/admin/enquiries` | Enquiries -> All Enquiries | `any_enquiry` | `UnifiedEnquiryInbox` (Light) |
| `/admin/enquiries/leads` | Enquiries -> Trip & AI Enquiries | `manageLeads` | `UnifiedEnquiryInbox` (Light) |
| `/admin/enquiries/local-tours` | Enquiries -> Local Tour Enquiries | `manageLocalTours` | `UnifiedEnquiryInbox` (Light) |
| `/admin/trip-planning` | Trip Planning -> Trip Plans | `manageLocalTours` | `TripPlansListView` (Light) |
| `/admin/trip-planning/:tripPlanId` | Trip Planning Workspace | `manageLocalTours` | `TripPlanningWorkspace` (Light 6-tab) |
| `/admin/local-tours` | Local Tours -> Overview | `manageLocalTours` | **Legacy dark** `LocalToursOverview` -> migrate to `LocalToursOverviewLight` |
| `/admin/local-tours/destinations` | Local Tours -> Destinations | `manageLocalTours` | `DestinationList` (Light) |
| `/admin/local-tours/destinations/:destinationIdentifier` | Local Tours -> Destination Workspace | `manageLocalTours` | `DestinationWorkspace` (Light; `itinerary` tab still **legacy dark** `LocalTourItineraryBuilder`) |
| `/admin/local-tours/packages` | Local Tours -> Tour Packages | `manageLocalTours` | `DestinationList` (Light) |
| `/admin/local-tours/itineraries` | Local Tours -> Itineraries | `manageLocalTours` | **Legacy dark** `LocalTourItineraryBuilder` -> migrate to `LocalTourItineraryBuilderLight` |
| `/admin/local-tours/attractions` | Local Tours -> Attractions & Planning | `manageLocalTours` | `AttractionsAndPlanningHub` (Light) |
| `/admin/holiday-packages` | Holiday Packages | `managePackages` | `HolidayPackagesManager` + `GuidedPackageEditor` (Light) |
| `/admin/resources/vehicles` | Resources -> Vehicles | `manageLocalTours` | `VehicleFleetManager` (Light) |
| `/admin/resources/hotels` | Resources -> Hotels | `manageLocalTours` | `HotelsCatalogueManager` (Light) |
| `/admin/resources/addons` | Resources -> Add-ons | `manageLocalTours` | `AddonsManager` (Light) |
| `/admin/pricing/vehicles` | Pricing -> Vehicle Pricing | `manageLocalTours` | `VehiclePricingManager` (Light) |
| `/admin/pricing/hotels` | Pricing -> Hotel Rates | `manageLocalTours` | `HotelsCatalogueManager` (`assignments`, Light) |
| `/admin/pricing/seasonal` | Pricing -> Seasonal Pricing | `manageLocalTours` | `SeasonalPricingManager` (Light) |
| `/admin/bookings` | Bookings -> All Bookings | `any_booking` | `UnifiedBookingsInbox` (Light) |
| `/admin/bookings/holidays` | Bookings -> Holiday Bookings | `manageBookings` | `UnifiedBookingsInbox` (Light) |
| `/admin/bookings/local-tours` | Bookings -> Local Tour Requests | `manageLocalTours` | `UnifiedBookingsInbox` (Light) |
| `/admin/administration/team` | Administration -> Team & Permissions | `isMasterAdmin` | **Legacy dark** Sub-Admins block in `AdminDashboard.tsx` -> migrate to `TeamPermissionsManager` |
| `/admin/administration/settings` | Administration -> Settings | `isMasterAdmin` | `AdminSettingsSummaryView` -> upgrade to 6-section `AdminSettingsWorkspace` |
| `/admin/administration/diagnostics` | Administration -> Service Diagnostics | `isMasterAdmin` | **New in AD-9C/D**: `ServiceDiagnosticsView` + `RoutingDestinationHealthView` |

---

## 2. Remaining Legacy & Incomplete Areas Identified

1. **Legacy Dark Interfaces (`.rp-admin-legacy-surface`):**
   - `lt_overview` (`LocalToursOverview.tsx`): dark theme + N+1 `pricingRuleQueries` per package.
   - `lt_itineraries` (`LocalTourItineraryBuilder.tsx` & `DestinationWorkspace.tsx` `itinerary` tab): dark modals/cards; lacks unsaved-change protection & clear fixed-vs-customizable distinction.
   - `sub_admins` inline block in `AdminDashboard.tsx`: dark inline form + card list.
   - `LocalToursAdminSection.tsx` & older `LocalTour*Manager.tsx` files: superseded by Batch 3/4/5 light modules.
2. **Pre-existing `AdminDashboard.tsx` Lint Errors:**
   - 8 ESLint errors (`@typescript-eslint/no-explicit-any` and `no-constant-binary-expression` inside dead `false &&` legacy fallback blocks).
3. **Missing AD-9 Capabilities:**
   - `admin.getServiceDiagnosticsSnapshot`, `admin.testServiceDiagnostic` (rate-limited, explicit-trigger only, Master Admin-only, quota-backed ORS checks using public landmark coordinates), and `admin.getLocalTourHealthSummary` (real DB counts for 104 attractions, road-access reviews, dynamic routing flags, missing rates, missing hotel assignments).
4. **Missing AD-10 Verification Coverage:**
   - Populated unified bookings test (identical numeric IDs `HB-125` vs `LB-125`, identical timestamps, mixed-source pagination, source-specific permissions).
   - Full 8-way permission matrix tests & Playwright verification of permission-restricted views.
