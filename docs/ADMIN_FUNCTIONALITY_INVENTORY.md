# Royal Pravas — Admin Functionality Inventory (`ADMIN_FUNCTIONALITY_INVENTORY.md`)

## 1. Permissions & Access Rules
- `isMasterAdmin`: Full access to all 9 navigation groups, including `Team & Permissions`, `Settings`, and `Service Diagnostics`.
- `manageLeads`: Access to `Dashboard` (lead metrics & recent leads) and `Enquiries -> Trip & AI Enquiries`.
- `manageBookings`: Access to `Dashboard` (holiday booking metrics & upcoming trips) and `Bookings -> Holiday Bookings`.
- `managePackages`: Access to `Dashboard` (active packages) and `Holiday Packages`.
- `manageLocalTours`: Access to `Dashboard` (local tour metrics/attention), `Enquiries -> Local Tour Enquiries`, `Trip Planning`, `Local Tours`, `Resources`, `Pricing`, and `Bookings -> Local Tour Booking Requests`.

## 2. 9-Group Navigation Structure & Route Mapping

| Group | Item | Route | Permission | Underlying Module |
|---|---|---|---|---|
| 1. Dashboard | Overview | `/admin` | Any admin permission | `DashboardOverview` |
| 2. Enquiries | All Enquiries | `/admin/enquiries` | `manageLeads` or `manageLocalTours` | `UnifiedEnquiryInbox` (`admin.listUnifiedEnquiries`) |
| 2. Enquiries | Trip & AI Enquiries | `/admin/enquiries/leads` | `manageLeads` | `UnifiedEnquiryInbox` (`initialScope="leads"`) |
| 2. Enquiries | Local Tour Enquiries | `/admin/enquiries/local-tours` | `manageLocalTours` | `UnifiedEnquiryInbox` (`initialScope="local_tours"`) |
| 3. Trip Planning | Trip Plans | `/admin/trip-planning` | `manageLocalTours` | `TripPlansListView` (`tripPlan.list`) |
| 3. Trip Planning | Workspace | `/admin/trip-planning/:tripPlanId` | `manageLocalTours` | `TripPlanningWorkspace` (`.rp-admin-workspace-light`) |
| 4. Local Tours | Overview | `/admin/local-tours` | `manageLocalTours` | `LocalToursOverviewLight` (`listDestinationSummaries`) |
| 4. Local Tours | Destinations | `/admin/local-tours/destinations` | `manageLocalTours` | `DestinationList` (`localTour.admin.listDestinationSummaries`) |
| 4. Local Tours | Destination Workspace | `/admin/local-tours/destinations/:destinationIdentifier` | `manageLocalTours` | `DestinationWorkspace`, `DestinationOverview`, `LocalPackageEditorDrawer` |
| 4. Local Tours | Tour Packages | `/admin/local-tours/packages` | `manageLocalTours` | `LocalTourPackagesManager` + Itinerary Builder |
| 4. Local Tours | Itineraries | `/admin/local-tours/itineraries` | `manageLocalTours` | `LocalTourItineraryBuilderLight` |
| 4. Local Tours | Attractions & Planning | `/admin/local-tours/attractions` | `manageLocalTours` | `AttractionsAndPlanningHub` (`AttractionCatalogue`, `AttractionAssignmentManager`, `PlanningRulesEditor`, `TravelTimeManager`, `TestTourPlanner`) |
| 5. Holiday Packages | Holiday Packages | `/admin/holiday-packages` | `managePackages` | `HolidayPackagesManager` + `GuidedPackageEditor` (`package.listAdmin`) |
| 6. Resources | Vehicles | `/admin/resources/vehicles` | `manageLocalTours` | `VehicleFleetManager` + `VehicleEditorDrawer` |
| 6. Resources | Hotels | `/admin/resources/hotels` | `manageLocalTours` | `HotelsCatalogueManager` (`catalogue`) + `HotelEditorDrawer` |
| 6. Resources | Add-ons | `/admin/resources/addons` | `manageLocalTours` | `AddonsManager` |
| 7. Pricing | Vehicle Pricing | `/admin/pricing/vehicles` | `manageLocalTours` | `VehiclePricingManager` (Package Rates, Matrix, Editor, Preview) |
| 7. Pricing | Hotel Rates | `/admin/pricing/hotels` | `manageLocalTours` | `HotelsCatalogueManager` (`assignments`) + `HotelAssignmentDrawer` |
| 7. Pricing | Seasonal Pricing | `/admin/pricing/seasonal` | `manageLocalTours` | `SeasonalPricingManager` + `SeasonalRuleEditorDrawer` |
| 8. Bookings | All Bookings | `/admin/bookings` | `manageBookings` or `manageLocalTours` | `UnifiedBookingsInbox` (`admin.listUnifiedBookings`) + `BookingDetailsDrawer` |
| 8. Bookings | Holiday Bookings | `/admin/bookings/holidays` | `manageBookings` | `UnifiedBookingsInbox` (`initialScope="holiday_bookings"`) |
| 8. Bookings | Local Tour Booking Requests | `/admin/bookings/local-tours` | `manageLocalTours` | `UnifiedBookingsInbox` (`initialScope="local_tour_bookings"`) |
| 9. Administration | Team & Permissions | `/admin/administration/team` | `isMasterAdmin` | `TeamPermissionsManager` (`admin.listSubAdmins` / `addSubAdmin` / `updateSubAdminPermissions` / `removeSubAdmin`) |
| 9. Administration | Settings | `/admin/administration/settings` | `isMasterAdmin` | `AdminSettingsWorkspace` (`admin.getSettingsSummary`) |
| 9. Administration | Service Diagnostics | `/admin/administration/diagnostics` | `isMasterAdmin` | `ServiceDiagnosticsView` + `RoutingDestinationHealthView` |

## 3. Dashboard Metric Definitions (`admin.getDashboardSummary`)
- **New Enquiries:** General `leads` with `status = 'new'` (`manageLeads`) + `local_tour_enquiries` with `status = 'new'` (`manageLocalTours`), returned both combined and broken down by source (never double-counted).
- **Contacted / Quoted Enquiries:** General `leads` with `status in ('contacted', 'quote_sent')` + `local_tour_enquiries` with `status in ('contacted', 'quoted')`.
- **Upcoming Trips (Next 30 Days):** `bookings` with `bookingStatus = 'confirmed'` and linked package `departureDate` in `[today, +30d]` (Asia/Kolkata) (`manageBookings`) + `local_tour_bookings` with `bookingStatus = 'confirmed'` and `travelDate` in `[today, +30d]` (`manageLocalTours`).
- **Confirmed Bookings:** Total confirmed `bookings` (`manageBookings`) + confirmed `local_tour_bookings` (`manageLocalTours`).
- **Financial Summary (Secondary):** Collected general booking payments (`paymentStatus = 'paid'`, `amountPaid` in INR) and confirmed local tour quoted totals (`totalEstimatedPaise` in integer paise) — kept strictly separate, never combining quotations with collected payments.
