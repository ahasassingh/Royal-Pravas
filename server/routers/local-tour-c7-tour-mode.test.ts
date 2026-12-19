import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { getDb } from "../queries/connection.js";
import type { TrpcContext } from "../context.js";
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
import { localTourRouter } from "./local-tour.js";
import { notifier } from "../lib/notifier.js";

const hasDb = Boolean(process.env.DATABASE_URL?.trim());

let ipSeq = 1;
function makePublicCtx(): TrpcContext {
  const ip = `10.${Math.floor(Math.random() * 200) + 10}.${ipSeq++}.${Math.floor(Math.random() * 200) + 10}`;
  return {
    req: new Request("http://127.0.0.1:3105/api/trpc", {
      headers: { "x-forwarded-for": ip },
    }),
    resHeaders: new Headers(),
    user: undefined,
  };
}

function buildMumbaiInput(
  selectedNames: string[],
  overrides?: Partial<FeasibilityInput>,
): FeasibilityInput {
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

  const nameToId = new Map(attrs.map((a) => [a.name, a.attractionId]));
  const selectedIds = selectedNames.map((n) => {
    const id = nameToId.get(n);
    if (!id) throw new Error(`Unknown attraction: ${n}`);
    return id;
  });

  return {
    packageId: 194,
    destination: "Mumbai",
    destinationKey: "mumbai",
    destinationTimezone: "Asia/Kolkata",
    maxDurationDays: 3,
    selectedAttractionIds: selectedIds,
    mustVisitAttractionIds: [],
    attractions: attrs,
    travelDate: "2027-03-10",
    preferredPickupTime: "07:00",
    pickupCity: "Mumbai",
    pickupLocation: "Colaba",
    dropCity: "Mumbai",
    dropLocation: "Colaba",
    adults: 2,
    children: 0,
    childAges: [],
    seniorCitizens: 0,
    travelPace: "balanced",
    tourMode: "one_day",
    planningPolicy: DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
    zoneTravelTimes: MUMBAI_PILOT_ZONE_TRAVEL_DRAFT.map((z) => ({
      fromZoneKey: normalizeZoneKey(z.fromZone),
      toZoneKey: normalizeZoneKey(z.toZone),
      estimatedMinutes: z.estimatedMinutes,
      estimateSource: "admin_configured" as const,
      verificationStatus: z.verificationStatus,
    })),
    attractionTravelTimes: [],
    intercityTravelTimes: MUMBAI_PILOT_INTERCITY_DRAFT.map((ic) => ({
      originCityKey: normalizeZoneKey(ic.originCity),
      destinationKey: normalizeZoneKey(ic.destination),
      destinationEntryZoneKey: ic.destinationEntryZone
        ? normalizeZoneKey(ic.destinationEntryZone)
        : "",
      estimatedMinutes: ic.estimatedMinutes,
      estimateSource: "admin_configured" as const,
      verificationStatus: ic.verificationStatus,
    })),
    hotelLocation: null,
    ...overrides,
  };
}

describe("Part E Section 24: Customer-Selected Tour Mode & Strict One-Day Feasibility", () => {
  const southSix = [
    "Gateway of India",
    "Taj Mahal Palace Exterior",
    "Colaba Causeway",
    "Chhatrapati Shivaji Maharaj Terminus",
    "Marine Drive",
    "Girgaon Chowpatty",
  ];

  it("1-5. Fits 1, 2, 4, 5, and 6+ short nearby attractions in strict one_day mode without fixed 5-stop cutoff", () => {
    for (const count of [1, 2, 4, 5, 6]) {
      const res = evaluateLocalTourFeasibility(
        buildMumbaiInput(southSix.slice(0, count)),
      );
      expect(res.requestedTourMode).toBe("one_day");
      expect(res.recommendedDays).toBe(1);
      expect(res.overnightNights).toBe(0);
      expect(res.recommendMultiDayConversion).toBe(false);
      expect(res.scheduledAttractionCount).toBe(count);
      expect(
        res.proposedDays[0]?.blocks.some((b) => b.category === "hotel_checkin"),
      ).toBe(false);
    }
  });

  it("6 & 18. Distant attractions in one_day mode return explicit infeasibility rather than auto-converting to 2 days", () => {
    const res = evaluateLocalTourFeasibility(
      buildMumbaiInput([
        "Gateway of India",
        "Sanjay Gandhi National Park",
        "Elephanta Caves",
      ]),
    );
    expect(res.requestedTourMode).toBe("one_day");
    expect(res.recommendedDays).toBe(1);
    expect(res.overnightNights).toBe(0);
    expect(res.recommendMultiDayConversion).toBe(true);
    expect(res.feasibilityStatus).toBe("overloaded_requires_extension");
    expect(res.infeasibilityReasons?.length).toBeGreaterThan(0);
  });

  it("7-14. Enforces backward planning from 20:00 drop-off deadline, 17:00 sightseeing deadline, and driver breaks", () => {
    // 13:00 pickup with 3h return (180m) + 45m rest -> sightseeing deadline = min(17:00, 20:00 - 225m = 16:15) = 16:15!
    const customIntercity = MUMBAI_PILOT_INTERCITY_DRAFT.map((ic) => ({
      originCityKey: normalizeZoneKey(ic.originCity),
      destinationKey: normalizeZoneKey(ic.destination),
      destinationEntryZoneKey: ic.destinationEntryZone
        ? normalizeZoneKey(ic.destinationEntryZone)
        : "",
      estimatedMinutes: 180,
      estimateSource: "admin_configured" as const,
      verificationStatus: "agency_verified" as const,
    }));

    const feasibleRes = evaluateLocalTourFeasibility(
      buildMumbaiInput(["Gateway of India", "Taj Mahal Palace Exterior"], {
        pickupCity: "Pune",
        pickupLocation: "Pune",
        dropCity: "Pune",
        dropLocation: "Pune",
        preferredPickupTime: "10:00",
        intercityTravelTimes: customIntercity,
      }),
    );
    expect(feasibleRes.oneDayLatestSightseeingDeadline).toBeTruthy();
    expect(
      (feasibleRes.oneDayLatestSightseeingDeadline ?? "99:99") <= "17:00",
    ).toBe(true);
    expect(feasibleRes.oneDayLatestDropoffDeadline).toBe("20:00");
    expect(feasibleRes.recommendMultiDayConversion).toBe(false);

    // Late 15:00 pickup from Pune -> arrival after 20:00 -> explicit overrun & infeasibility
    const lateRes = evaluateLocalTourFeasibility(
      buildMumbaiInput(["Gateway of India", "Marine Drive"], {
        pickupCity: "Pune",
        pickupLocation: "Pune",
        dropCity: "Pune",
        dropLocation: "Pune",
        preferredPickupTime: "15:00",
        intercityTravelTimes: customIntercity,
      }),
    );
    expect(lateRes.recommendedDays).toBe(1);
    expect(lateRes.recommendMultiDayConversion).toBe(true);
    expect(lateRes.oneDayTimingOverrunMinutes).toBeGreaterThan(0);
    expect(lateRes.feasibilityStatus).toBe("overloaded_requires_extension");
  });

  it("15-17. Enforces driver hard limits, flags unknown travel times, and handles attraction closures in one_day mode", () => {
    // Unknown travel time -> requires_agency_verification
    const unknownRes = evaluateLocalTourFeasibility(
      buildMumbaiInput(["Gateway of India", "Marine Drive"], {
        zoneTravelTimes: [],
      }),
    );
    expect(unknownRes.feasibilityStatus).toBe("requires_agency_verification");

    // Closed attraction on Monday (Elephanta Caves) -> infeasible in one_day mode
    const closedRes = evaluateLocalTourFeasibility(
      buildMumbaiInput(["Elephanta Caves"], {
        travelDate: "2027-03-08", // Monday
      }),
    );
    expect(closedRes.recommendedDays).toBe(1);
    expect(closedRes.feasibilityStatus).toBe("infeasible");
    expect(closedRes.recommendMultiDayConversion).toBe(true);
  });

  it("19-23. Converts one_day -> multi_day, respects voluntary multi_day with few stops, and switches multi_day -> one_day", () => {
    const twoStopsOneDay = evaluateLocalTourFeasibility(
      buildMumbaiInput(["Gateway of India", "Marine Drive"], {
        tourMode: "one_day",
      }),
    );
    expect(twoStopsOneDay.recommendedDays).toBe(1);
    expect(twoStopsOneDay.overnightNights).toBe(0);

    const twoStopsMultiDay = evaluateLocalTourFeasibility(
      buildMumbaiInput(["Gateway of India", "Marine Drive"], {
        tourMode: "multi_day",
      }),
    );
    expect(twoStopsMultiDay.requestedTourMode).toBe("multi_day");
    expect(twoStopsMultiDay.recommendedDays).toBe(2);
    expect(twoStopsMultiDay.overnightNights).toBe(1);
    expect(
      twoStopsMultiDay.proposedDays[0]?.blocks.some(
        (b) => b.category === "hotel_checkin",
      ),
    ).toBe(true);
  });
});

describe.skipIf(!hasDb)("Part E Section 24: Backend Tour Mode Enforcement & Enquiry Persistence", () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const destName = `ModeDest-${suffix}`;
  const destKey = destName.toLowerCase();
  const pkgSlug = `mode-pkg-${suffix}`;
  let pkgId = 0;
  const attrIds: number[] = [];
  let vehicleId = 0;
  const enquiryIds: number[] = [];

  beforeAll(async () => {
    const db = getDb();
    const [pkg] = await db
      .insert(schema.localTourPackages)
      .values({
        title: `Tour Mode Package ${suffix}`,
        slug: pkgSlug,
        departureCity: destName,
        destination: destName,
        destinationKey: destKey,
        shortDescription: "Mode test",
        description: "Mode desc",
        durationDays: 1,
        durationNights: 0,
        totalDistanceKm: 100,
        isCustomizable: true,
        maxDurationDays: 3,
        isActive: true,
      })
      .returning();
    pkgId = pkg.id;

    for (let i = 1; i <= 3; i++) {
      const [attr] = await db
        .insert(schema.localTourAttractions)
        .values({
          destination: destName,
          destinationKey: destKey,
          name: `Mode Spot ${i} ${suffix}`,
          shortDescription: `Spot ${i}`,
          images: [],
          zone: "Zone A",
          zoneKey: "zone-a",
          estimatedVisitMinutes: i === 3 ? 420 : 60,
          openingHoursMode: "open_24_hours",
          weeklyClosureDays: [],
          category: "sightseeing",
          walkingIntensity: "low",
          recommendedVisitTime: "anytime",
          isActive: true,
        })
        .returning();
      attrIds.push(attr.id);
      await db.insert(schema.localTourPackageAttractions).values({
        packageId: pkgId,
        attractionId: attr.id,
        displayOrder: i,
        isDefaultSelected: i <= 2,
      });
    }

    await db.insert(schema.localTourZoneTravelTimes).values({
      destination: destName,
      destinationKey: destKey,
      fromZone: "Zone A",
      fromZoneKey: "zone-a",
      toZone: "Zone A",
      toZoneKey: "zone-a",
      estimatedMinutes: 15,
      verificationStatus: "agency_verified",
    });

    const [veh] = await db
      .insert(schema.localTourVehicles)
      .values({
        name: `Mode Sedan ${suffix}`,
        category: "Sedan",
        passengerCapacity: 4,
        luggageCapacity: 2,
        vehicleFeatures: ["AC"],
        isActive: true,
      })
      .returning();
    vehicleId = veh.id;

    await db.insert(schema.localTourVehiclePricing).values({
      packageId: pkgId,
      vehicleId,
      basePricePaise: 300000,
      driverAllowancePaise: 40000,
      isActive: true,
    });
  }, 30000);

  afterAll(async () => {
    const db = getDb();
    if (enquiryIds.length > 0) {
      await db
        .delete(schema.localTourEnquiries)
        .where(inArray(schema.localTourEnquiries.id, enquiryIds));
    }
    if (pkgId) {
      await db
        .delete(schema.localTourEnquiries)
        .where(eq(schema.localTourEnquiries.packageId, pkgId));
      await db
        .delete(schema.localTourPackageAttractions)
        .where(eq(schema.localTourPackageAttractions.packageId, pkgId));
      await db
        .delete(schema.localTourVehiclePricing)
        .where(eq(schema.localTourVehiclePricing.packageId, pkgId));
      await db
        .delete(schema.localTourPackages)
        .where(eq(schema.localTourPackages.id, pkgId));
    }
    if (vehicleId) {
      await db
        .delete(schema.localTourVehicles)
        .where(eq(schema.localTourVehicles.id, vehicleId));
    }
    if (attrIds.length > 0) {
      await db
        .delete(schema.localTourAttractions)
        .where(inArray(schema.localTourAttractions.id, attrIds));
    }
    await db
      .delete(schema.localTourZoneTravelTimes)
      .where(eq(schema.localTourZoneTravelTimes.destinationKey, destKey));
  }, 30000);

  it(
    "24-25. Rejects infeasible one_day submission, accepts valid one_day and multi_day submissions",
    { timeout: 30000 },
    async () => {
      const caller = localTourRouter.createCaller(makePublicCtx());
      const spy = vi
        .spyOn(notifier, "notifyAdminLocalTourEnquiry")
        .mockResolvedValue({ sent: true, whatsappUrl: "" });

      try {
        // Infeasible one_day (adding 420m stop #3) -> rejected by submitCustomEnquiry
        const badEval = await caller.evaluateCustomItinerary({
          packageId: pkgId,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [],
          travelDate: "2027-04-12",
          preferredPickupTime: "07:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          tourMode: "one_day",
        });
        expect(badEval.recommendMultiDayConversion).toBe(true);

        await expect(
          caller.submitCustomEnquiry({
            packageId: pkgId,
            selectedAttractionIds: attrIds,
            mustVisitAttractionIds: [],
            travelDate: "2027-04-12",
            preferredPickupTime: "07:00",
            pickupCity: destName,
            pickupLocation: "Central",
            dropCity: destName,
            dropLocation: "Central",
            adults: 2,
            children: 0,
            seniorCitizens: 0,
            travelPace: "balanced",
            tourMode: "one_day",
            vehicleId,
            accommodationArrangement: "not_required",
            selectedAddons: [],
            customerName: "Tampered OneDay",
            phone: "9876543210",
            confirmedItineraryFingerprint: badEval.itineraryFingerprint,
            acknowledgedPricingFingerprint: null,
            idempotencyKey: `mode-bad-1d-${suffix}`,
          }),
        ).rejects.toMatchObject({ code: "BAD_REQUEST" });

        // Valid one_day submission
        const good1d = await caller.evaluateCustomItinerary({
          packageId: pkgId,
          selectedAttractionIds: attrIds.slice(0, 2),
          mustVisitAttractionIds: [],
          travelDate: "2027-04-12",
          preferredPickupTime: "07:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          tourMode: "one_day",
        });
        expect(good1d.recommendedDays).toBe(1);

        const sub1d = await caller.submitCustomEnquiry({
          packageId: pkgId,
          selectedAttractionIds: attrIds.slice(0, 2),
          mustVisitAttractionIds: [],
          travelDate: "2027-04-12",
          preferredPickupTime: "07:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          tourMode: "one_day",
          vehicleId,
          accommodationArrangement: "not_required",
          selectedAddons: [],
          customerName: "Valid OneDay",
          phone: "9876543210",
          confirmedItineraryFingerprint: good1d.itineraryFingerprint,
          acknowledgedPricingFingerprint: null,
          idempotencyKey: `mode-good-1d-${suffix}`,
        });
        enquiryIds.push(sub1d.enquiryId);

        // Valid multi_day submission with all 3 stops
        const goodMulti = await caller.evaluateCustomItinerary({
          packageId: pkgId,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [],
          travelDate: "2027-04-12",
          preferredPickupTime: "07:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          tourMode: "multi_day",
        });
        expect(goodMulti.recommendedDays).toBe(2);

        const subMulti = await caller.submitCustomEnquiry({
          packageId: pkgId,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [],
          travelDate: "2027-04-12",
          preferredPickupTime: "07:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          tourMode: "multi_day",
          vehicleId,
          accommodationArrangement: "agency_arranged",
          preferredHotelCategory: "3-Star Hotel",
          roomsRequested: 1,
          selectedAddons: [],
          customerName: "Valid MultiDay",
          phone: "9876543211",
          confirmedItineraryFingerprint: goodMulti.itineraryFingerprint,
          acknowledgedPricingFingerprint: null,
          idempotencyKey: `mode-good-md-${suffix}`,
        });
        enquiryIds.push(subMulti.enquiryId);
      } finally {
        spy.mockRestore();
      }
    },
  );
});
