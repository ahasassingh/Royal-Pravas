import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  type FeasibilityAttractionInput,
  type FeasibilityInput,
} from "../../../contracts/local-tour-customizer.js";
import { evaluateLocalTourFeasibility } from "./scheduler.js";
import { evaluateDayDriverWorkload } from "./driver-workload.js";
import {
  buildTravelLookupContext,
  resolveLocalTravelTime,
} from "./travel-time.js";

function makeAttraction(
  id: number,
  overrides?: Partial<FeasibilityAttractionInput>,
): FeasibilityAttractionInput {
  return {
    attractionId: id,
    name: `Attraction ${id}`,
    destination: "Mumbai",
    destinationKey: "mumbai",
    zone: "Colaba",
    zoneKey: "colaba",
    latitude: 18.922 + id * 0.001,
    longitude: 72.834 + id * 0.001,
    estimatedVisitMinutes: 60,
    visitDurationOverrideMinutes: null,
    displayOrder: id,
    openingHoursMode: "open_24_hours",
    openingTime: null,
    closingTime: null,
    weeklyClosureDays: [],
    recommendedVisitTime: "anytime",
    walkingIntensity: "low",
    indicativeEntryFeePaise: 0,
    transportMode: "road",
    isActive: true,
    revisionToken: "v1",
    ...overrides,
  };
}

function makeBaseInput(
  overrides?: Partial<FeasibilityInput>,
): FeasibilityInput {
  const attrs = overrides?.attractions ?? [
    makeAttraction(1),
    makeAttraction(2),
    makeAttraction(3),
  ];
  return {
    packageId: 101,
    destination: "Mumbai",
    destinationKey: "mumbai",
    destinationTimezone: "Asia/Kolkata",
    maxDurationDays: 5,
    selectedAttractionIds: attrs.map((a) => a.attractionId),
    mustVisitAttractionIds: [],
    attractions: attrs,
    travelDate: "2027-02-15", // Monday
    preferredPickupTime: "08:00",
    pickupCity: "Mumbai",
    pickupLocation: "Colaba Hotel",
    dropCity: "Mumbai",
    dropLocation: "Colaba Hotel",
    adults: 2,
    children: 0,
    seniorCitizens: 0,
    travelPace: "balanced",
    planningPolicy: DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
    zoneTravelTimes: [
      {
        fromZoneKey: "mumbai",
        toZoneKey: "colaba",
        estimatedMinutes: 15,
        estimatedDistanceKm: 4,
        estimateSource: "admin_configured",
        verificationStatus: "agency_verified",
      },
      {
        fromZoneKey: "colaba",
        toZoneKey: "mumbai",
        estimatedMinutes: 20,
        estimatedDistanceKm: 4,
        estimateSource: "admin_configured",
        verificationStatus: "agency_verified",
      },
      {
        fromZoneKey: "colaba",
        toZoneKey: "colaba",
        estimatedMinutes: 15,
        estimatedDistanceKm: 3,
        estimateSource: "admin_configured",
        verificationStatus: "agency_verified",
      },
    ],
    attractionTravelTimes: [],
    intercityTravelTimes: [],
    hotelLocation: {
      name: "Central Mumbai Hotel",
      zone: "Colaba",
      zoneKey: "colaba",
    },
    ...overrides,
  };
}

describe("Phase LT-C2 Feasibility & Scheduling Engine", () => {
  describe("Basic scheduling & multi-day conversion", () => {
    it("fits 3 nearby attractions into 1 comfortable day", () => {
      const res = evaluateLocalTourFeasibility(makeBaseInput());
      expect(res.feasibilityStatus).toBe("comfortable");
      expect(res.recommendedDays).toBe(1);
      expect(res.overnightNights).toBe(0);
      expect(res.scheduledAttractionCount).toBe(3);
      expect(res.unscheduledAttractions).toEqual([]);
    });

    it("fits 5 nearby attractions into 1 day when within comfort limits", () => {
      const attrs = [1, 2, 3, 4, 5].map((id) =>
        makeAttraction(id, { estimatedVisitMinutes: 45 }),
      );
      const res = evaluateLocalTourFeasibility(
        makeBaseInput({
          attractions: attrs,
          planningPolicy: {
            ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
            maxAttractionsPerDay: 6,
            standardOneDayAttractionThreshold: 6,
          },
        }),
      );
      expect(res.recommendedDays).toBe(1);
      expect(res.scheduledAttractionCount).toBe(5);
      expect(res.feasibilityStatus).toBe("comfortable");
    });

    it("fits 6 nearby attractions into 1 day in fast_paced mode without exceeding hard 6-attraction limit", () => {
      const attrs = [1, 2, 3, 4, 5, 6].map((id) =>
        makeAttraction(id, { estimatedVisitMinutes: 45 }),
      );
      const res = evaluateLocalTourFeasibility(
        makeBaseInput({
          attractions: attrs,
          travelPace: "fast_paced",
          planningPolicy: {
            ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
            maxAttractionsPerDay: 6,
            standardOneDayAttractionThreshold: 6,
          },
        }),
      );
      expect(res.recommendedDays).toBe(1);
      expect(res.scheduledAttractionCount).toBe(6);
    });

    it("requires at least 2 days when 7 attractions are selected under 6-attraction limit", () => {
      const attrs = [1, 2, 3, 4, 5, 6, 7].map((id) =>
        makeAttraction(id, { estimatedVisitMinutes: 40 }),
      );
      const res = evaluateLocalTourFeasibility(
        makeBaseInput({
          attractions: attrs,
          travelPace: "fast_paced",
          planningPolicy: {
            ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
            maxAttractionsPerDay: 6,
            standardOneDayAttractionThreshold: 6,
          },
        }),
      );
      expect(res.recommendedDays).toBeGreaterThanOrEqual(2);
      expect(res.overnightNights).toBeGreaterThanOrEqual(1);
      expect(res.scheduledAttractionCount).toBe(7);
    });

    it("splits 4 geographically distant attractions across multiple days", () => {
      const attrs = [
        makeAttraction(1, { zone: "Zone A", zoneKey: "zone-a", estimatedVisitMinutes: 120 }),
        makeAttraction(2, { zone: "Zone B", zoneKey: "zone-b", estimatedVisitMinutes: 120 }),
        makeAttraction(3, { zone: "Zone C", zoneKey: "zone-c", estimatedVisitMinutes: 120 }),
        makeAttraction(4, { zone: "Zone D", zoneKey: "zone-d", estimatedVisitMinutes: 120 }),
      ];
      const zoneTravelTimes = [
        { fromZoneKey: "mumbai", toZoneKey: "zone-a", estimatedMinutes: 45, estimateSource: "admin_configured" as const, verificationStatus: "agency_verified" as const },
        { fromZoneKey: "zone-a", toZoneKey: "zone-b", estimatedMinutes: 90, estimateSource: "admin_configured" as const, verificationStatus: "agency_verified" as const },
        { fromZoneKey: "zone-b", toZoneKey: "zone-c", estimatedMinutes: 90, estimateSource: "admin_configured" as const, verificationStatus: "agency_verified" as const },
        { fromZoneKey: "zone-c", toZoneKey: "zone-d", estimatedMinutes: 90, estimateSource: "admin_configured" as const, verificationStatus: "agency_verified" as const },
        { fromZoneKey: "zone-b", toZoneKey: "colaba", estimatedMinutes: 45, estimateSource: "admin_configured" as const, verificationStatus: "agency_verified" as const },
        { fromZoneKey: "colaba", toZoneKey: "zone-c", estimatedMinutes: 45, estimateSource: "admin_configured" as const, verificationStatus: "agency_verified" as const },
        { fromZoneKey: "zone-d", toZoneKey: "mumbai", estimatedMinutes: 45, estimateSource: "admin_configured" as const, verificationStatus: "agency_verified" as const },
      ];
      const res = evaluateLocalTourFeasibility(
        makeBaseInput({ attractions: attrs, zoneTravelTimes }),
      );
      expect(res.recommendedDays).toBeGreaterThanOrEqual(2);
      expect(res.scheduledAttractionCount).toBe(4);
    });

    it("generates a 3-day itinerary when 12 attractions are selected", () => {
      const attrs = Array.from({ length: 12 }, (_, i) =>
        makeAttraction(i + 1, { estimatedVisitMinutes: 75 }),
      );
      const res = evaluateLocalTourFeasibility(
        makeBaseInput({
          attractions: attrs,
          planningPolicy: {
            ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
            maxAttractionsPerDay: 6,
            standardOneDayAttractionThreshold: 6,
          },
        }),
      );
      expect(res.recommendedDays).toBeGreaterThanOrEqual(3);
      expect(res.overnightNights).toBe(res.recommendedDays - 1);
      expect(res.scheduledAttractionCount).toBe(12);
    });

    it("returns custom_planning_required when maxDurationDays is exceeded", () => {
      const attrs = Array.from({ length: 12 }, (_, i) =>
        makeAttraction(i + 1, { estimatedVisitMinutes: 90 }),
      );
      const res = evaluateLocalTourFeasibility(
        makeBaseInput({
          attractions: attrs,
          maxDurationDays: 2,
        }),
      );
      expect(res.feasibilityStatus).toBe("custom_planning_required");
      expect(res.unscheduledAttractions.length).toBeGreaterThan(0);
      expect(res.unscheduledAttractions[0]?.reasonCode).toBe(
        "max_duration_exceeded",
      );
    });
  });

  describe("Boundary tests at 480 and 600 minutes & customer comfort", () => {
    it("classifies exact 480-min day as comfortable and 481-min day as triggering extension", () => {
      // Exact 480 mins: mumbai->colaba(15) + attr1(180) + lunch(60) + colaba->colaba(15) + attr2(160) + rest(30) + colaba->mumbai(20) = 480
      const attrs480 = [
        makeAttraction(1, { estimatedVisitMinutes: 180 }),
        makeAttraction(2, { estimatedVisitMinutes: 160 }),
      ];
      const res480 = evaluateLocalTourFeasibility(
        makeBaseInput({ attractions: attrs480 }),
      );
      expect(res480.proposedDays[0]?.customerDurationMinutes).toBe(480);
      expect(res480.feasibilityStatus).toBe("comfortable");
      expect(res480.recommendedDays).toBe(1);

      // 481 mins in balanced mode -> exceeds 480 comfort -> triggers Day 2!
      const attrs481 = [
        makeAttraction(1, { estimatedVisitMinutes: 180 }),
        makeAttraction(2, { estimatedVisitMinutes: 161 }),
      ];
      const res481 = evaluateLocalTourFeasibility(
        makeBaseInput({ attractions: attrs481 }),
      );
      expect(res481.recommendedDays).toBe(2);
      expect(res481.reasonsForAdditionalDays.length).toBeGreaterThan(0);
    });

    it("respects 600-min hard cap in fast_paced mode and splits at 601 mins", () => {
      // Exact 600 mins: 15 + 240 + 60 + 15 + 220 + 30 + 20 = 600
      const attrs600 = [
        makeAttraction(1, { estimatedVisitMinutes: 240 }),
        makeAttraction(2, { estimatedVisitMinutes: 220 }),
      ];
      const res600 = evaluateLocalTourFeasibility(
        makeBaseInput({ attractions: attrs600, travelPace: "fast_paced" }),
      );
      expect(res600.proposedDays[0]?.customerDurationMinutes).toBe(600);
      expect(res600.recommendedDays).toBe(1);

      // 601 mins -> exceeds 600 hard limit -> splits to 2 days even in fast_paced!
      const attrs601 = [
        makeAttraction(1, { estimatedVisitMinutes: 240 }),
        makeAttraction(2, { estimatedVisitMinutes: 221 }),
      ];
      const res601 = evaluateLocalTourFeasibility(
        makeBaseInput({ attractions: attrs601, travelPace: "fast_paced" }),
      );
      expect(res601.recommendedDays).toBe(2);
    });

    it("applies relaxed pace and children/senior comfort adjustments", () => {
      const attrs = [
        makeAttraction(1, { estimatedVisitMinutes: 150 }),
        makeAttraction(2, { estimatedVisitMinutes: 150 }),
      ];
      const balanced = evaluateLocalTourFeasibility(
        makeBaseInput({ attractions: attrs, travelPace: "balanced" }),
      );
      const relaxedWithFamily = evaluateLocalTourFeasibility(
        makeBaseInput({
          attractions: attrs,
          travelPace: "relaxed",
          children: 2,
          seniorCitizens: 1,
        }),
      );
      expect(
        relaxedWithFamily.resolvedPlanningPolicy.effectiveComfortDailyMinutes,
      ).toBeLessThan(
        balanced.resolvedPlanningPolicy.effectiveComfortDailyMinutes,
      );
      expect(
        relaxedWithFamily.resolvedPlanningPolicy.comfortAdjustmentNotes.length,
      ).toBeGreaterThan(0);
    });

    it("never classifies a 9-hour (540-min) balanced day as comfortable", () => {
      const attrs = [
        makeAttraction(1, { estimatedVisitMinutes: 210 }),
        makeAttraction(2, { estimatedVisitMinutes: 210 }),
      ];
      // On a 1-day max package, 540 mins fits under 600 hard max but exceeds 480 comfort
      const res = evaluateLocalTourFeasibility(
        makeBaseInput({ attractions: attrs, maxDurationDays: 1 }),
      );
      expect(res.feasibilityStatus).toBe("overloaded_requires_extension");
    });
  });

  describe("Travel-time precedence, directional matrix & intercity travel", () => {
    it("never auto-reverses directional zone estimates and keeps same-zone non-zero", () => {
      const ctx = buildTravelLookupContext({
        attractions: [],
        attractionTravelTimes: [],
        zoneTravelTimes: [
          {
            fromZoneKey: "colaba",
            toZoneKey: "bandra",
            estimatedMinutes: 45,
            estimateSource: "admin_configured",
            verificationStatus: "agency_verified",
          },
          {
            fromZoneKey: "colaba",
            toZoneKey: "colaba",
            estimatedMinutes: 15,
            estimateSource: "admin_configured",
            verificationStatus: "agency_verified",
          },
        ],
        intercityTravelTimes: [],
        trafficBufferPercent: 20,
      });

      const forward = resolveLocalTravelTime(ctx, {
        fromZoneKey: "colaba",
        toZoneKey: "bandra",
      });
      expect(forward.estimatedMinutes).toBe(45);
      expect(forward.isMissing).toBe(false);

      // Reverse has no entry and no coords -> must be missing (NOT 45 and NOT 0!)
      const reverse = resolveLocalTravelTime(ctx, {
        fromZoneKey: "bandra",
        toZoneKey: "colaba",
      });
      expect(reverse.estimatedMinutes).toBeNull();
      expect(reverse.isMissing).toBe(true);
      expect(reverse.agencyVerificationRequired).toBe(true);

      const sameZone = resolveLocalTravelTime(ctx, {
        fromZoneKey: "colaba",
        toZoneKey: "colaba",
      });
      expect(sameZone.estimatedMinutes).toBe(15);
    });

    it("applies coordinate fallback with single traffic buffer and marks low confidence", () => {
      const ctx = buildTravelLookupContext({
        attractions: [],
        attractionTravelTimes: [],
        zoneTravelTimes: [],
        intercityTravelTimes: [],
        trafficBufferPercent: 20,
      });

      const est = resolveLocalTravelTime(ctx, {
        fromZoneKey: "colaba",
        toZoneKey: "juhu",
        fromLat: 18.922,
        fromLon: 72.8347,
        toLat: 19.0988,
        toLon: 72.8264,
      });
      expect(est.source).toBe("coordinate_estimate");
      expect(est.confidence).toBe("low");
      expect(est.agencyVerificationRequired).toBe(true);
      expect(est.estimatedMinutes).toBeGreaterThan(20);
      expect(est.note).toContain("20% traffic buffer");
    });

    it("includes Pune-to-Mumbai intercity outbound and return blocks", () => {
      const res = evaluateLocalTourFeasibility(
        makeBaseInput({
          pickupCity: "Pune",
          pickupLocation: "Pune Station",
          dropCity: "Pune",
          dropLocation: "Pune Station",
          attractions: [makeAttraction(1, { estimatedVisitMinutes: 90 })],
          intercityTravelTimes: [
            {
              originCityKey: "pune",
              destinationKey: "mumbai",
              destinationEntryZoneKey: "",
              estimatedMinutes: 180,
              estimatedDistanceKm: 150,
              estimateSource: "admin_configured",
              verificationStatus: "agency_verified",
            },
          ],
        }),
      );
      const intercityBlocks = res.proposedDays[0]!.blocks.filter(
        (b) => b.category === "intercity_travel",
      );
      expect(intercityBlocks.length).toBe(2);
      expect(res.totalTravelMinutes).toBe(360);
    });
  });

  describe("Driver workload & constraints", () => {
    it("does not count sightseeing waiting as qualifying driver rest", () => {
      const summary = evaluateDayDriverWorkload({
        blocks: [
          {
            order: 1,
            category: "local_travel",
            title: "Drive 1",
            startTime: "08:00",
            endTime: "10:30",
            startMinute: 480,
            endMinute: 630,
            durationMinutes: 150,
            attractionId: null,
            fromZone: "a",
            toZone: "b",
            travelEstimateSource: "admin_configured",
            travelEstimateMissing: false,
            driverDrivingMinutes: 150,
            driverDutyMinutes: 150,
            isQualifyingDriverRest: false,
            notes: null,
          },
          {
            order: 2,
            category: "sightseeing",
            title: "Sightseeing Wait",
            startTime: "10:30",
            endTime: "12:00",
            startMinute: 630,
            endMinute: 720,
            durationMinutes: 90,
            attractionId: 1,
            fromZone: "b",
            toZone: "b",
            travelEstimateSource: null,
            travelEstimateMissing: false,
            driverDrivingMinutes: 0,
            driverDutyMinutes: 90,
            isQualifyingDriverRest: false,
            notes: null,
          },
          {
            order: 3,
            category: "local_travel",
            title: "Drive 2",
            startTime: "12:00",
            endTime: "14:00",
            startMinute: 720,
            endMinute: 840,
            durationMinutes: 120,
            attractionId: null,
            fromZone: "b",
            toZone: "c",
            travelEstimateSource: "admin_configured",
            travelEstimateMissing: false,
            driverDrivingMinutes: 120,
            driverDutyMinutes: 120,
            isQualifyingDriverRest: false,
            notes: null,
          },
        ],
        constraints: DEFAULT_LOCAL_TOUR_PLANNING_POLICY.driverConstraints,
      });

      expect(summary.qualifyingDriverRestMinutes).toBe(0);
      expect(summary.maxContinuousDrivingMinutes).toBe(270);
      expect(summary.withinContinuousDrivingLimit).toBe(false);
    });

    it("flags a single driving segment exceeding maxDrivingMinutes as infeasible even with multiple days", () => {
      const res = evaluateLocalTourFeasibility(
        makeBaseInput({
          pickupCity: "Nagpur",
          pickupLocation: "Nagpur",
          dropCity: "Nagpur",
          dropLocation: "Nagpur",
          attractions: [makeAttraction(1, { estimatedVisitMinutes: 60 })],
          intercityTravelTimes: [
            {
              originCityKey: "nagpur",
              destinationKey: "mumbai",
              destinationEntryZoneKey: "",
              estimatedMinutes: 600, // > 480 maxDrivingMinutes in a single leg!
              estimatedDistanceKm: 800,
              estimateSource: "admin_configured",
              verificationStatus: "agency_verified",
            },
          ],
        }),
      );
      expect(res.feasibilityStatus).toBe("infeasible");
    });

    it("enforces minimum overnight rest between consecutive days", () => {
      const attrs = [
        makeAttraction(1, { estimatedVisitMinutes: 200 }),
        makeAttraction(2, { estimatedVisitMinutes: 200 }),
        makeAttraction(3, { estimatedVisitMinutes: 200 }),
      ];
      const res = evaluateLocalTourFeasibility(
        makeBaseInput({
          attractions: attrs,
          preferredPickupTime: "14:00",
        }),
      );
      if (res.recommendedDays >= 2) {
        expect(
          res.proposedDays[1]!.constraintValidation
            .meetsOvernightRestRequirement,
        ).toBe(true);
      }
    });
  });

  describe("Attraction availability, fingerprint & integrity", () => {
    it("defers Monday-closed attraction to Tuesday (Day 2) instead of dropping it", () => {
      const attrs = [
        makeAttraction(1, {
          name: "Monday Closed Museum",
          estimatedVisitMinutes: 120,
          weeklyClosureDays: ["monday"],
        }),
        makeAttraction(2, {
          name: "Open Daily Fort",
          estimatedVisitMinutes: 180,
        }),
        makeAttraction(3, {
          name: "Open Daily Park",
          estimatedVisitMinutes: 180,
        }),
      ];
      const res = evaluateLocalTourFeasibility(
        makeBaseInput({
          attractions: attrs,
          travelDate: "2027-02-15", // Monday
        }),
      );
      expect(res.recommendedDays).toBe(2);
      expect(res.scheduledAttractionCount).toBe(3);
      expect(res.proposedDays[1]!.attractionIds).toContain(1);
    });

    it("emits verification warning when opening hours are unknown", () => {
      const res = evaluateLocalTourFeasibility(
        makeBaseInput({
          attractions: [makeAttraction(1, { openingHoursMode: "unknown" })],
        }),
      );
      expect(res.agencyVerificationRequired).toBe(true);
      expect(
        res.warnings.some((w) => w.code === "unknown_opening_hours"),
      ).toBe(true);
    });

    it("produces deterministic output, non-overlapping blocks, and sensitive fingerprints", () => {
      const inputA = makeBaseInput();
      const res1 = evaluateLocalTourFeasibility(inputA);
      const res2 = evaluateLocalTourFeasibility(inputA);
      expect(res1.itineraryFingerprint).toBe(res2.itineraryFingerprint);
      expect(res1.proposedDays).toEqual(res2.proposedDays);

      // Verify no overlapping blocks
      for (const d of res1.proposedDays) {
        for (let i = 1; i < d.blocks.length; i++) {
          expect(d.blocks[i]!.startMinute).toBeGreaterThanOrEqual(
            d.blocks[i - 1]!.endMinute,
          );
        }
      }

      // Material change -> different fingerprint
      const res3 = evaluateLocalTourFeasibility(
        makeBaseInput({ travelPace: "relaxed" }),
      );
      expect(res3.itineraryFingerprint).not.toBe(res1.itineraryFingerprint);
    });
  });

  describe("Section 16 Performance Benchmarks", () => {
    it("benchmarks 5, 10, 20, and 30 attractions cleanly", () => {
      const sizes = [5, 10, 20, 30];
      const timings: Record<number, number> = {};

      for (const n of sizes) {
        const attrs = Array.from({ length: n }, (_, i) =>
          makeAttraction(i + 1, {
            zone: `Zone ${(i % 4) + 1}`,
            zoneKey: `zone-${(i % 4) + 1}`,
            estimatedVisitMinutes: 45,
          }),
        );
        const res = evaluateLocalTourFeasibility(
          makeBaseInput({
            attractions: attrs,
            maxDurationDays: 10,
          }),
        );
        timings[n] = res.executionTimeMs;
        expect(res.executionTimeMs).toBeLessThan(600);
      }

      console.log("📊 [LT-C2 ENGINE BENCHMARK ms]", timings);
    });
  });
});
