# Royal Pravas — Admin Local Tour Architecture (`ADMIN_LOCAL_TOUR_ARCHITECTURE.md`)

**Date:** 2026-12-25  
**Scope:** Pre-implementation audit for Admin Panel Redesign Batch 3 (AD-5 Destination-Centric Local Tour Management & AD-6 Attractions, Coordinates, Planning Policies, Travel Times, and Test Tour Planner).

---

## 1. Available Package Types
- Stored in `local_tour_packages`:
  - **Fixed Local Tours (`isCustomizable = false`):** Predefined day-wise itinerary (`local_tour_itinerary_days`, `local_tour_itinerary_items`), fixed vehicle pricing (`local_tour_vehicle_pricing`), optional hotel assignments (`local_tour_package_hotels`), and add-ons (`local_tour_addons`).
  - **Customizable Local Tours (`isCustomizable = true`):** Destination-scoped attraction selection (`local_tour_package_attractions`), planning policy (`planningPolicy` JSONB + `maxDurationDays` + `oneDaySupported`), dynamic road routing (`dynamicRoutingEnabled`), and multi-day conversion.

## 2. Destination Identity
- Canonical destination identity is `destinationKey` (normalized via `normalizeDestinationKey(destination)` in `contracts/local-tour-customizer.ts`).
- `local_tour_packages.destinationKey` and `local_tour_attractions.destinationKey` are synchronized server-side on create/update; cross-destination mappings are rejected transactionally.

## 3. Departure City Relationships
- Each `local_tour_packages` row has `departureCity` (e.g., `Pune`).
- Administrative destination grouping uses **`normalized(departureCity) :: destinationKey`** so different departure cities for the same destination remain distinct workspaces, while multiple fixed/customizable variants sharing the same `(departureCity, destinationKey)` are managed together inside one Destination Workspace.
- Intercity travel estimates (`local_tour_intercity_travel_times`) are keyed by `(originCityKey, destinationKey, destinationEntryZoneKey)`.

## 4. Package and Attraction Relationships
- Many-to-many via `local_tour_package_attractions` with unique `(packageId, attractionId)` constraint.
- Cross-destination assignment is blocked in `assignAttractionToPackage` and protected against destination mutation in `updatePackage` / `updateAttraction`.

## 5. Reusable Destination-Level Attraction Records
- `local_tour_attractions` stores shared destination-level sightseeing records: `name`, `destination`, `destinationKey`, `zone`, `zoneKey`, `latitude`, `longitude`, `coordinateSource`, `coordinateVerificationStatus`, `roadAccessible`, `roadAccessLabel`, `roadAccessLatitude`, `roadAccessLongitude`, `sameStopGroupKey`, `transportMode`, `estimatedVisitMinutes`, `openingHoursMode`, `openingTime`, `closingTime`, `weeklyClosureDays`, `recommendedVisitTime`, `walkingIntensity`, `indicativeEntryFeePaise`, `images`, `isActive`.
- Editing a shared attraction affects all packages mapped to it; removing an assignment deletes only the `local_tour_package_attractions` row.

## 6. Package-Specific Attraction Mappings
- `local_tour_package_attractions` stores: `displayOrder`, `isDefaultSelected`, `isMandatory`, `visitDurationOverrideMinutes`, and `notes`.
- Public configurator (`LocalTourConfigure.tsx`) starts with zero optional attractions selected regardless of legacy `isDefaultSelected` metadata.

## 7. Existing Planning Policy Contracts
- `LocalTourPlanningPolicy` in `contracts/local-tour-customizer.ts` (`mergeWithDefaultPlanningPolicy`):
  - General: `dynamicRoutingEnabled`, `defaultTravelPace`, `oneDaySupported`, `maxDurationDays`.
  - Customer comfort: `comfortableDailyDurationMinutes`, `hardDailyDurationLimitMinutes`, `lunchBreakMinutes`, `comfortBreakMinutes`, `trafficBufferPercent`, `childSeniorBufferMinutes`.
  - Driver safety: `driverMaxDutyMinutes`, `driverMaxDrivingMinutes`, `continuousDrivingLimitMinutes`, `requiredRestBreakMinutes`, `minOvernightRestMinutes`.
  - Advanced: `recommendedAttractionsPerDay`, `maxAttractionsPerDay`, `allowOvernightConversion`, etc.
- Stored in `local_tour_packages.planningPolicy` (JSONB) with `maxDurationDays` kept synchronized.

## 8. Existing Routing Settings
- Global dynamic routing & ORS provider status via `server/lib/env.ts` (`isLocalTourDynamicRoutingEnabled()`, `getLocalTourRoutingProvider()`, `isRoutingProviderConfigured()`), PostgreSQL route cache (`local_tour_attraction_route_cache`), quota/circuit-breaker protection, and `getLocationDiagnostics` / `runLocationDiagnostics` in `admin-attractions.ts`.

## 9. Existing Simulator Implementation
- `localTour.admin.simulateFeasibility` (`admin-attractions.ts`) previously passed `attractionTravelTimes: []` and omitted `resolveDynamicRoutingForEvaluation`, `roadAccessLatitude`/`Longitude`, `sameStopGroupKey`, `tourMode`, and pickup/drop coordinates.
- Batch 3 unifies `simulateFeasibility` with `public.evaluateCustomItinerary` by sharing `resolveDynamicRoutingForEvaluation` and passing complete road-access/coordinate/tourMode inputs while never creating customer enquiries or bookings.

## 10. Existing Coordinate Verification Workflow
- `searchAttractionCoordinateCandidates`, `updateAttractionCoordinates` (invalidating `local_tour_attraction_route_cache`), `clearAttractionCoordinates`, and `getCoordinateCoverageReport`.
- Verified agency coordinates (`agency_verified`) are never auto-overwritten or bulk-reset.

## 11. Existing Publication Workflow
- `createPackage`, `updatePackage`, `setPackageActive`, `duplicatePackage` in `admin-packages.ts`.
- Admin views include draft (`isActive = false`) and active (`isActive = true`) packages; public website shows only active packages.

## 12. Existing Pricing and Hotel Manager Dependencies
- `LocalTourVehiclesManager`, `LocalTourHotelsManager`, `LocalTourAddonsManager`, and `LocalTourSeasonalPricingManager` all accept `selectedPackageId` + `onSelectPackageId` (preserved for AD-7).
- Destination Workspace passes the locked `selectedPackageId` into these managers when opened under `Resources` tabs.

## 13. Existing Permissions
- All local tour admin procedures use `localToursAdminQuery` (`isMasterAdmin || permissions.manageLocalTours`).

## 14. Proposed UI Component Boundaries (AD-5 & AD-6)
- `contracts/admin-destinations.ts`: Admin-inclusive destination grouping (`groupAdminLocalToursByDestination`) & URL identifier encode/decode.
- `src/components/admin/local-tours/destinations/`:
  - `DestinationList.tsx` (`/admin/local-tours/destinations` & `/admin/local-tours/packages`)
  - `DestinationWorkspace.tsx` (`/admin/local-tours/destinations/:destinationIdentifier`)
  - `DestinationOverview.tsx`
  - `LocalPackageEditorDrawer.tsx`
- `src/components/admin/local-tours/attractions/`:
  - `AttractionCatalogue.tsx` (shared global + destination-scoped catalogue)
  - `AttractionEditorDrawer.tsx`
  - `AttractionAssignmentManager.tsx`
  - `CoordinateEditorDrawer.tsx`
- `src/components/admin/local-tours/planning/`:
  - `PlanningRulesEditor.tsx`
  - `TravelTimeManager.tsx` (Local Table + Directional Matrix + Intercity Table + Drawer)
  - `TestTourPlanner.tsx` (replacing `LocalTourFeasibilitySimulator` label with shared routing diagnostics)
