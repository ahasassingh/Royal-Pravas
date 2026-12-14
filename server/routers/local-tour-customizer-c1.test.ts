import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { getDb } from "../queries/connection.js";
import type { TrpcContext } from "../context.js";
import { localTourRouter } from "./local-tour.js";
import {
  DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  computeCustomItineraryFingerprint,
  createAttractionSchema,
  localTourPlanningPolicySchema,
  mergeWithDefaultPlanningPolicy,
  normalizeDestinationKey,
  normalizeZoneKey,
  upsertZoneTravelTimeSchema,
} from "../../contracts/local-tour-customizer.js";

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

function makeCtx(overrides?: Partial<TrpcContext["user"]> | null): TrpcContext {
  return {
    req: {} as Request,
    resHeaders: new Headers(),
    user:
      overrides === null
        ? undefined
        : {
            id: 1,
            unionId: "test-lt-c1-admin",
            name: "LT C1 Admin",
            email: "lt-c1-admin@royalpravas.example",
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
            ...overrides,
          },
  };
}

describe("Phase LT-C1 Contracts & Validation", () => {
  it("normalizes destination and zone keys deterministically", () => {
    expect(normalizeDestinationKey("  Mumbai  Darshan ")).toBe("mumbai-darshan");
    expect(normalizeDestinationKey("PUNE")).toBe("pune");
    expect(normalizeZoneKey("South  Mumbai / Colaba")).toBe("south-mumbai-colaba");
  });

  it("rejects invalid attraction coordinates, durations, entry fees, and opening hours", () => {
    const baseValid = {
      name: "Gateway of India",
      shortDescription: "Historic waterfront arch monument.",
      images: ["https://cdn.example.com/gateway.jpg"],
      destination: "Mumbai",
      zone: "Colaba",
      latitude: 18.922,
      longitude: 72.8347,
      estimatedVisitMinutes: 45,
      openingHoursMode: "open_24_hours" as const,
      weeklyClosureDays: [],
      indicativeEntryFeePaise: 0,
      category: "heritage" as const,
      walkingIntensity: "low" as const,
      recommendedVisitTime: "morning" as const,
      isActive: true,
    };

    expect(createAttractionSchema.safeParse(baseValid).success).toBe(true);

    // Invalid latitude / longitude
    expect(
      createAttractionSchema.safeParse({ ...baseValid, latitude: 95 }).success,
    ).toBe(false);
    expect(
      createAttractionSchema.safeParse({ ...baseValid, longitude: -181 }).success,
    ).toBe(false);

    // Non-positive visit duration
    expect(
      createAttractionSchema.safeParse({
        ...baseValid,
        estimatedVisitMinutes: 0,
      }).success,
    ).toBe(false);

    // Negative entry fee
    expect(
      createAttractionSchema.safeParse({
        ...baseValid,
        indicativeEntryFeePaise: -100,
      }).success,
    ).toBe(false);

    // Fixed hours require valid HH:MM and closingTime > openingTime
    expect(
      createAttractionSchema.safeParse({
        ...baseValid,
        openingHoursMode: "fixed_hours",
        openingTime: "09:00",
        closingTime: "18:00",
      }).success,
    ).toBe(true);

    expect(
      createAttractionSchema.safeParse({
        ...baseValid,
        openingHoursMode: "fixed_hours",
        openingTime: "18:00",
        closingTime: "09:00",
      }).success,
    ).toBe(false);

    expect(
      createAttractionSchema.safeParse({
        ...baseValid,
        openingHoursMode: "fixed_hours",
        openingTime: "9am",
        closingTime: "5pm",
      }).success,
    ).toBe(false);

    // Unknown opening hours must remain distinct from open_24_hours
    const unknownParsed = createAttractionSchema.parse({
      ...baseValid,
      openingHoursMode: "unknown",
    });
    expect(unknownParsed.openingHoursMode).toBe("unknown");
  });

  it("enforces planning policy relationships and driver constraint bounds", () => {
    expect(DEFAULT_LOCAL_TOUR_PLANNING_POLICY.comfortableDailyMinutes).toBe(480);
    expect(DEFAULT_LOCAL_TOUR_PLANNING_POLICY.maxDailyMinutes).toBe(600);
    expect(DEFAULT_LOCAL_TOUR_PLANNING_POLICY.recommendedAttractionsPerDay).toBe(5);
    expect(DEFAULT_LOCAL_TOUR_PLANNING_POLICY.maxAttractionsPerDay).toBe(6);

    // comfortableDailyMinutes > maxDailyMinutes rejected
    expect(
      localTourPlanningPolicySchema.safeParse({
        ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
        comfortableDailyMinutes: 650,
        maxDailyMinutes: 600,
      }).success,
    ).toBe(false);

    // recommendedAttractionsPerDay > maxAttractionsPerDay rejected
    expect(
      localTourPlanningPolicySchema.safeParse({
        ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
        recommendedAttractionsPerDay: 7,
        maxAttractionsPerDay: 6,
      }).success,
    ).toBe(false);

    // maxDrivingMinutes > maxDutyMinutes rejected
    expect(
      localTourPlanningPolicySchema.safeParse({
        ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
        driverConstraints: {
          ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY.driverConstraints,
          maxDutyMinutes: 500,
          maxDrivingMinutes: 550,
        },
      }).success,
    ).toBe(false);

    const merged = mergeWithDefaultPlanningPolicy({ comfortableDailyMinutes: 450 });
    expect(merged.comfortableDailyMinutes).toBe(450);
    expect(merged.maxDailyMinutes).toBe(600);
  });

  it("validates directional travel times and deterministic itinerary fingerprints", () => {
    expect(
      upsertZoneTravelTimeSchema.safeParse({
        destination: "Mumbai",
        fromZone: "Colaba",
        toZone: "Colaba",
        estimatedMinutes: 10,
      }).success,
    ).toBe(true);

    expect(
      upsertZoneTravelTimeSchema.safeParse({
        destination: "Mumbai",
        fromZone: "Colaba",
        toZone: "Bandra",
        estimatedMinutes: -5,
      }).success,
    ).toBe(false);

    const fp1 = computeCustomItineraryFingerprint({
      packageId: 10,
      selectedAttractionIds: [5, 2, 9],
      mustVisitAttractionIds: [5],
      travelDate: "2026-12-20",
      travelPace: "balanced",
      pickupLocation: "Pune",
      dropLocation: "Pune",
      adults: 2,
      children: 0,
      recommendedDays: 1,
    });
    const fp2 = computeCustomItineraryFingerprint({
      packageId: 10,
      selectedAttractionIds: [9, 5, 2],
      mustVisitAttractionIds: [5],
      travelDate: "2026-12-20",
      travelPace: "balanced",
      pickupLocation: "Pune",
      dropLocation: "Pune",
      adults: 2,
      children: 0,
      recommendedDays: 1,
    });
    expect(fp1).toBe(fp2);
    expect(fp1.startsWith("rev_")).toBe(true);
  });

  it("enforces localToursAdminQuery authorization on LT-C1 procedures", async () => {
    const unauthCaller = localTourRouter.createCaller(makeCtx(null));
    await expect(unauthCaller.admin.listAttractions()).rejects.toThrow();

    const regularUserCaller = localTourRouter.createCaller(
      makeCtx({ role: "user", isMasterAdmin: false, permissions: {} }),
    );
    await expect(regularUserCaller.admin.listAttractions()).rejects.toThrow();

    const fixedOnlySubAdmin = localTourRouter.createCaller(
      makeCtx({
        role: "admin",
        isMasterAdmin: false,
        permissions: { manageLeads: true, manageLocalTours: false },
      }),
    );
    await expect(fixedOnlySubAdmin.admin.listAttractions()).rejects.toThrow();
  });
});

describe.skipIf(!hasDatabaseUrl)(
  "Phase LT-C1 PostgreSQL Integration",
  () => {
    const createdPackageIds: number[] = [];
    const createdAttractionIds: number[] = [];
    const createdTravelTimeIds: number[] = [];
    const createdIntercityIds: number[] = [];
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    afterAll(async () => {
      const db = getDb();
      if (createdPackageIds.length > 0) {
        await db
          .delete(schema.localTourPackageAttractions)
          .where(inArray(schema.localTourPackageAttractions.packageId, createdPackageIds));
      }
      if (createdAttractionIds.length > 0) {
        await db
          .delete(schema.localTourAttractions)
          .where(inArray(schema.localTourAttractions.id, createdAttractionIds));
      }
      if (createdTravelTimeIds.length > 0) {
        await db
          .delete(schema.localTourZoneTravelTimes)
          .where(inArray(schema.localTourZoneTravelTimes.id, createdTravelTimeIds));
      }
      if (createdIntercityIds.length > 0) {
        await db
          .delete(schema.localTourIntercityTravelTimes)
          .where(inArray(schema.localTourIntercityTravelTimes.id, createdIntercityIds));
      }
      if (createdPackageIds.length > 0) {
        await db
          .delete(schema.localTourPackages)
          .where(inArray(schema.localTourPackages.id, createdPackageIds));
      }
    });

    it(
      "supports destination-level attraction reuse, validation guards, directional travel times, and preserves fixed packages",
      async () => {
      const db = getDb();
      const adminCaller = localTourRouter.createCaller(makeCtx());

      // Create two customizable Mumbai packages and one Pune package
      const [pkgMumbaiA] = await db
        .insert(schema.localTourPackages)
        .values({
          title: `LT-C1 Mumbai Sightseeing ${suffix}`,
          slug: `lt-c1-mumbai-a-${suffix}`,
          departureCity: "Pune",
          destination: "Mumbai",
          destinationKey: "mumbai",
          shortDescription: "Customizable Mumbai package A",
          description: "Full description",
          durationDays: 1,
          durationNights: 0,
          totalDistanceKm: 350,
          isCustomizable: true,
          maxDurationDays: 5,
          isActive: false,
        })
        .returning();
      createdPackageIds.push(pkgMumbaiA.id);

      const [pkgMumbaiB] = await db
        .insert(schema.localTourPackages)
        .values({
          title: `LT-C1 Mumbai Family ${suffix}`,
          slug: `lt-c1-mumbai-b-${suffix}`,
          departureCity: "Pune",
          destination: "Mumbai",
          destinationKey: "mumbai",
          shortDescription: "Customizable Mumbai package B",
          description: "Full description",
          durationDays: 2,
          durationNights: 1,
          totalDistanceKm: 380,
          isCustomizable: true,
          maxDurationDays: 5,
          isActive: false,
        })
        .returning();
      createdPackageIds.push(pkgMumbaiB.id);

      const [pkgPuneFixed] = await db
        .insert(schema.localTourPackages)
        .values({
          title: `LT-C1 Pune Fixed ${suffix}`,
          slug: `lt-c1-pune-fixed-${suffix}`,
          departureCity: "Pune",
          destination: "Pune",
          destinationKey: "pune",
          shortDescription: "Fixed Pune package",
          description: "Full description",
          durationDays: 1,
          durationNights: 0,
          totalDistanceKm: 80,
          isCustomizable: false,
          isActive: false,
        })
        .returning();
      createdPackageIds.push(pkgPuneFixed.id);

      // 1. Create reusable Mumbai attractions
      const gateway = await adminCaller.admin.createAttraction({
        name: `Gateway of India ${suffix}`,
        shortDescription: "Iconic monument in Colaba.",
        images: ["https://cdn.example.com/gateway.jpg"],
        destination: "Mumbai",
        zone: "Colaba",
        latitude: 18.922,
        longitude: 72.8347,
        estimatedVisitMinutes: 45,
        openingHoursMode: "open_24_hours",
        weeklyClosureDays: [],
        indicativeEntryFeePaise: 0,
        category: "heritage",
        walkingIntensity: "low",
        recommendedVisitTime: "morning",
        isActive: true,
      });
      createdAttractionIds.push(gateway.id);

      const elephanta = await adminCaller.admin.createAttraction({
        name: `Elephanta Caves ${suffix}`,
        shortDescription: "UNESCO island caves.",
        images: ["https://cdn.example.com/elephanta.jpg"],
        destination: "Mumbai",
        zone: "Harbour",
        latitude: 18.9633,
        longitude: 72.9315,
        estimatedVisitMinutes: 180,
        openingHoursMode: "fixed_hours",
        openingTime: "09:00",
        closingTime: "17:30",
        weeklyClosureDays: ["monday"],
        indicativeEntryFeePaise: 4000,
        category: "heritage",
        walkingIntensity: "high",
        recommendedVisitTime: "morning",
        isActive: true,
      });
      createdAttractionIds.push(elephanta.id);

      // 2. Reuse Gateway of India across BOTH Mumbai packages
      const mapA1 = await adminCaller.admin.assignAttractionToPackage({
        packageId: pkgMumbaiA.id,
        attractionId: gateway.id,
        isDefaultSelected: true,
        selectionRules: { mustIncludeByDefault: true },
      });
      const mapA2 = await adminCaller.admin.assignAttractionToPackage({
        packageId: pkgMumbaiA.id,
        attractionId: elephanta.id,
        isDefaultSelected: false,
        visitDurationOverrideMinutes: 210,
      });
      const mapB1 = await adminCaller.admin.assignAttractionToPackage({
        packageId: pkgMumbaiB.id,
        attractionId: gateway.id,
        isDefaultSelected: true,
      });
      expect(mapA1.attractionId).toBe(gateway.id);
      expect(mapB1.attractionId).toBe(gateway.id);
      expect(mapA2.visitDurationOverrideMinutes).toBe(210);

      // 3. Reject duplicate mapping on same package
      await expect(
        adminCaller.admin.assignAttractionToPackage({
          packageId: pkgMumbaiA.id,
          attractionId: gateway.id,
        }),
      ).rejects.toThrow();

      // 4. Reject cross-destination mapping (Mumbai attraction -> Pune package)
      await expect(
        adminCaller.admin.assignAttractionToPackage({
          packageId: pkgPuneFixed.id,
          attractionId: gateway.id,
        }),
      ).rejects.toThrow();

      // 5. Reorder attractions
      await adminCaller.admin.reorderPackageAttractions({
        packageId: pkgMumbaiA.id,
        mappingIds: [mapA2.id, mapA1.id],
      });
      const configAfterReorder = await adminCaller.admin.getPackagePlanningConfig({
        packageId: pkgMumbaiA.id,
      });
      expect(configAfterReorder.attractions.map((a) => a.attractionId)).toEqual([
        elephanta.id,
        gateway.id,
      ]);

      // 6. Deactivate & reactivate attraction without deleting
      const deactivated = await adminCaller.admin.setAttractionActive({
        id: gateway.id,
        isActive: false,
      });
      expect(deactivated.isActive).toBe(false);
      await adminCaller.admin.setAttractionActive({
        id: gateway.id,
        isActive: true,
      });

      // 7. Prevent permanent deletion while referenced by a package
      await expect(
        adminCaller.admin.deleteAttraction({ id: gateway.id }),
      ).rejects.toThrow();

      // 8. Update planning policy on package A
      const updatedPolicy = await adminCaller.admin.updatePackagePlanningConfig({
        packageId: pkgMumbaiA.id,
        isCustomizable: true,
        maxDurationDays: 4,
        planningPolicy: {
          ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
          comfortableDailyMinutes: 450,
        },
      });
      expect(updatedPolicy.isCustomizable).toBe(true);
      expect(updatedPolicy.maxDurationDays).toBe(4);
      expect(updatedPolicy.planningPolicy?.comfortableDailyMinutes).toBe(450);

      // 9. Directional & same-zone travel times (asymmetric A->B vs B->A, missing absent)
      const ttForward = await adminCaller.admin.upsertZoneTravelTime({
        destination: "Mumbai",
        fromZone: "Colaba",
        toZone: "Bandra",
        estimatedMinutes: 45,
        estimatedDistanceKm: 18,
      });
      createdTravelTimeIds.push(ttForward.id);

      const ttReverse = await adminCaller.admin.upsertZoneTravelTime({
        destination: "Mumbai",
        fromZone: "Bandra",
        toZone: "Colaba",
        estimatedMinutes: 60,
        estimatedDistanceKm: 19,
      });
      createdTravelTimeIds.push(ttReverse.id);

      const ttSame = await adminCaller.admin.upsertZoneTravelTime({
        destination: "Mumbai",
        fromZone: "Colaba",
        toZone: "Colaba",
        estimatedMinutes: 10,
      });
      createdTravelTimeIds.push(ttSame.id);

      const matrix = await adminCaller.admin.listZoneTravelTimes({
        destination: "Mumbai",
      });
      const forwardRow = matrix.find(
        (m) => m.fromZoneKey === "colaba" && m.toZoneKey === "bandra",
      );
      const reverseRow = matrix.find(
        (m) => m.fromZoneKey === "bandra" && m.toZoneKey === "colaba",
      );
      const missingRow = matrix.find(
        (m) => m.fromZoneKey === "colaba" && m.toZoneKey === "juhu",
      );
      expect(forwardRow?.estimatedMinutes).toBe(45);
      expect(reverseRow?.estimatedMinutes).toBe(60);
      expect(missingRow).toBeUndefined();

      // 10. Destination consistency after updates (Item B)
      await expect(
        adminCaller.admin.updateAttraction({
          id: gateway.id,
          name: gateway.name,
          shortDescription: gateway.shortDescription,
          images: gateway.images ?? [],
          destination: "Pune",
          zone: gateway.zone,
          estimatedVisitMinutes: gateway.estimatedVisitMinutes,
          openingHoursMode: "open_24_hours",
          weeklyClosureDays: [],
          category: "heritage",
          walkingIntensity: "low",
          recommendedVisitTime: "morning",
          isActive: true,
        }),
      ).rejects.toThrow(/mapped to package/i);

      await expect(
        adminCaller.admin.updatePackage({
          id: pkgMumbaiA.id,
          destination: "Pune",
        }),
      ).rejects.toThrow(/mapped to this package/i);

      // 11. Single authoritative maxDurationDays (Item C)
      expect(
        "maxSupportedDurationDays" in DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
      ).toBe(false);

      // 12. Intercity corridor travel times (Item D)
      const icDefault = await adminCaller.admin.upsertIntercityTravelTime({
        originCity: `Pune ${suffix}`,
        destination: "Mumbai",
        destinationEntryZone: null,
        estimatedMinutes: 185,
        estimatedDistanceKm: 150,
      });
      createdIntercityIds.push(icDefault.id);

      const icPanvel = await adminCaller.admin.upsertIntercityTravelTime({
        originCity: `Pune ${suffix}`,
        destination: "Mumbai",
        destinationEntryZone: "Panvel",
        estimatedMinutes: 135,
        estimatedDistanceKm: 112,
      });
      createdIntercityIds.push(icPanvel.id);

      const icRows = await adminCaller.admin.listIntercityTravelTimes({
        originCity: `Pune ${suffix}`,
        destination: "Mumbai",
      });
      expect(icRows.length).toBe(2);
      expect(icRows.find((r) => r.destinationEntryZoneKey === "")?.estimatedMinutes).toBe(185);
      expect(icRows.find((r) => r.destinationEntryZoneKey === "panvel")?.estimatedMinutes).toBe(135);

      // 13. Confirm fixed packages remain intact & non-customizable
      const existingFixed = await db
        .select({
          id: schema.localTourPackages.id,
          isCustomizable: schema.localTourPackages.isCustomizable,
        })
        .from(schema.localTourPackages)
        .where(eq(schema.localTourPackages.id, pkgPuneFixed.id));
      expect(existingFixed[0]?.isCustomizable).toBe(false);
      },
      45000,
    );
  },
);
