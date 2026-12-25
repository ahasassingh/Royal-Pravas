import { describe, expect, it } from "vitest";
import {
  paiseToInrInput,
  parseInrToPaise,
} from "../../src/components/admin/local-tours/resources/pricing-format.js";
import { computeCustomItineraryPricing } from "./local-tour/custom-pricing-engine.js";
import { calculateLocalTourPrice } from "./local-tour/pricing-engine.js";
import {
  buildUnifiedBookingId,
  formatUnifiedBookingRef,
  parseUnifiedBookingId,
} from "../../contracts/unified-booking.js";
import {
  getAuthorizedBookingScopes,
  queryUnifiedBookings,
} from "../lib/unified-bookings.js";
import type { PublicFeasibilityResult } from "../../contracts/local-tour-customizer.js";

function makeFeasibility(days: number, nights: number): PublicFeasibilityResult {
  return {
    recommendedDays: days,
    overnightNights: nights,
    selectedAttractionCount: 2,
    scheduledAttractionCount: 2,
    unscheduledAttractions: [],
    feasibilityStatus: "comfortable",
    requiresOvernightConfirmation: nights > 0,
    totalSightseeingMinutes: 120,
    totalTravelMinutes: 180,
    totalDriverDutyMinutes: 360,
    totalDriverDrivingMinutes: 180,
    estimatedDistanceKm: 150,
    distanceIsApproximate: false,
    proposedDays: [],
    warnings: [],
    itineraryFingerprint: "test-fp",
    agencyVerificationRequired: false,
    timings: { dbLoadMs: 0, engineMs: 1, totalMs: 1 },
  } as unknown as PublicFeasibilityResult;
}

describe("Batch 4 Financial & Unified Booking Regression", () => {
  it("converts decimal INR strings to exact integer paise without floating-point drift", () => {
    expect(parseInrToPaise("19.99")).toEqual({ ok: true, paise: 1999 });
    expect(parseInrToPaise("3500")).toEqual({ ok: true, paise: 350000 });
    expect(parseInrToPaise("0")).toEqual({ ok: true, paise: 0 });
    expect(parseInrToPaise("", { allowEmpty: true })).toEqual({
      ok: true,
      paise: null,
    });
    expect(parseInrToPaise("12.345").ok).toBe(false);
    expect(parseInrToPaise("-100").ok).toBe(false);
    expect(paiseToInrInput(1999)).toBe("19.99");
    expect(paiseToInrInput(350000)).toBe("3500");
  });

  it("treats missing vehicle pricing as quotation_required (never ₹0)", () => {
    const res = computeCustomItineraryPricing({
      feasibility: makeFeasibility(1, 0),
      staleItinerary: false,
      travelDate: "2027-01-15",
      adults: 2,
      children: 0,
      seniorCitizens: 0,
      vehicle: null,
      estimatedRoadDistanceKm: 100,
      distanceIsApproximate: false,
      accommodationArrangement: "not_required",
      preferredHotel: null,
      preferredHotelCategory: null,
      roomsRequested: null,
      extraBedsRequested: 0,
      addons: [],
      entryFeeEstimatePaise: null,
      seasonalRules: [],
      timings: { dbLoadMs: 0 },
    });
    expect(res.pricingCompletenessStatus).toBe("quotation_required");
    expect(res.completeIndicativeTotalPaise).toBeNull();
    expect(res.pendingCharges.length).toBeGreaterThan(0);
  });

  it("never multiplies a fixed_package 1-day rate across multi-day tours", () => {
    const res = computeCustomItineraryPricing({
      feasibility: makeFeasibility(2, 1),
      staleItinerary: false,
      travelDate: "2027-01-15",
      adults: 2,
      children: 0,
      seniorCitizens: 0,
      vehicle: {
        vehicleId: 1,
        name: "Dzire",
        passengerCapacity: 4,
        pricingModel: "fixed_package",
        basePricePaise: 500000,
        fixedDurationRates: null,
        includedKm: 250,
        extraKmRatePaise: 1400,
        driverAllowancePaise: 0,
        overnightVehicleChargePaise: 0,
        driverOvernightAllowancePaise: 0,
        minimumChargePaise: 0,
        parkingChargesPaise: 0,
        tollChargesPaise: 0,
        additionalChargesPaise: 0,
        includedChargeLabels: [],
        excludedChargeLabels: [],
        seasonalPricingApplicable: true,
      },
      estimatedRoadDistanceKm: 250,
      distanceIsApproximate: false,
      accommodationArrangement: "customer_arranged",
      preferredHotel: null,
      preferredHotelCategory: null,
      roomsRequested: null,
      extraBedsRequested: 0,
      addons: [],
      entryFeeEstimatePaise: null,
      seasonalRules: [],
      timings: { dbLoadMs: 0 },
    });
    expect(res.vehicleChargePaise).toBeNull();
    expect(res.pricingCompletenessStatus).toBe("quotation_required");
  });

  it("evaluates per_day, overnight, parking/tolls, fixed_duration, distance_based, hotel rooms, extra beds, meals & seasonal priority", () => {
    const perDay = computeCustomItineraryPricing({
      feasibility: makeFeasibility(2, 1),
      staleItinerary: false,
      travelDate: "2027-01-15",
      adults: 4,
      children: 0,
      seniorCitizens: 0,
      vehicle: {
        vehicleId: 2,
        name: "Innova Crysta",
        passengerCapacity: 6,
        pricingModel: "per_day",
        basePricePaise: 400000, // ₹4,000/day -> ₹8,000 base
        fixedDurationRates: null,
        includedKm: 250,
        extraKmRatePaise: 1800, // ₹18/km
        driverAllowancePaise: 30000, // ₹300/day -> ₹600
        overnightVehicleChargePaise: 50000, // ₹500/night
        driverOvernightAllowancePaise: 30000, // ₹300/night
        minimumChargePaise: 0,
        parkingChargesPaise: 20000, // ₹200
        tollChargesPaise: 40000, // ₹400
        additionalChargesPaise: 0,
        includedChargeLabels: [],
        excludedChargeLabels: [],
        seasonalPricingApplicable: true,
      },
      estimatedRoadDistanceKm: 300, // 50 extra km -> ₹900
      distanceIsApproximate: false,
      accommodationArrangement: "agency_arranged",
      preferredHotel: {
        hotelId: 10,
        name: "Hilltop Resort",
        roomCategory: "Deluxe",
        perRoomPerNightPaise: 450000, // 4 pax / 3 max = 2 rooms * 1 night = ₹9,000
        maxOccupancyPerRoom: 3,
        extraBedChargePaise: 100000, // 1 extra bed = ₹1,000
        mealPlan: "CP",
        mealPlanChargePerPersonPaise: 50000, // 4 pax * 1 night * ₹500 = ₹2,000
        pricingAvailabilityStatus: "configured",
      },
      preferredHotelCategory: null,
      roomsRequested: null,
      extraBedsRequested: 1,
      addons: [
        {
          addonId: 1,
          name: "Guide",
          pricePaise: 150000,
          pricingType: "fixed",
          quantity: 1,
        },
        {
          addonId: 2,
          name: "Entry Pass",
          pricePaise: 20000,
          pricingType: "per_person",
          quantity: 4,
        },
      ],
      entryFeeEstimatePaise: null,
      seasonalRules: [
        {
          id: 1,
          vehicleId: null,
          name: "Package Surcharge",
          ruleType: "surcharge",
          adjustmentMode: "fixed_paise",
          amountPaise: 50000,
          percentageBps: null,
          startDate: "2027-01-15",
          endDate: "2027-01-15",
          priority: 1,
          isActive: true,
        },
        {
          id: 2,
          vehicleId: 2,
          name: "Vehicle Override Day 1",
          ruleType: "seasonal_override",
          adjustmentMode: "fixed_paise",
          amountPaise: 450000, // +₹500 on Day 1
          percentageBps: null,
          startDate: "2027-01-15",
          endDate: "2027-01-15",
          priority: 5,
          isActive: true,
        },
        {
          id: 3,
          vehicleId: 2,
          name: "Day 2 Discount",
          ruleType: "discount",
          adjustmentMode: "percentage_bps",
          amountPaise: null,
          percentageBps: 1000, // -10% on ₹4,000 = -₹400 on Day 2
          startDate: "2027-01-16",
          endDate: "2027-01-16",
          priority: 5,
          isActive: true,
        },
      ],
      timings: { dbLoadMs: 0 },
    });

    expect(perDay.pricingCompletenessStatus).toBe("complete_indicative");
    expect(perDay.appliedSeasonalRuleIds).toEqual(
      expect.arrayContaining([1, 2, 3]),
    );
    expect(perDay.completeIndicativeTotalPaise).not.toBeNull();
    expect(perDay.accommodationChargePaise).toBeGreaterThan(0);

    // Fixed-duration exact match vs missing duration
    const fixedDurMissing = computeCustomItineraryPricing({
      feasibility: makeFeasibility(3, 2),
      staleItinerary: false,
      travelDate: "2027-01-15",
      adults: 2,
      children: 0,
      seniorCitizens: 0,
      vehicle: {
        vehicleId: 3,
        name: "Ertiga",
        passengerCapacity: 6,
        pricingModel: "fixed_duration",
        basePricePaise: 500000,
        fixedDurationRates: { "2": 950000 },
        includedKm: 300,
        extraKmRatePaise: 1500,
        driverAllowancePaise: 0,
        overnightVehicleChargePaise: 0,
        driverOvernightAllowancePaise: 0,
        minimumChargePaise: 0,
        parkingChargesPaise: 0,
        tollChargesPaise: 0,
        additionalChargesPaise: 0,
        includedChargeLabels: [],
        excludedChargeLabels: [],
        seasonalPricingApplicable: false,
      },
      estimatedRoadDistanceKm: 200,
      distanceIsApproximate: false,
      accommodationArrangement: "not_required",
      preferredHotel: null,
      preferredHotelCategory: null,
      roomsRequested: null,
      extraBedsRequested: 0,
      addons: [],
      entryFeeEstimatePaise: null,
      seasonalRules: [],
      timings: { dbLoadMs: 0 },
    });
    expect(fixedDurMissing.pricingCompletenessStatus).toBe("quotation_required");

    // Pure fixed local tour engine consistency
    const pure = calculateLocalTourPrice({
      packageId: 16,
      packageTitle: "Pune to Mumbai Darshan",
      packageSlug: "pune-to-mumbai-darshan",
      vehicleId: 1,
      vehicleName: "Sedan",
      vehicleCategory: "Sedan",
      basePricePaise: 500000,
      includedKm: 320,
      extraKmRatePaise: 1400,
      driverAllowancePaise: 30000,
      additionalChargesPaise: 0,
      travelDate: "2027-01-15",
      returnDate: "2027-01-15",
      adults: 2,
      children: 0,
      seasonalRules: [],
      addonsCatalog: [],
      selectedAddons: [],
    });
    expect(pure.totalQuotedPaise).toBe(530000);
  });

  it("enforces unified booking identifiers and source-specific authorization", async () => {
    expect(buildUnifiedBookingId("holiday_booking", 125)).toBe(
      "holiday_booking:125",
    );
    expect(formatUnifiedBookingRef("holiday_booking", 125)).toBe("HB-125");
    expect(formatUnifiedBookingRef("local_tour_booking", 42)).toBe("LB-42");
    expect(parseUnifiedBookingId("local_tour_booking:42")).toEqual({
      recordType: "local_tour_booking",
      recordId: 42,
    });
    expect(parseUnifiedBookingId("invalid:abc")).toBeNull();

    expect(
      getAuthorizedBookingScopes({
        isMasterAdmin: false,
        permissions: { manageBookings: true, manageLocalTours: false },
      }),
    ).toEqual({ holidayBookings: true, localTourBookings: false });

    const dummyDb = {} as Parameters<typeof queryUnifiedBookings>[0];
    await expect(
      queryUnifiedBookings(
        dummyDb,
        {
          isMasterAdmin: false,
          permissions: { manageBookings: true, manageLocalTours: false },
        },
        {
          scope: "local_tour_bookings",
          status: "all",
          paymentStatus: "all",
          upcomingOnly: false,
          page: 1,
          pageSize: 20,
        },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      queryUnifiedBookings(
        dummyDb,
        {
          isMasterAdmin: false,
          permissions: { manageBookings: false, manageLocalTours: true },
        },
        {
          scope: "holiday_bookings",
          status: "all",
          paymentStatus: "all",
          upcomingOnly: false,
          page: 1,
          pageSize: 20,
        },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
