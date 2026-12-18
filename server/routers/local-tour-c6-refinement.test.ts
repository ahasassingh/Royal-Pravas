import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { getDb } from "../queries/connection.js";
import type { TrpcContext } from "../context.js";
import {
  DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  evaluateCustomItineraryInputSchema,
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

function makeAdminCtx(): TrpcContext {
  return {
    req: new Request("http://127.0.0.1:3105/api/trpc", {
      headers: { "x-forwarded-for": "127.0.0.1" },
    }),
    resHeaders: new Headers(),
    user: {
      id: 1,
      unionId: "c6-admin",
      name: "C6 Admin",
      email: "c6-admin@royalpravas.in",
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

function buildPilotFeasibilityInput(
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
    if (!id) throw new Error(`Unknown pilot attraction: ${n}`);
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

describe("Part B: Refined Scheduling, Clustering & Sample Itineraries", () => {
  it("fits 1, 2, 3, 4, 5 nearby attractions into 1 day and 6+ short attractions when feasible", () => {
    const southFive = [
      "Gateway of India",
      "Taj Mahal Palace Exterior",
      "Colaba Causeway",
      "Chhatrapati Shivaji Maharaj Terminus",
      "Marine Drive",
    ];
    for (let k = 1; k <= 5; k++) {
      const res = evaluateLocalTourFeasibility(
        buildPilotFeasibilityInput(southFive.slice(0, k)),
      );
      expect(res.recommendedDays).toBe(1);
      expect(res.overnightNights).toBe(0);
    }

    const southSix = [...southFive, "Girgaon Chowpatty"];
    const resSixDefault = evaluateLocalTourFeasibility(
      buildPilotFeasibilityInput(southSix),
    );
    expect(resSixDefault.recommendedDays).toBe(2);
    expect(resSixDefault.scheduledAttractionCount).toBe(6);

    const resSixCustomThreshold = evaluateLocalTourFeasibility(
      buildPilotFeasibilityInput(southSix, {
        planningPolicy: {
          ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
          standardOneDayAttractionThreshold: 6,
        },
      }),
    );
    expect(resSixCustomThreshold.recommendedDays).toBe(1);
    expect(resSixCustomThreshold.scheduledAttractionCount).toBe(6);
  });

  it("fits Pune pickup + 2 nearby South Mumbai attractions in 1 day without premature 2-day split", () => {
    const res = evaluateLocalTourFeasibility(
      buildPilotFeasibilityInput(
        ["Gateway of India", "Taj Mahal Palace Exterior"],
        {
          pickupCity: "Pune",
          pickupLocation: "Pune Station",
          dropCity: "Pune",
          dropLocation: "Pune Station",
        },
      ),
    );
    expect(res.recommendedDays).toBe(1);
    expect(res.overnightNights).toBe(0);
    expect(res.proposedDays[0]?.intercityTravelMinutes).toBeGreaterThan(300);
    expect(res.proposedDays[0]?.localWorkloadMinutes).toBeLessThanOrEqual(480);
  });

  it("generates and prints all 8 sample itineraries + 5..30 attraction benchmarks", () => {
    const samples: Array<{ label: string; input: FeasibilityInput }> = [
      {
        label: "1. Two nearby attractions (Mumbai)",
        input: buildPilotFeasibilityInput([
          "Gateway of India",
          "Taj Mahal Palace Exterior",
        ]),
      },
      {
        label: "2. Five nearby attractions (Mumbai)",
        input: buildPilotFeasibilityInput([
          "Gateway of India",
          "Taj Mahal Palace Exterior",
          "Colaba Causeway",
          "Chhatrapati Shivaji Maharaj Terminus",
          "Marine Drive",
        ]),
      },
      {
        label: "3. Six closely grouped attractions (Mumbai)",
        input: buildPilotFeasibilityInput([
          "Gateway of India",
          "Taj Mahal Palace Exterior",
          "Colaba Causeway",
          "Chhatrapati Shivaji Maharaj Terminus",
          "Marine Drive",
          "Girgaon Chowpatty",
        ]),
      },
      {
        label: "4. Five geographically distant attractions",
        input: buildPilotFeasibilityInput([
          "Gateway of India",
          "Sanjay Gandhi National Park",
          "Kanheri Caves",
          "Juhu Beach",
          "Elephanta Caves",
        ]),
      },
      {
        label: "5. Eight mixed-location attractions",
        input: buildPilotFeasibilityInput([
          "Gateway of India",
          "Marine Drive",
          "Siddhivinayak Temple",
          "Haji Ali Dargah",
          "Bandra Bandstand",
          "Mahalaxmi Temple",
          "Juhu Beach",
          "Mount Mary Basilica",
        ]),
      },
      {
        label: "6. Twelve attractions across multiple days",
        input: buildPilotFeasibilityInput(
          MUMBAI_PILOT_ATTRACTIONS_DRAFT.slice(0, 12).map((a) => a.name),
        ),
      },
      {
        label: "7. Pune pickup & Pune return (1-day)",
        input: buildPilotFeasibilityInput(
          ["Gateway of India", "Taj Mahal Palace Exterior"],
          {
            pickupCity: "Pune",
            pickupLocation: "Pune Station",
            dropCity: "Pune",
            dropLocation: "Pune Station",
          },
        ),
      },
      {
        label: "8. Pune pickup with overnight Mumbai stay",
        input: buildPilotFeasibilityInput(
          [
            "Gateway of India",
            "Marine Drive",
            "Siddhivinayak Temple",
            "Haji Ali Dargah",
            "Bandra Bandstand",
            "Juhu Beach",
          ],
          {
            pickupCity: "Pune",
            pickupLocation: "Pune Station",
            dropCity: "Pune",
            dropLocation: "Pune Station",
          },
        ),
      },
    ];

    const summary = samples.map(({ label, input }) => {
      const res = evaluateLocalTourFeasibility(input);
      return {
        label,
        recommendedDays: res.recommendedDays,
        overnightNights: res.overnightNights,
        reasons: res.reasonsForAdditionalDays,
        days: res.proposedDays.map((d) => ({
          day: d.dayNumber,
          stops: d.attractionCount,
          visitMins: d.visitMinutes,
          localTravelMins: d.localTravelMinutes,
          intercityMins: d.intercityTravelMinutes,
          breakMins: d.breakMinutes,
          start: d.startTime,
          end: d.endTime,
        })),
      };
    });
    console.log("C6_SAMPLE_ITINERARIES:", JSON.stringify(summary));
    expect(summary).toHaveLength(8);

    // Benchmark 5, 10, 17, 20, 30 attractions
    const bench: Record<number, number> = {};
    for (const n of [5, 10, 17, 20, 30]) {
      const attrs = Array.from({ length: n }, (_, i) => ({
        attractionId: i + 1,
        name: `Bench Spot ${i + 1}`,
        destination: "Mumbai",
        destinationKey: "mumbai",
        zone: i % 2 === 0 ? "South Mumbai" : "Central Mumbai",
        zoneKey: i % 2 === 0 ? "south mumbai" : "central mumbai",
        latitude: null,
        longitude: null,
        estimatedVisitMinutes: 40,
        visitDurationOverrideMinutes: null,
        displayOrder: i,
        openingHoursMode: "open_24_hours" as const,
        openingTime: null,
        closingTime: null,
        weeklyClosureDays: [],
        recommendedVisitTime: "anytime" as const,
        walkingIntensity: "low" as const,
        indicativeEntryFeePaise: null,
        transportMode: "road" as const,
        isActive: true,
        revisionToken: "b1",
      }));
      const res = evaluateLocalTourFeasibility({
        ...buildPilotFeasibilityInput(["Gateway of India"]),
        selectedAttractionIds: attrs.map((a) => a.attractionId),
        attractions: attrs,
        maxDurationDays: 6,
      });
      bench[n] = Math.round(res.executionTimeMs * 100) / 100;
      expect(res.executionTimeMs).toBeLessThan(500);
    }
    console.log("C6_SCHEDULER_BENCHMARK_MS:", JSON.stringify(bench));
  });
});

describe("Part A: Traveller Classification Validation", () => {
  it("accepts child ages 0 and 9 and rejects age 10 in children category", () => {
    const base = {
      packageId: 194,
      selectedAttractionIds: [1],
      mustVisitAttractionIds: [],
      travelDate: "2027-03-10",
      preferredPickupTime: "07:00",
      pickupCity: "Pune",
      pickupLocation: "Pune",
      dropCity: "Pune",
      dropLocation: "Pune",
      adults: 2,
      children: 2,
      seniorCitizens: 1,
      travelPace: "balanced" as const,
    };

    expect(
      evaluateCustomItineraryInputSchema.safeParse({
        ...base,
        childAges: [0, 9],
      }).success,
    ).toBe(true);

    const invalid = evaluateCustomItineraryInputSchema.safeParse({
      ...base,
      childAges: [0, 10],
    });
    expect(invalid.success).toBe(false);
  });
});

describe.skipIf(!hasDb)("Part C: Pricing Visibility Feature Flag & Sanitization", () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const destName = `VisDest-${suffix}`;
  const destKey = destName.toLowerCase();
  const pkgSlug = `vis-pkg-${suffix}`;
  let pkgId = 0;
  let attrId = 0;
  let vehicleId = 0;
  const enquiryIds: number[] = [];

  beforeAll(async () => {
    const db = getDb();
    const [pkg] = await db
      .insert(schema.localTourPackages)
      .values({
        title: `Visibility Tour ${suffix}`,
        slug: pkgSlug,
        departureCity: destName,
        destination: destName,
        destinationKey: destKey,
        shortDescription: "Visibility test",
        description: "Visibility desc",
        durationDays: 1,
        durationNights: 0,
        totalDistanceKm: 90,
        isCustomizable: true,
        maxDurationDays: 3,
        isActive: true,
      })
      .returning();
    pkgId = pkg.id;

    const [attr] = await db
      .insert(schema.localTourAttractions)
      .values({
        destination: destName,
        destinationKey: destKey,
        name: `Vis Spot ${suffix}`,
        shortDescription: "Spot",
        images: [],
        zone: "Zone A",
        zoneKey: "zone-a",
        estimatedVisitMinutes: 60,
        openingHoursMode: "open_24_hours",
        weeklyClosureDays: [],
        indicativeEntryFeePaise: 25000,
        category: "sightseeing",
        walkingIntensity: "low",
        recommendedVisitTime: "anytime",
        isActive: true,
      })
      .returning();
    attrId = attr.id;

    await db.insert(schema.localTourPackageAttractions).values({
      packageId: pkgId,
      attractionId: attrId,
      displayOrder: 1,
      isDefaultSelected: true,
    });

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
        name: `Vis Sedan ${suffix}`,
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
      basePricePaise: 450000,
      driverAllowancePaise: 50000,
      isActive: true,
    });
  }, 30000);

  afterAll(async () => {
    delete process.env.LOCAL_TOUR_CUSTOMER_PRICING_ENABLED;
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
    if (attrId) {
      await db
        .delete(schema.localTourAttractions)
        .where(eq(schema.localTourAttractions.id, attrId));
    }
    await db
      .delete(schema.localTourZoneTravelTimes)
      .where(eq(schema.localTourZoneTravelTimes.destinationKey, destKey));
  }, 30000);

  it(
    "hides monetary values in public APIs when disabled while preserving internal snapshots and admin visibility",
    { timeout: 30000 },
    async () => {
      const pubCaller = localTourRouter.createCaller(makePublicCtx());
      const adminCaller = localTourRouter.createCaller(makeAdminCtx());
      const spy = vi
        .spyOn(notifier, "notifyAdminLocalTourEnquiry")
        .mockResolvedValue({ sent: true, whatsappUrl: "" });

      try {
        // Mode 1: Pricing disabled (default)
        delete process.env.LOCAL_TOUR_CUSTOMER_PRICING_ENABLED;
        const pkgHidden = await pubCaller.getBySlug({ slug: pkgSlug });
        expect(pkgHidden.customerPricingEnabled).toBe(false);
        expect(pkgHidden.vehicles[0]?.basePricePaise).toBe(0);
        expect(pkgHidden.customizableAttractions[0]?.indicativeEntryFeePaise).toBeNull();

        const priceHidden = await pubCaller.calculateCustomPrice({
          packageId: pkgId,
          selectedAttractionIds: [attrId],
          mustVisitAttractionIds: [],
          travelDate: "2027-04-01",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 1,
          childAges: [7],
          seniorCitizens: 0,
          travelPace: "balanced",
          vehicleId,
          accommodationArrangement: "not_required",
          selectedAddons: [],
        });
        expect(priceHidden.customerPricingHidden).toBe(true);
        expect(priceHidden.vehicleChargePaise).toBeNull();
        expect(priceHidden.knownSubtotalPaise).toBe(0);
        expect(priceHidden.lineItems).toHaveLength(0);

        const evalRes = await pubCaller.evaluateCustomItinerary({
          packageId: pkgId,
          selectedAttractionIds: [attrId],
          mustVisitAttractionIds: [],
          travelDate: "2027-04-01",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 1,
          childAges: [7],
          seniorCitizens: 0,
          travelPace: "balanced",
        });

        const submitted = await pubCaller.submitCustomEnquiry({
          packageId: pkgId,
          selectedAttractionIds: [attrId],
          mustVisitAttractionIds: [],
          travelDate: "2027-04-01",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 1,
          childAges: [7],
          seniorCitizens: 0,
          travelPace: "balanced",
          vehicleId,
          accommodationArrangement: "not_required",
          selectedAddons: [],
          customerName: "Hidden Pricing Guest",
          phone: "9876543210",
          confirmedItineraryFingerprint: evalRes.itineraryFingerprint,
          acknowledgedPricingFingerprint: null,
          idempotencyKey: `vis-hidden-${suffix}`,
        });
        enquiryIds.push(submitted.enquiryId);
        expect(submitted.indicativePricePaise).toBeNull();
        expect(submitted.pricingFingerprint).toBeNull();

        // Admin still sees full internal pricing & no false customer pricing acceptance
        const adminView = await adminCaller.admin.getEnquiry({
          id: submitted.enquiryId,
        });
        expect(
          (adminView.customPricingSnapshot as { knownSubtotalPaise?: number } | null)
            ?.knownSubtotalPaise,
        ).toBeGreaterThan(0);
        expect(adminView.acknowledgedPricingFingerprint).toBeNull();

        // Mode 2: Pricing enabled
        process.env.LOCAL_TOUR_CUSTOMER_PRICING_ENABLED = "true";
        const pkgVisible = await pubCaller.getBySlug({ slug: pkgSlug });
        expect(pkgVisible.customerPricingEnabled).toBe(true);
        expect(pkgVisible.vehicles[0]?.basePricePaise).toBe(450000);

        const priceVisible = await pubCaller.calculateCustomPrice({
          packageId: pkgId,
          selectedAttractionIds: [attrId],
          mustVisitAttractionIds: [],
          travelDate: "2027-04-01",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Central",
          dropCity: destName,
          dropLocation: "Central",
          adults: 2,
          children: 1,
          childAges: [7],
          seniorCitizens: 0,
          travelPace: "balanced",
          vehicleId,
          accommodationArrangement: "not_required",
          selectedAddons: [],
        });
        expect(priceVisible.customerPricingHidden).toBeUndefined();
        expect(priceVisible.vehicleChargePaise).toBe(450000);
        expect(priceVisible.knownSubtotalPaise).toBeGreaterThan(450000);
      } finally {
        delete process.env.LOCAL_TOUR_CUSTOMER_PRICING_ENABLED;
        spy.mockRestore();
      }
    },
  );
});
