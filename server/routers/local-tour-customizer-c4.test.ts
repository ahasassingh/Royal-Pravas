import "dotenv/config";
import { afterAll, describe, expect, it, vi } from "vitest";
import { eq, inArray, like } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { getDb } from "../queries/connection.js";
import type { TrpcContext } from "../context.js";
import { localTourRouter } from "./local-tour.js";
import { computeCustomItineraryPricing } from "./local-tour/custom-pricing-engine.js";
import { checkPublicRateLimit } from "../lib/public-rate-limit.js";
import { notifier } from "../lib/notifier.js";
import type { PublicFeasibilityResult } from "../../contracts/local-tour-customizer.js";

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

function makeMockFeasibility(
  days: number,
  overrides?: Partial<PublicFeasibilityResult>,
): PublicFeasibilityResult {
  return {
    engineVersion: "lt-c7-v1",
    packageId: 1,
    maxDurationDays: 5,
    feasibilityStatus: days > 1 ? "overloaded_requires_extension" : "comfortable",
    recommendedDays: days,
    overnightNights: Math.max(0, days - 1),
    selectedAttractionCount: days * 2,
    scheduledAttractionCount: days * 2,
    unscheduledAttractions: [],
    totalVisitMinutes: days * 180,
    totalTravelMinutes: days * 60,
    totalBreakMinutes: days * 60,
    totalCustomerDurationMinutes: days * 300,
    estimationConfidence: "high",
    agencyVerificationRequired: false,
    reasonsForAdditionalDays: [],
    warnings: [],
    travelPace: "balanced",
    proposedDays: [],
    itineraryFingerprint: `ltc2_fp_${days}d`,
    accommodationPreview:
      days > 1
        ? {
            requiredNights: days - 1,
            hotelZoneAssumption: "Central",
            isProvisionalHotelZone: false,
            availabilityMessage: "Pending confirmation",
          }
        : null,
    removalSuggestions: [],
    canRetainOneDayByRemovingOptional: false,
    oneDayRetainExplanation: null,
    timings: { dbLoadMs: 5, engineMs: 3, totalMs: 8 },
    ...overrides,
  };
}

describe("Phase LT-C4 Multi-Day Pricing Engine (Pure Calculations)", () => {
  it("never multiplies fixed_package 1-day price for multi-day tours", () => {
    const res1d = computeCustomItineraryPricing({
      feasibility: makeMockFeasibility(1),
      staleItinerary: false,
      travelDate: "2027-04-01",
      adults: 2,
      children: 0,
      seniorCitizens: 0,
      vehicle: {
        vehicleId: 1,
        name: "Innova",
        passengerCapacity: 6,
        pricingModel: "fixed_package",
        basePricePaise: 500000,
        fixedDurationRates: null,
        includedKm: 250,
        extraKmRatePaise: 1800,
        driverAllowancePaise: 50000,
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
      timings: { dbLoadMs: 5 },
    });
    expect(res1d.pricingCompletenessStatus).toBe("complete_indicative");
    expect(res1d.completeIndicativeTotalPaise).toBe(550000);

    const res2d = computeCustomItineraryPricing({
      feasibility: makeMockFeasibility(2),
      staleItinerary: false,
      travelDate: "2027-04-01",
      adults: 2,
      children: 0,
      seniorCitizens: 0,
      vehicle: {
        vehicleId: 1,
        name: "Innova",
        passengerCapacity: 6,
        pricingModel: "fixed_package",
        basePricePaise: 500000,
        fixedDurationRates: null,
        includedKm: 250,
        extraKmRatePaise: 1800,
        driverAllowancePaise: 50000,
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
      estimatedRoadDistanceKm: 200,
      distanceIsApproximate: false,
      accommodationArrangement: "customer_arranged",
      preferredHotel: null,
      preferredHotelCategory: null,
      roomsRequested: null,
      extraBedsRequested: 0,
      addons: [],
      entryFeeEstimatePaise: null,
      seasonalRules: [],
      timings: { dbLoadMs: 5 },
    });
    expect(res2d.pricingCompletenessStatus).toBe("quotation_required");
    expect(res2d.completeIndicativeTotalPaise).toBeNull();
    expect(res2d.vehicleChargePaise).toBeNull();
  });

  it("calculates per_day multi-day pricing with seasonal boundary crossing and hotel rates", () => {
    const res = computeCustomItineraryPricing({
      feasibility: makeMockFeasibility(3),
      staleItinerary: false,
      travelDate: "2027-04-10", // Day 1: Apr 10 (normal), Day 2: Apr 11 (surcharge), Day 3: Apr 12 (surcharge)
      adults: 3,
      children: 1,
      seniorCitizens: 0,
      vehicle: {
        vehicleId: 2,
        name: "Ertiga",
        passengerCapacity: 6,
        pricingModel: "per_day",
        basePricePaise: 400000, // 4,000 INR/day * 3 = 12,000
        fixedDurationRates: null,
        includedKm: 0,
        extraKmRatePaise: 0,
        driverAllowancePaise: 50000, // 500 * 3 = 1,500
        overnightVehicleChargePaise: 30000, // 300 * 2 = 600
        driverOvernightAllowancePaise: 20000, // 200 * 2 = 400
        minimumChargePaise: 0,
        parkingChargesPaise: 20000,
        tollChargesPaise: 40000,
        additionalChargesPaise: 0,
        includedChargeLabels: ["Fuel"],
        excludedChargeLabels: ["Monument tickets"],
        seasonalPricingApplicable: true,
      },
      estimatedRoadDistanceKm: 350,
      distanceIsApproximate: false,
      accommodationArrangement: "agency_arranged",
      preferredHotel: {
        hotelId: 9,
        name: "Royal Residency",
        roomCategory: "Deluxe",
        perRoomPerNightPaise: 300000, // 3,000 * 2 rooms * 2 nights = 12,000
        maxOccupancyPerRoom: 2,
        extraBedChargePaise: 50000,
        mealPlan: "breakfast",
        mealPlanChargePerPersonPaise: 25000, // 250 * 4 pax * 2 nights = 2,000
        pricingAvailabilityStatus: "configured",
      },
      preferredHotelCategory: "4-Star Hotel",
      roomsRequested: 2,
      extraBedsRequested: 0,
      addons: [
        {
          addonId: 1,
          name: "Guide",
          pricePaise: 100000,
          pricingType: "fixed",
          quantity: 1,
        },
      ],
      entryFeeEstimatePaise: 20000,
      seasonalRules: [
        {
          id: 77,
          vehicleId: null,
          name: "Weekend Peak +10%",
          ruleType: "surcharge",
          adjustmentMode: "percentage_bps",
          amountPaise: null,
          percentageBps: 1000,
          startDate: "2027-04-11",
          endDate: "2027-04-12",
          priority: 10,
          isActive: true,
        },
      ],
      timings: { dbLoadMs: 4 },
    });

    // Vehicle: 12,00,000 + seasonal (+40,000 on Apr 11 + 40,000 on Apr 12 = 80,000)
    // Driver: 1,50,000; Overnight: 1,00,000; Tolls+Parking: 60,000
    // Hotel: 12,00,000 + 2,00,000 = 14,00,000; Addon: 1,00,000; Entry: 20,000
    expect(res.pricingCompletenessStatus).toBe("complete_indicative");
    expect(res.seasonalAdjustmentPaise).toBe(80000);
    expect(res.appliedSeasonalRuleIds).toEqual([77]);
    expect(res.accommodationChargePaise).toBe(1400000);
    expect(res.completeIndicativeTotalPaise).toBe(3110000);
  });

  it("handles missing hotel rates & distance_based missing distance as partial_estimate without fabricating", () => {
    const res = computeCustomItineraryPricing({
      feasibility: makeMockFeasibility(2),
      staleItinerary: false,
      travelDate: "2027-04-10",
      adults: 2,
      children: 0,
      seniorCitizens: 0,
      vehicle: {
        vehicleId: 3,
        name: "WagonR",
        passengerCapacity: 4,
        pricingModel: "distance_based",
        basePricePaise: 250000,
        fixedDurationRates: null,
        includedKm: 100,
        extraKmRatePaise: 1400,
        driverAllowancePaise: 30000,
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
      estimatedRoadDistanceKm: null,
      distanceIsApproximate: true,
      accommodationArrangement: "agency_arranged",
      preferredHotel: null,
      preferredHotelCategory: "4-Star Hotel",
      roomsRequested: 1,
      extraBedsRequested: 0,
      addons: [],
      entryFeeEstimatePaise: null,
      seasonalRules: [],
      timings: { dbLoadMs: 3 },
    });

    expect(res.pricingCompletenessStatus).toBe("partial_estimate");
    expect(res.completeIndicativeTotalPaise).toBeNull();
    expect(res.statusBannerMessage).toBe(
      "Estimated subtotal — additional charges to be confirmed.",
    );
    expect(res.pendingCharges.map((p) => p.key)).toEqual([
      "distance_excess",
      "accommodation",
    ]);
  });
});

function makePublicCtx(ip = "198.51.100.77", ua = "Browser/1"): TrpcContext {
  return {
    req: new Request("https://royalpravas.example/api/trpc", {
      headers: {
        "x-vercel-forwarded-for": ip,
        "user-agent": ua,
      },
    }),
    resHeaders: new Headers(),
    user: undefined,
  };
}

function makeAdminCtx(): TrpcContext {
  return {
    req: {} as Request,
    resHeaders: new Headers(),
    user: {
      id: 1,
      unionId: "test-lt-c4-admin",
      name: "LT C4 Admin",
      email: "lt-c4-admin@royalpravas.example",
      avatar: "",
      role: "admin",
      isMasterAdmin: true,
      permissions: {
        managePackages: true,
        manageBookings: true,
        manageLeads: true,
        manageLocalTours: true,
      },
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignInAt: new Date(),
    },
  };
}

describe.skipIf(!hasDatabaseUrl)(
  "Phase LT-C4 PostgreSQL Integration (Rate Limit, Pricing & Enquiry Snapshots)",
  () => {
    const createdPackageIds: number[] = [];
    const createdAttractionIds: number[] = [];
    const createdVehicleIds: number[] = [];
    const createdHotelIds: number[] = [];
    const createdZoneIds: number[] = [];
    const createdEnquiryIds: number[] = [];
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const rateKeyPrefix = `lt_eval:test_${suffix}`;

    afterAll(async () => {
      vi.restoreAllMocks();
      const db = getDb();
      if (createdEnquiryIds.length > 0) {
        await db
          .delete(schema.localTourEnquiries)
          .where(inArray(schema.localTourEnquiries.id, createdEnquiryIds));
      }
      if (createdPackageIds.length > 0) {
        await db
          .delete(schema.localTourPackageAttractions)
          .where(
            inArray(
              schema.localTourPackageAttractions.packageId,
              createdPackageIds,
            ),
          );
        await db
          .delete(schema.localTourPackageHotels)
          .where(
            inArray(schema.localTourPackageHotels.packageId, createdPackageIds),
          );
        await db
          .delete(schema.localTourVehiclePricing)
          .where(
            inArray(schema.localTourVehiclePricing.packageId, createdPackageIds),
          );
      }
      if (createdAttractionIds.length > 0) {
        await db
          .delete(schema.localTourAttractions)
          .where(inArray(schema.localTourAttractions.id, createdAttractionIds));
      }
      if (createdVehicleIds.length > 0) {
        await db
          .delete(schema.localTourVehicles)
          .where(inArray(schema.localTourVehicles.id, createdVehicleIds));
      }
      if (createdHotelIds.length > 0) {
        await db
          .delete(schema.localTourHotels)
          .where(inArray(schema.localTourHotels.id, createdHotelIds));
      }
      if (createdZoneIds.length > 0) {
        await db
          .delete(schema.localTourZoneTravelTimes)
          .where(inArray(schema.localTourZoneTravelTimes.id, createdZoneIds));
      }
      if (createdPackageIds.length > 0) {
        await db
          .delete(schema.localTourPackages)
          .where(inArray(schema.localTourPackages.id, createdPackageIds));
      }
      await db
        .delete(schema.publicRateLimits)
        .where(like(schema.publicRateLimits.rateKey, `${rateKeyPrefix}%`));
    });

    it(
      "enforces atomic PostgreSQL public rate limits under concurrent bursts",
      async () => {
        const results = await Promise.all(
          Array.from({ length: 14 }, () =>
            checkPublicRateLimit({
              namespace: "lt_eval",
              overrideKey: rateKeyPrefix,
              limit: 10,
              windowMs: 60_000,
            }),
          ),
        );
        const allowedCount = results.filter((r) => r.allowed).length;
        const blockedCount = results.filter((r) => !r.allowed).length;
        expect(allowedCount).toBe(10);
        expect(blockedCount).toBe(4);
      },
      25000,
    );

    it(
      "calculates custom price, enforces capacity & fingerprint, persists immutable snapshots, and prevents duplicate notifications",
      async () => {
        const db = getDb();
        const adminCaller = localTourRouter.createCaller(makeAdminCtx());
        const publicCaller = localTourRouter.createCaller(
          makePublicCtx(`198.51.100.${(Date.now() % 200) + 1}`),
        );
        const notifySpy = vi
          .spyOn(notifier, "notifyAdminLocalTourEnquiry")
          .mockResolvedValue({ sent: true, whatsappUrl: "https://wa.me/123" });

        const destName = `C4Dest-${suffix}`;
        const [pkg] = await db
          .insert(schema.localTourPackages)
          .values({
            title: `LT-C4 Custom Package ${suffix}`,
            slug: `lt-c4-custom-${suffix}`,
            departureCity: "Pune",
            destination: destName,
            destinationKey: destName.toLowerCase(),
            shortDescription: "C4 test package",
            description: "Full description",
            durationDays: 1,
            durationNights: 0,
            totalDistanceKm: 220,
            isCustomizable: true,
            maxDurationDays: 5,
            isActive: true,
          })
          .returning();
        createdPackageIds.push(pkg.id);

        const vehicle = await adminCaller.admin.createVehicle({
          name: `C4 Sedan ${suffix}`,
          category: "Sedan",
          passengerCapacity: 4,
          luggageCapacity: 2,
          vehicleFeatures: ["AC"],
          isActive: true,
        });
        createdVehicleIds.push(vehicle!.id);

        await adminCaller.admin.createVehiclePricing({
          packageId: pkg.id,
          vehicleId: vehicle!.id,
          basePricePaise: 350000,
          includedKm: 200,
          extraKmRatePaise: 1500,
          driverAllowancePaise: 40000,
          additionalChargesPaise: 0,
          pricingModel: "per_day",
          overnightVehicleChargePaise: 25000,
          driverOvernightAllowancePaise: 15000,
          minimumChargePaise: 0,
          parkingChargesPaise: 10000,
          tollChargesPaise: 20000,
          includedChargeLabels: ["Fuel"],
          excludedChargeLabels: [],
          seasonalPricingApplicable: true,
          isActive: true,
        });

        const hotel = await adminCaller.admin.createHotel({
          name: `C4 Hotel ${suffix}`,
          location: "Central",
          hotelCategory: "3-Star Hotel",
          isActive: true,
        });
        createdHotelIds.push(hotel!.id);

        await adminCaller.admin.assignHotelToPackage({
          packageId: pkg.id,
          hotelId: hotel!.id,
          roomCategory: "Deluxe",
          perRoomPerNightPaise: 250000,
          maxOccupancyPerRoom: 2,
          pricingAvailabilityStatus: "configured",
        });

        const attrIds: number[] = [];
        for (let i = 1; i <= 5; i++) {
          const a = await adminCaller.admin.createAttraction({
            name: `C4 Attraction ${i}`,
            shortDescription: "Test stop",
            images: [],
            destination: destName,
            zone: "Central",
            estimatedVisitMinutes: 120,
            openingHoursMode: "open_24_hours",
            weeklyClosureDays: [],
            category: "heritage",
            walkingIntensity: "low",
            recommendedVisitTime: "anytime",
            isActive: true,
          });
          createdAttractionIds.push(a.id);
          attrIds.push(a.id);
          await adminCaller.admin.assignAttractionToPackage({
            packageId: pkg.id,
            attractionId: a.id,
            isDefaultSelected: i <= 2,
          });
        }

        for (const [fromZ, toZ] of [
          ["Central", "Central"],
          [destName, "Central"],
          ["Central", destName],
        ]) {
          const z = await adminCaller.admin.upsertZoneTravelTime({
            destination: destName,
            fromZone: fromZ!,
            toZone: toZ!,
            estimatedMinutes: 15,
            verificationStatus: "agency_verified",
          });
          createdZoneIds.push(z.id);
        }

        // 1. Evaluate 2-day itinerary (5 attractions @ 120m = >480m)
        const evalRes = await publicCaller.evaluateCustomItinerary({
          packageId: pkg.id,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [attrIds[0]!],
          travelDate: "2027-05-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Station",
          dropCity: destName,
          dropLocation: "Station",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
        });
        expect(evalRes.recommendedDays).toBeGreaterThanOrEqual(2);

        // 2. Rejects insufficient vehicle capacity (5 pax > 4-seater Sedan)
        await expect(
          publicCaller.calculateCustomPrice({
            packageId: pkg.id,
            selectedAttractionIds: attrIds,
            mustVisitAttractionIds: [attrIds[0]!],
            travelDate: "2027-05-10",
            preferredPickupTime: "08:00",
            pickupCity: destName,
            pickupLocation: "Station",
            dropCity: destName,
            dropLocation: "Station",
            adults: 4,
            children: 1,
            seniorCitizens: 0,
            travelPace: "balanced",
            vehicleId: vehicle!.id,
            accommodationArrangement: "agency_arranged",
            preferredHotelId: hotel!.id,
            roomsRequested: 2,
          }),
        ).rejects.toThrow(/capacity of 4/i);

        // 3. Detects stale itinerary fingerprint
        const staleRes = await publicCaller.calculateCustomPrice({
          packageId: pkg.id,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [attrIds[0]!],
          travelDate: "2027-05-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Station",
          dropCity: destName,
          dropLocation: "Station",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          vehicleId: vehicle!.id,
          accommodationArrangement: "agency_arranged",
          preferredHotelId: hotel!.id,
          roomsRequested: 1,
          confirmedItineraryFingerprint: "ltc2_stale_old_fp",
        });
        expect(staleRes.staleItinerary).toBe(true);

        // 4. Valid pricing calculation
        // 4. Calculate custom pricing (with pricing visibility enabled for C4 pricing integration)
        process.env.LOCAL_TOUR_CUSTOMER_PRICING_ENABLED = "true";
        const priceRes = await publicCaller.calculateCustomPrice({
          packageId: pkg.id,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [attrIds[0]!],
          travelDate: "2027-05-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Station",
          dropCity: destName,
          dropLocation: "Station",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          vehicleId: vehicle!.id,
          accommodationArrangement: "agency_arranged",
          preferredHotelId: hotel!.id,
          roomsRequested: 1,
          confirmedItineraryFingerprint: evalRes.itineraryFingerprint,
        });
        expect(priceRes.staleItinerary).toBe(false);
        expect(priceRes.pricingCompletenessStatus).toBe("complete_indicative");
        expect(priceRes.completeIndicativeTotalPaise).toBeGreaterThan(0);

        // 5. Rejects stale fingerprint on submitCustomEnquiry
        await expect(
          publicCaller.submitCustomEnquiry({
            packageId: pkg.id,
            selectedAttractionIds: attrIds,
            mustVisitAttractionIds: [attrIds[0]!],
            travelDate: "2027-05-10",
            preferredPickupTime: "08:00",
            pickupCity: destName,
            pickupLocation: "Station",
            dropCity: destName,
            dropLocation: "Station",
            adults: 2,
            children: 0,
            seniorCitizens: 0,
            travelPace: "balanced",
            vehicleId: vehicle!.id,
            accommodationArrangement: "agency_arranged",
            preferredHotelId: hotel!.id,
            roomsRequested: 1,
            customerName: "C4 Customer",
            phone: "9876543210",
            confirmedItineraryFingerprint: "ltc2_stale_old_fp",
            acknowledgedPricingFingerprint: priceRes.pricingFingerprint,
            idempotencyKey: `cenq_stale_${suffix}`,
          }),
        ).rejects.toThrow(/changed since confirmation/i);

        // 6. Valid submission + idempotent retry + conflict on changed payload
        const idempKey = `cenq_valid_${suffix}`;
        const submitRes = await publicCaller.submitCustomEnquiry({
          packageId: pkg.id,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [attrIds[0]!],
          travelDate: "2027-05-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Station",
          dropCity: destName,
          dropLocation: "Station",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          vehicleId: vehicle!.id,
          accommodationArrangement: "agency_arranged",
          preferredHotelId: hotel!.id,
          roomsRequested: 1,
          customerName: "C4 Customer",
          phone: "9876543210",
          confirmedItineraryFingerprint: evalRes.itineraryFingerprint,
          acknowledgedPricingFingerprint: priceRes.pricingFingerprint,
          idempotencyKey: idempKey,
        });
        createdEnquiryIds.push(submitRes.enquiryId);
        expect(submitRes.duplicatePrevented).toBe(false);
        expect(notifySpy).toHaveBeenCalledTimes(1);

        // Retry with same idempotencyKey -> returns same enquiry, NO second notification!
        const retryRes = await publicCaller.submitCustomEnquiry({
          packageId: pkg.id,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [attrIds[0]!],
          travelDate: "2027-05-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Station",
          dropCity: destName,
          dropLocation: "Station",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          vehicleId: vehicle!.id,
          accommodationArrangement: "agency_arranged",
          preferredHotelId: hotel!.id,
          roomsRequested: 1,
          customerName: "C4 Customer",
          phone: "9876543210",
          confirmedItineraryFingerprint: evalRes.itineraryFingerprint,
          acknowledgedPricingFingerprint: priceRes.pricingFingerprint,
          idempotencyKey: idempKey,
        });
        expect(retryRes.enquiryId).toBe(submitRes.enquiryId);
        expect(retryRes.duplicatePrevented).toBe(true);
        expect(notifySpy).toHaveBeenCalledTimes(1);

        // Reuse same key with different payload -> CONFLICT!
        await expect(
          publicCaller.submitCustomEnquiry({
            packageId: pkg.id,
            selectedAttractionIds: attrIds,
            mustVisitAttractionIds: [attrIds[0]!],
            travelDate: "2027-05-10",
            preferredPickupTime: "08:00",
            pickupCity: destName,
            pickupLocation: "Station",
            dropCity: destName,
            dropLocation: "Station",
            adults: 3, // changed!
            children: 0,
            seniorCitizens: 0,
            travelPace: "balanced",
            vehicleId: vehicle!.id,
            accommodationArrangement: "agency_arranged",
            preferredHotelId: hotel!.id,
            roomsRequested: 1,
            customerName: "C4 Customer",
            phone: "9876543210",
            confirmedItineraryFingerprint: evalRes.itineraryFingerprint,
            acknowledgedPricingFingerprint: priceRes.pricingFingerprint,
            idempotencyKey: idempKey,
          }),
        ).rejects.toThrow(/different enquiry configuration/i);

        // Verify immutable snapshots in PostgreSQL
        const [dbRow] = await db
          .select()
          .from(schema.localTourEnquiries)
          .where(eq(schema.localTourEnquiries.id, submitRes.enquiryId));
        expect(dbRow?.isCustomized).toBe(true);
        expect(dbRow?.confirmedItineraryRevision).toBe(
          evalRes.itineraryFingerprint,
        );
        expect(dbRow?.acknowledgedPricingFingerprint).toBe(
          priceRes.pricingFingerprint,
        );
        expect(dbRow?.indicativePricePaise).toBe(
          priceRes.completeIndicativeTotalPaise,
        );
        delete process.env.LOCAL_TOUR_CUSTOMER_PRICING_ENABLED;
      },
      90000,
    );
  },
);
