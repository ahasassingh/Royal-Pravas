import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  normalizeZoneKey,
  type FeasibilityInput,
} from "../../contracts/local-tour-customizer.js";
import {
  MUMBAI_PILOT_ATTRACTIONS_DRAFT,
  MUMBAI_PILOT_INTERCITY_DRAFT,
  MUMBAI_PILOT_ZONE_TRAVEL_DRAFT,
} from "../../db/mumbai-pilot-draft.js";
import { evaluateLocalTourFeasibility } from "../lib/local-tour-scheduler/index.js";
import { computeCustomItineraryPricing } from "./local-tour/custom-pricing-engine.js";
import {
  buildPublicRateLimitKey,
  checkPublicRateLimit,
  extractTrustedClientIp,
} from "../lib/public-rate-limit.js";

function buildPilotInput(overrides?: Partial<FeasibilityInput>): FeasibilityInput {
  const attrs = MUMBAI_PILOT_ATTRACTIONS_DRAFT.map((a, idx) => ({
    attractionId: idx + 1,
    name: a.name,
    destination: a.destination,
    destinationKey: a.destinationKey,
    zone: a.zone,
    zoneKey: normalizeZoneKey(a.zone),
    latitude: null,
    longitude: null,
    estimatedVisitMinutes: a.estimatedVisitMinutes,
    visitDurationOverrideMinutes: null,
    displayOrder: idx,
    openingHoursMode: a.openingHoursMode,
    openingTime: a.openingTime,
    closingTime: a.closingTime,
    weeklyClosureDays: a.weeklyClosureDays,
    recommendedVisitTime: a.recommendedVisitTime,
    walkingIntensity: a.walkingIntensity,
    indicativeEntryFeePaise: null,
    transportMode: a.transportMode,
    isActive: true,
    revisionToken: "pilot-v1",
  }));

  const zoneTravelTimes = MUMBAI_PILOT_ZONE_TRAVEL_DRAFT.map((z) => ({
    fromZoneKey: normalizeZoneKey(z.fromZone),
    toZoneKey: normalizeZoneKey(z.toZone),
    estimatedMinutes: z.estimatedMinutes,
    estimatedDistanceKm: null,
    estimateSource: "admin_configured" as const,
    verificationStatus: z.verificationStatus,
  }));

  // Also add Mumbai city pickup/drop -> South Mumbai / Central / Western for local Mumbai pickups
  for (const z of ["south-mumbai", "central-mumbai", "western-mumbai", "north-mumbai"]) {
    zoneTravelTimes.push(
      {
        fromZoneKey: "mumbai",
        toZoneKey: z,
        estimatedMinutes: 20,
        estimatedDistanceKm: null,
        estimateSource: "admin_configured",
        verificationStatus: "unverified",
      },
      {
        fromZoneKey: z,
        toZoneKey: "mumbai",
        estimatedMinutes: 20,
        estimatedDistanceKm: null,
        estimateSource: "admin_configured",
        verificationStatus: "unverified",
      },
    );
  }

  const intercityTravelTimes = MUMBAI_PILOT_INTERCITY_DRAFT.map((ic) => ({
    originCityKey: "pune",
    destinationKey: "mumbai",
    destinationEntryZoneKey: ic.destinationEntryZone
      ? normalizeZoneKey(ic.destinationEntryZone)
      : "",
    estimatedMinutes: ic.estimatedMinutes,
    estimatedDistanceKm: ic.estimatedDistanceKm,
    estimateSource: "admin_configured" as const,
    verificationStatus: ic.verificationStatus,
  }));

  return {
    packageId: 1,
    destination: "Mumbai",
    destinationKey: "mumbai",
    destinationTimezone: "Asia/Kolkata",
    maxDurationDays: 5,
    selectedAttractionIds: [1, 2, 3],
    mustVisitAttractionIds: [],
    attractions: attrs,
    travelDate: "2027-03-16", // Tuesday
    preferredPickupTime: "07:30",
    pickupCity: "Mumbai",
    pickupLocation: "South Mumbai Hotel",
    dropCity: "Mumbai",
    dropLocation: "South Mumbai Hotel",
    adults: 2,
    children: 0,
    seniorCitizens: 0,
    travelPace: "balanced",
    planningPolicy: DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
    zoneTravelTimes,
    attractionTravelTimes: [],
    intercityTravelTimes,
    hotelLocation: {
      name: "South Mumbai Hotel",
      zone: "South Mumbai",
      zoneKey: "south-mumbai",
    },
    ...overrides,
  };
}

describe("Phase LT-C5 Security, Rate Limit & Ferry Hardening", () => {
  const origVercel = process.env.VERCEL;
  const origNodeEnv = process.env.NODE_ENV;
  const origSecret = process.env.RATE_LIMIT_HMAC_SECRET;
  const origServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  afterEach(() => {
    process.env.VERCEL = origVercel;
    process.env.NODE_ENV = origNodeEnv;
    process.env.RATE_LIMIT_HMAC_SECRET = origSecret;
    process.env.SUPABASE_SERVICE_ROLE_KEY = origServiceKey;
  });

  it("ignores spoofed x-forwarded-for on Vercel and ignores rotating User-Agent", () => {
    process.env.VERCEL = "1";
    const req1 = new Request("https://royalpravas.in/api/trpc", {
      headers: {
        "x-vercel-forwarded-for": "203.0.113.5",
        "x-forwarded-for": "1.1.1.1",
        "user-agent": "AgentA/1.0",
      },
    });
    const req2 = new Request("https://royalpravas.in/api/trpc", {
      headers: {
        "x-vercel-forwarded-for": "203.0.113.5",
        "x-forwarded-for": "8.8.8.8",
        "user-agent": "AgentB/2.0",
      },
    });
    expect(extractTrustedClientIp(req1)).toBe("203.0.113.5");
    expect(extractTrustedClientIp(req2)).toBe("203.0.113.5");
    expect(buildPublicRateLimitKey("lt_eval", req1)).toBe(
      buildPublicRateLimitKey("lt_eval", req2),
    );
  });

  it("fails closed in production when rate-limit HMAC secret is missing", async () => {
    process.env.NODE_ENV = "production";
    process.env.VERCEL = "1";
    delete process.env.RATE_LIMIT_HMAC_SECRET;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const res = await checkPublicRateLimit({
      namespace: "lt_eval",
      req: new Request("https://royalpravas.in/api/trpc", {
        headers: { "x-vercel-forwarded-for": "203.0.113.5" },
      }),
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe("rate_limiter_misconfigured");
  });

  it("models Elephanta Caves ferry transfer with 0 driver driving minutes and verification warning", () => {
    const elephantaId =
      MUMBAI_PILOT_ATTRACTIONS_DRAFT.findIndex(
        (a) => a.name === "Elephanta Caves",
      ) + 1;
    const res = evaluateLocalTourFeasibility(
      buildPilotInput({
        selectedAttractionIds: [1, elephantaId],
      }),
    );
    const ferryBlock = res.proposedDays[0]?.blocks.find((b) =>
      b.title.includes("Ferry / Non-Road"),
    );
    expect(ferryBlock).toBeDefined();
    expect(ferryBlock?.driverDrivingMinutes).toBe(0);
    expect(res.agencyVerificationRequired).toBe(true);
  });
});

describe("Phase LT-C5 Realistic Mumbai Pilot Scenarios (Section 16)", () => {
  const scenarios: Array<{
    name: string;
    input: Partial<FeasibilityInput>;
    check: (res: ReturnType<typeof evaluateLocalTourFeasibility>) => void;
  }> = [
    {
      name: "1. Three nearby South Mumbai attractions (Mumbai pickup)",
      input: { selectedAttractionIds: [1, 2, 4] },
      check: (r) => expect(r.recommendedDays).toBe(1),
    },
    {
      name: "2. Five nearby South Mumbai attractions (Mumbai pickup)",
      input: { selectedAttractionIds: [1, 2, 4, 5, 6] },
      check: (r) => expect(r.recommendedDays).toBe(1),
    },
    {
      name: "3. Six South Mumbai attractions (Mumbai pickup)",
      input: { selectedAttractionIds: [1, 2, 3, 4, 5, 6] },
      check: (r) => expect(r.recommendedDays).toBeGreaterThanOrEqual(1),
    },
    {
      name: "4. Eight dispersed attractions across South, Central & Western Mumbai",
      input: { selectedAttractionIds: [1, 3, 5, 7, 8, 11, 13, 14] },
      check: (r) => expect(r.recommendedDays).toBeGreaterThanOrEqual(2),
    },
    {
      name: "5. Pune pickup & return with South Mumbai itinerary",
      input: {
        pickupCity: "Pune",
        pickupLocation: "Pune Station",
        dropCity: "Pune",
        dropLocation: "Pune Station",
        selectedAttractionIds: [1, 2, 4, 5],
      },
      check: (r) => expect(r.recommendedDays).toBeGreaterThanOrEqual(2),
    },
    {
      name: "6. Pune pickup with South & Western Mumbai attractions",
      input: {
        pickupCity: "Pune",
        pickupLocation: "Pune",
        dropCity: "Pune",
        dropLocation: "Pune",
        selectedAttractionIds: [1, 5, 11, 13],
      },
      check: (r) => expect(r.recommendedDays).toBeGreaterThanOrEqual(2),
    },
    {
      name: "7. Twelve selected Mumbai attractions",
      input: {
        selectedAttractionIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 14],
      },
      check: (r) => expect(r.recommendedDays).toBeGreaterThanOrEqual(3),
    },
    {
      name: "8. Family with children",
      input: { selectedAttractionIds: [1, 3, 10, 13], children: 2 },
      check: (r) =>
        expect(
          r.resolvedPlanningPolicy.comfortAdjustmentNotes.length,
        ).toBeGreaterThan(0),
    },
    {
      name: "9. Travellers including senior citizens",
      input: { selectedAttractionIds: [1, 5, 7, 14], seniorCitizens: 2 },
      check: (r) =>
        expect(
          r.resolvedPlanningPolicy.comfortAdjustmentNotes.length,
        ).toBeGreaterThan(0),
    },
    {
      name: "10. Relaxed travel pace",
      input: {
        selectedAttractionIds: [1, 3, 5, 7, 11],
        travelPace: "relaxed",
      },
      check: (r) =>
        expect(
          r.resolvedPlanningPolicy.effectiveComfortDailyMinutes,
        ).toBeLessThan(480),
    },
    {
      name: "11. Fast-paced travel",
      input: {
        selectedAttractionIds: [1, 2, 3, 4, 5, 6],
        travelPace: "fast_paced",
      },
      check: (r) => expect(r.scheduledAttractionCount).toBe(6),
    },
    {
      name: "12. Elephanta Caves selection",
      input: { selectedAttractionIds: [1, 15] },
      check: (r) => expect(r.agencyVerificationRequired).toBe(true),
    },
    {
      name: "13. Attraction closed on Monday (deferred to Tuesday Day 2)",
      input: {
        travelDate: "2027-03-15", // Monday
        selectedAttractionIds: [1, 5, 6, 15, 16], // 15 & 16 closed Mondays
      },
      check: (r) => {
        expect(r.recommendedDays).toBeGreaterThanOrEqual(2);
        expect(r.scheduledAttractionCount).toBe(5);
      },
    },
    {
      name: "14. Unknown travel-time estimate",
      input: {
        selectedAttractionIds: [1, 16], // South Mumbai -> North Mumbai missing
      },
      check: (r) => {
        expect(r.feasibilityStatus).toBe("requires_agency_verification");
        expect(r.agencyVerificationRequired).toBe(true);
      },
    },
  ];

  it("executes all 14 scheduling scenarios + 3 pricing scenarios cleanly", () => {
    const summary: Array<{
      scenario: string;
      days: number;
      nights: number;
      status: string;
      custMins: number;
      driverDuty: number;
    }> = [];

    for (const s of scenarios) {
      const res = evaluateLocalTourFeasibility(buildPilotInput(s.input));
      s.check(res);
      summary.push({
        scenario: s.name,
        days: res.recommendedDays,
        nights: res.overnightNights,
        status: res.feasibilityStatus,
        custMins: res.totalCustomerDurationMinutes,
        driverDuty: res.totalDriverDutyMinutes,
      });
    }

    // Scenarios 15, 16, 17: Customer-arranged accommodation, missing hotel pricing, missing distance pricing
    const base2Day = evaluateLocalTourFeasibility(
      buildPilotInput({ selectedAttractionIds: [1, 3, 5, 7, 8, 11, 13] }),
    );
    const publicFeas = {
      ...base2Day,
      packageId: 1,
      maxDurationDays: 5,
      travelPace: "balanced" as const,
      proposedDays: [],
      accommodationPreview: null,
      removalSuggestions: [],
      canRetainOneDayByRemovingOptional: false,
      oneDayRetainExplanation: null,
      timings: { dbLoadMs: 5, engineMs: base2Day.executionTimeMs, totalMs: 10 },
    };

    const s15 = computeCustomItineraryPricing({
      feasibility: publicFeas,
      staleItinerary: false,
      travelDate: "2027-03-16",
      adults: 2,
      children: 0,
      seniorCitizens: 0,
      vehicle: {
        vehicleId: 1,
        name: "Innova",
        passengerCapacity: 6,
        pricingModel: "per_day",
        basePricePaise: 450000,
        fixedDurationRates: null,
        includedKm: 0,
        extraKmRatePaise: 0,
        driverAllowancePaise: 50000,
        overnightVehicleChargePaise: 30000,
        driverOvernightAllowancePaise: 20000,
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
      timings: { dbLoadMs: 4 },
    });
    expect(s15.accommodationChargePaise).toBe(0);

    const s16 = computeCustomItineraryPricing({
      feasibility: publicFeas,
      staleItinerary: false,
      travelDate: "2027-03-16",
      adults: 2,
      children: 0,
      seniorCitizens: 0,
      vehicle: {
        vehicleId: 1,
        name: "Innova",
        passengerCapacity: 6,
        pricingModel: "per_day",
        basePricePaise: 450000,
        fixedDurationRates: null,
        includedKm: 0,
        extraKmRatePaise: 0,
        driverAllowancePaise: 50000,
        overnightVehicleChargePaise: 30000,
        driverOvernightAllowancePaise: 20000,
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
      accommodationArrangement: "agency_arranged",
      preferredHotel: null,
      preferredHotelCategory: "4-Star Hotel",
      roomsRequested: 1,
      extraBedsRequested: 0,
      addons: [],
      entryFeeEstimatePaise: null,
      seasonalRules: [],
      timings: { dbLoadMs: 4 },
    });
    expect(s16.pricingCompletenessStatus).toBe("partial_estimate");
    expect(s16.accommodationChargePaise).toBeNull();

    const s17 = computeCustomItineraryPricing({
      feasibility: publicFeas,
      staleItinerary: false,
      travelDate: "2027-03-16",
      adults: 2,
      children: 0,
      seniorCitizens: 0,
      vehicle: {
        vehicleId: 1,
        name: "Sedan",
        passengerCapacity: 4,
        pricingModel: "distance_based",
        basePricePaise: 300000,
        fixedDurationRates: null,
        includedKm: 100,
        extraKmRatePaise: 1500,
        driverAllowancePaise: 40000,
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
      accommodationArrangement: "customer_arranged",
      preferredHotel: null,
      preferredHotelCategory: null,
      roomsRequested: null,
      extraBedsRequested: 0,
      addons: [],
      entryFeeEstimatePaise: null,
      seasonalRules: [],
      timings: { dbLoadMs: 4 },
    });
    expect(s17.pricingCompletenessStatus).toBe("partial_estimate");

    console.log("📍 [LT-C5 MUMBAI PILOT SCENARIOS]", summary);
  });
});
