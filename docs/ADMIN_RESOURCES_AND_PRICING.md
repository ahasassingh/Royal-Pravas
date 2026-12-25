# Royal Pravas — Admin Resources, Pricing & Booking Architecture (`ADMIN_RESOURCES_AND_PRICING.md`)

**Date:** 2026-12-25  
**Scope:** Pre-implementation audit for Admin Panel Redesign Batch 4 (AD-7 & AD-8).

---

## 1. Local Tours Resources & Pricing Schema

1. **Vehicles (`local_tour_vehicles`)**
   - Reusable fleet records: `id`, `name`, `category`, `description`, `image`, `passengerCapacity`, `luggageCapacity`, `vehicleFeatures` (`{ ac: boolean, features: string[] }`), `isActive`.
   - Protected by `localToursAdminQuery` (`isMasterAdmin || permissions.manageLocalTours`).
   - Deleting or deactivating a vehicle never mutates historical `local_tour_enquiries` / `local_tour_bookings` snapshots (`pricingSnapshot`, `itinerarySnapshot`).

2. **Package-Specific Vehicle Pricing (`local_tour_vehicle_pricing`)**
   - Unique `(packageId, vehicleId)` composite key (`fk_local_tour_bookings_package_vehicle` references this pair).
   - Integer paise storage (`1 INR = 100 paise`) for all monetary columns:
     - `basePricePaise`, `extraKmRatePaise`, `driverAllowancePaise`, `additionalChargesPaise`, `overnightVehicleChargePaise`, `driverOvernightAllowancePaise`, `minimumChargePaise`, `parkingChargesPaise`, `tollChargesPaise`.
   - Supported pricing models (`pricingModel`): `fixed_package`, `per_day`, `fixed_duration`, `distance_based` (plus `fixedDurationRates` JSONB `{ nights, pricePaise, label }[]`).
   - `includedKm`, `includedChargeLabels`, `excludedChargeLabels`, `seasonalPricingApplicable`, `pricingNotes`, `isActive`.

3. **Seasonal Pricing Rules (`local_tour_seasonal_pricing`)**
   - `ruleType`: `seasonal_override` | `surcharge` | `discount`.
   - `adjustmentMode`: `fixed_paise` | `percentage_bps` (`10000 bps = 100%`).
   - `vehicleId` nullable (null = package-wide; non-null = vehicle-specific, requires existing `(packageId, vehicleId)` rate).
   - `startDate`, `endDate` (`YYYY-MM-DD`), `priority` (integer, higher wins), `isActive`, `notes`.
   - **Precedence (`evaluateSingleDateSeasonalAdjustment` & `pricing-engine.ts`):**
     1. Vehicle-specific rules precede package-wide rules (`priority DESC`, `id DESC`).
     2. Highest-priority matching `seasonal_override` replaces the base rate for that date.
     3. Matching `surcharge` rules apply sequentially (fixed paise or percentage bps using half-up integer rounding).
     4. Matching `discount` rules apply sequentially (clamped at `>= 0`).
     5. Multi-day fixed tours use `pro_rata_trip_days_half_up` (`roundHalfUpDiv` with BigInt) across overlapping dates; per-day customizable tours evaluate each service date independently.

4. **Hotels & Package Hotel Assignments (`local_tour_hotels`, `local_tour_package_hotels`)**
   - `local_tour_hotels`: global catalogue (`name`, `location`, `address`, `description`, `image`, `hotelCategory`, `contactInformation`, `amenities`, `latitude`, `longitude`, `coordinateVerificationStatus`, `coordinateSource`, `roadAccessLatitude`, `roadAccessLongitude`, `roadAccessLabel`, `isActive`).
   - Supplier `contactInformation` (`phone`, `email`, `website`, `contactPerson`) is strictly admin-only and never exposed on public endpoints.
   - `local_tour_package_hotels`: package-specific assignment (`packageId`, `hotelId`, `itineraryDayId` optional with composite FK `(packageId, itineraryDayId)` to `local_tour_itinerary_days`, `roomCategory`, `perRoomPerNightPaise`, `maxOccupancyPerRoom`, `extraBedChargePaise`, `mealPlan`, `mealPlanChargePerPersonPaise`, `pricingAvailabilityStatus` in `['configured', 'pending_quotation']`, `checkInTime`, `checkOutTime`, `roomInformation`, `notes`, `displayOrder`).
   - **Important distinction:** A `configured` hotel rate is an indicative price only — it never implies live room inventory or automatic confirmation.

5. **Add-ons (`local_tour_addons`)**
   - Package-scoped optional/mandatory extras (`name`, `description`, `pricePaise`, `pricingType` in `['fixed', 'per_person']`, `isOptional`, `isActive`).

---

## 2. Authoritative Pricing Engines

- **Fixed Local Tours (`server/routers/local-tour/pricing-engine.ts`):**
  - `calculatePureLocalTourPrice`: integer paise + BigInt `roundHalfUpDiv`; computes base/override, seasonal pro-rata adjustments, surcharges, discounts, driver allowance, additional charges, and fixed/per-person add-ons.
  - Never multiplies a single-day `fixed_package` rate to invent multi-day totals.
- **Customizable Multi-Day Local Tours (`server/routers/local-tour/custom-pricing-engine.ts`):**
  - Evaluates `fixed_package`, `per_day`, `fixed_duration` (exact nights match required), and `distance_based` (missing distance triggers `quotation_required` / `partial`).
  - Handles `active_fleet_fallback` when a vehicle is active in the fleet without a configured package rate (returns `quotation_required` rather than treating missing price as `₹0`).
  - Computes room allocation (`ceil(pax / maxOccupancyPerRoom)`), extra beds, meal plans, and `customer_arranged` vs `pending_quotation` hotel states.
  - Returns `PricingCompletenessStatus`: `complete_indicative` | `partial` | `quotation_required`.
- **Enquiry-Only Mode:** `isEnquiryOnlyModeEnabled()` keeps customer-facing flows strictly enquiry/quotation-based; online payments remain disabled.

---

## 3. Holiday Packages & Booking Lifecycle

1. **Holiday Packages (`packages` table & `server/routers/package.ts`)**
   - Separate from `local_tour_packages`. Fields: `title`, `destination`, `duration`, `departureDate`, `returnDate`, `price` (decimal string), `confirmationFee` (decimal string), `availableSeats`, `totalSeats`, `heroImage`, `itinerary` (JSONB), `hotelDetails` (JSONB), `inclusions` (text[]), `exclusions` (text[]), `description`, `isActive`.
   - `package.list` returns `isActive: true` only; admin listing (`package.listAdmin` to be added) returns both active/published and inactive/draft records without leaking drafts publicly.
   - `isDepartureExpiredIndia(departureDate)` enforces UI-0 expired departure protections.
   - Guarded by `managePackages || isMasterAdmin`.

2. **Bookings (`bookings` vs `local_tour_bookings`)**
   - **Holiday Bookings (`bookings`):** `id`, `packageId`, `name`, `phone`, `email`, `travelers`, `paymentStatus` (`varchar`), `razorpayOrderId`, `razorpayPaymentId`, `amountPaid` (`decimal`), `bookingStatus` (`pending`, `confirmed`, `cancelled`), `createdAt`. Guarded by `manageBookings || isMasterAdmin`.
   - **Local Tour Booking Requests (`local_tour_bookings`):** `id`, `enquiryId`, `packageId`, `selectedVehicleId`, `customerName`, `phone`, `email`, `travelDate`, `returnDate`, `adults`, `children`, `passengerCount`, `pickupLocation`, `totalDistanceKm`, `quotedPricePaise`, `finalPricePaise`, `bookingStatus` (`local_tour_booking_status`: `pending`, `confirmed`, `cancelled`, `completed`), `paymentStatus` (`local_tour_payment_status`: `unpaid`, `pending`, `authorized`, `paid`, `failed`, `refunded`), `itinerarySnapshot`, `pricingSnapshot`, `customerNotes`, `adminNotes`, `createdAt`, `updatedAt`. Guarded by `manageLocalTours || isMasterAdmin`.
   - **Booking Conversion Protections (`createBookingFromEnquiry`):**
     - Requires `vehicleAvailabilityConfirmed = true` & `hotelAvailabilityConfirmed = true` (when applicable).
     - Requires existing `quotedTotalPaise` and `quoteAcceptanceStatus = 'accepted'`.
     - Prevents duplicate conversion (`uq_local_tour_bookings_enquiry_id`).
     - Customized local tour enquiries remain blocked from automatic booking conversion.
     - Historical `itinerarySnapshot` and `pricingSnapshot` are frozen (`freezeSnapshot`) and never recomputed when resources/rates change.
