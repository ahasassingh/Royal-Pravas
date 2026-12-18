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

function buildMumbaiFeasibilityInput(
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

describe("Final Duration Recommendation, 5-Attraction Threshold & Optional 2-Day Upgrade", () => {
  const southFive = [
    "Gateway of India",
    "Taj Mahal Palace Exterior",
    "Colaba Causeway",
    "Chhatrapati Shivaji Maharaj Terminus",
    "Marine Drive",
  ];
  const southSix = [...southFive, "Girgaon Chowpatty"];

  it("1-3. Defaults 2, 4, and 5 nearby attractions to 1 day with full return journey and no hotel check-in", () => {
    for (const count of [2, 4, 5]) {
      const res = evaluateLocalTourFeasibility(
        buildMumbaiFeasibilityInput(southFive.slice(0, count)),
      );
      expect(res.recommendedDays).toBe(1);
      expect(res.overnightNights).toBe(0);
      expect(res.autoRecommendedDays).toBe(1);
      expect(res.canUpgradeToTwoDays).toBe(true);
      expect(res.exceedsOneDayAttractionThreshold).toBe(false);
      expect(
        res.proposedDays[0]?.blocks.some((b) => b.category === "hotel_checkin"),
      ).toBe(false);
      expect(
        res.proposedDays[0]?.blocks.some((b) => b.category === "drop_off"),
      ).toBe(true);
    }
  });

  it("4 & 8. Selecting a 6th attraction automatically recommends 2 Days / 1 Night, and removing it restores 1 Day", () => {
    const sixRes = evaluateLocalTourFeasibility(
      buildMumbaiFeasibilityInput(southSix),
    );
    expect(sixRes.recommendedDays).toBe(2);
    expect(sixRes.overnightNights).toBe(1);
    expect(sixRes.exceedsOneDayAttractionThreshold).toBe(true);
    expect(sixRes.overnightSelectionReason).toBe("attraction_threshold");
    expect(sixRes.canUpgradeToTwoDays).toBe(false);

    const fiveRes = evaluateLocalTourFeasibility(
      buildMumbaiFeasibilityInput(southFive),
    );
    expect(fiveRes.recommendedDays).toBe(1);
    expect(fiveRes.overnightNights).toBe(0);
    expect(fiveRes.exceedsOneDayAttractionThreshold).toBe(false);
  });

  it("6, 7 & 9. Voluntary 2-day upgrade regenerates a 2-day overnight itinerary, preserves preference across changes, and allows switching back", () => {
    const upgraded = evaluateLocalTourFeasibility(
      buildMumbaiFeasibilityInput(southFive.slice(0, 2), {
        preferOvernightStay: true,
      }),
    );
    expect(upgraded.recommendedDays).toBe(2);
    expect(upgraded.overnightNights).toBe(1);
    expect(upgraded.overnightSelectionReason).toBe("voluntary");
    expect(upgraded.proposedDays[0]?.attractionCount).toBe(1);
    expect(upgraded.proposedDays[1]?.attractionCount).toBe(1);
    expect(
      upgraded.proposedDays[0]?.blocks.some(
        (b) => b.category === "hotel_checkin",
      ),
    ).toBe(true);

    // Changing from 2 to 4 attractions preserves voluntary overnight stay
    const upgradedFour = evaluateLocalTourFeasibility(
      buildMumbaiFeasibilityInput(southFive.slice(0, 4), {
        preferOvernightStay: true,
      }),
    );
    expect(upgradedFour.recommendedDays).toBe(2);
    expect(upgradedFour.overnightSelectionReason).toBe("voluntary");

    // Switching back to 1-day restores 1 Day / 0 Nights
    const switchedBack = evaluateLocalTourFeasibility(
      buildMumbaiFeasibilityInput(southFive.slice(0, 4), {
        preferOvernightStay: false,
      }),
    );
    expect(switchedBack.recommendedDays).toBe(1);
    expect(switchedBack.overnightNights).toBe(0);
  });

  it("10 & 14. Long-distance attractions still require multiple days when < 6, and driver hard limits remain enforced", () => {
    const distantRes = evaluateLocalTourFeasibility(
      buildMumbaiFeasibilityInput([
        "Gateway of India",
        "Sanjay Gandhi National Park",
        "Kanheri Caves",
        "Elephanta Caves",
      ]),
    );
    expect(distantRes.recommendedDays).toBeGreaterThanOrEqual(2);
    expect(distantRes.overnightSelectionReason).toBe("operational_constraint");
    for (const d of distantRes.proposedDays) {
      expect(d.driverDutyMinutes).toBeLessThanOrEqual(660);
      expect(d.driverDrivingMinutes).toBeLessThanOrEqual(480);
    }

    // Pune -> 4 Mumbai stops -> Pune (805m total elapsed) exceeds maxDriverDutyMinutes (660m)
    // so the engine honestly recommends 2D/1N rather than silently relaxing 660m duty limit.
    const puneFour = evaluateLocalTourFeasibility(
      buildMumbaiFeasibilityInput(
        [
          "Gateway of India",
          "Marine Drive",
          "Siddhivinayak Temple",
          "Haji Ali Dargah",
        ],
        {
          pickupCity: "Pune",
          pickupLocation: "Pune Station",
          dropCity: "Pune",
          dropLocation: "Pune Station",
        },
      ),
    );
    expect(puneFour.recommendedDays).toBe(2);
    for (const d of puneFour.proposedDays) {
      expect(d.driverDutyMinutes).toBeLessThanOrEqual(660);
    }
  });
});

describe.skipIf(!hasDb)("1-Day & Voluntary 2-Day Enquiry Submission with Hidden Pricing", () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const destName = `DurDest-${suffix}`;
  const destKey = destName.toLowerCase();
  const pkgSlug = `dur-pkg-${suffix}`;
  let pkgId = 0;
  const attrIds: number[] = [];
  let vehicleId = 0;
  const enquiryIds: number[] = [];

  beforeAll(async () => {
    const db = getDb();
    const [pkg] = await db
      .insert(schema.localTourPackages)
      .values({
        title: `Duration Upgrade Tour ${suffix}`,
        slug: pkgSlug,
        departureCity: destName,
        destination: destName,
        destinationKey: destKey,
        shortDescription: "Duration upgrade test",
        description: "Desc",
        durationDays: 1,
        durationNights: 0,
        totalDistanceKm: 100,
        isCustomizable: true,
        maxDurationDays: 3,
        isActive: true,
      })
      .returning();
    pkgId = pkg.id;

    for (let i = 1; i <= 2; i++) {
      const [attr] = await db
        .insert(schema.localTourAttractions)
        .values({
          destination: destName,
          destinationKey: destKey,
          name: `Dur Spot ${i} ${suffix}`,
          shortDescription: `Spot ${i}`,
          images: [],
          zone: "Zone A",
          zoneKey: "zone-a",
          estimatedVisitMinutes: 60,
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
        isDefaultSelected: true,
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
        name: `Dur Sedan ${suffix}`,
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
    "submits both 1-day and voluntary 2-day enquiries cleanly with pricing hidden",
    { timeout: 30000 },
    async () => {
      const caller = localTourRouter.createCaller(makePublicCtx());
      const spy = vi
        .spyOn(notifier, "notifyAdminLocalTourEnquiry")
        .mockResolvedValue({ sent: true, whatsappUrl: "" });

      try {
        // 1-day enquiry
        const eval1 = await caller.evaluateCustomItinerary({
          packageId: pkgId,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [],
          travelDate: "2027-04-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          preferOvernightStay: false,
        });
        expect(eval1.recommendedDays).toBe(1);

        const sub1 = await caller.submitCustomEnquiry({
          packageId: pkgId,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [],
          travelDate: "2027-04-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          preferOvernightStay: false,
          vehicleId,
          accommodationArrangement: "not_required",
          selectedAddons: [],
          customerName: "One Day Guest",
          phone: "9876543210",
          confirmedItineraryFingerprint: eval1.itineraryFingerprint,
          acknowledgedPricingFingerprint: null,
          idempotencyKey: `dur-1d-${suffix}`,
        });
        enquiryIds.push(sub1.enquiryId);
        expect(sub1.indicativePricePaise).toBeNull();

        // Voluntary 2-day enquiry
        const eval2 = await caller.evaluateCustomItinerary({
          packageId: pkgId,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [],
          travelDate: "2027-04-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          preferOvernightStay: true,
        });
        expect(eval2.recommendedDays).toBe(2);
        expect(eval2.overnightNights).toBe(1);

        const sub2 = await caller.submitCustomEnquiry({
          packageId: pkgId,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [],
          travelDate: "2027-04-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          preferOvernightStay: true,
          vehicleId,
          accommodationArrangement: "agency_arranged",
          preferredHotelCategory: "3-Star Hotel",
          roomsRequested: 1,
          selectedAddons: [],
          customerName: "Two Day Guest",
          phone: "9876543211",
          confirmedItineraryFingerprint: eval2.itineraryFingerprint,
          acknowledgedPricingFingerprint: null,
          idempotencyKey: `dur-2d-${suffix}`,
        });
        enquiryIds.push(sub2.enquiryId);
        expect(sub2.indicativePricePaise).toBeNull();
      } finally {
        spy.mockRestore();
      }
    },
  );
});
