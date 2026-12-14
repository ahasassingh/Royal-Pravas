import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { getDb } from "../queries/connection.js";
import type { TrpcContext } from "../context.js";
import { localTourRouter } from "./local-tour.js";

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
            unionId: "test-lt-c2-admin",
            name: "LT C2 Admin",
            email: "lt-c2-admin@royalpravas.example",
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

describe("Phase LT-C2 Simulator Authorization", () => {
  it("rejects unauthenticated, regular user, and non-Local-Tours sub-admin access", async () => {
    const samplePayload = {
      packageId: 1,
      selectedAttractionIds: [1],
      mustVisitAttractionIds: [],
      travelDate: "2027-02-15",
      preferredPickupTime: "07:00",
      pickupCity: "Pune",
      pickupLocation: "Pune Station",
      dropCity: "Pune",
      dropLocation: "Pune Station",
      adults: 2,
      children: 0,
      seniorCitizens: 0,
      travelPace: "balanced" as const,
    };

    const unauth = localTourRouter.createCaller(makeCtx(null));
    await expect(unauth.admin.simulateFeasibility(samplePayload)).rejects.toThrow();

    const customer = localTourRouter.createCaller(
      makeCtx({ role: "user", isMasterAdmin: false, permissions: {} }),
    );
    await expect(
      customer.admin.simulateFeasibility(samplePayload),
    ).rejects.toThrow();

    const fixedOnlyAdmin = localTourRouter.createCaller(
      makeCtx({
        role: "admin",
        isMasterAdmin: false,
        permissions: { manageLeads: true, manageLocalTours: false },
      }),
    );
    await expect(
      fixedOnlyAdmin.admin.simulateFeasibility(samplePayload),
    ).rejects.toThrow();
  });
});

describe.skipIf(!hasDatabaseUrl)(
  "Phase LT-C2 PostgreSQL Simulator Integration",
  () => {
    const createdPackageIds: number[] = [];
    const createdAttractionIds: number[] = [];
    const createdZoneIds: number[] = [];
    const createdIntercityIds: number[] = [];
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    afterAll(async () => {
      const db = getDb();
      if (createdPackageIds.length > 0) {
        await db
          .delete(schema.localTourPackageAttractions)
          .where(
            inArray(schema.localTourPackageAttractions.packageId, createdPackageIds),
          );
      }
      if (createdAttractionIds.length > 0) {
        await db
          .delete(schema.localTourAttractions)
          .where(inArray(schema.localTourAttractions.id, createdAttractionIds));
      }
      if (createdZoneIds.length > 0) {
        await db
          .delete(schema.localTourZoneTravelTimes)
          .where(inArray(schema.localTourZoneTravelTimes.id, createdZoneIds));
      }
      if (createdIntercityIds.length > 0) {
        await db
          .delete(schema.localTourIntercityTravelTimes)
          .where(
            inArray(
              schema.localTourIntercityTravelTimes.id,
              createdIntercityIds,
            ),
          );
      }
      if (createdPackageIds.length > 0) {
        await db
          .delete(schema.localTourPackages)
          .where(inArray(schema.localTourPackages.id, createdPackageIds));
      }
    });

    it(
      "simulates 1-day, 2-day, and 3-day itineraries from live PostgreSQL without mutating enquiries",
      async () => {
        const db = getDb();
        const adminCaller = localTourRouter.createCaller(makeCtx());

        const [beforeEnqCount] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.localTourEnquiries);

        const destName = `SimDest-${suffix}`;
        const [pkg] = await db
          .insert(schema.localTourPackages)
          .values({
            title: `LT-C2 Sim Package ${suffix}`,
            slug: `lt-c2-sim-${suffix}`,
            departureCity: "Pune",
            destination: destName,
            destinationKey: destName.toLowerCase(),
            shortDescription: "Simulator test package",
            description: "Full description",
            durationDays: 1,
            durationNights: 0,
            totalDistanceKm: 350,
            isCustomizable: true,
            maxDurationDays: 5,
            isActive: false,
          })
          .returning();
        createdPackageIds.push(pkg.id);

        // Create 12 attractions (90 mins each) in the same destination
        const attrIds: number[] = [];
        for (let i = 1; i <= 12; i++) {
          const created = await adminCaller.admin.createAttraction({
            name: `Sim Attraction ${i} ${suffix}`,
            shortDescription: "Synthetic simulator attraction",
            images: [],
            destination: destName,
            zone: "Central",
            estimatedVisitMinutes: 90,
            openingHoursMode: "open_24_hours",
            weeklyClosureDays: [],
            category: "heritage",
            walkingIntensity: "low",
            recommendedVisitTime: "anytime",
            isActive: true,
          });
          createdAttractionIds.push(created.id);
          attrIds.push(created.id);
          await adminCaller.admin.assignAttractionToPackage({
            packageId: pkg.id,
            attractionId: created.id,
            isDefaultSelected: i <= 2,
          });
        }

        const zSame = await adminCaller.admin.upsertZoneTravelTime({
          destination: destName,
          fromZone: "Central",
          toZone: "Central",
          estimatedMinutes: 15,
          verificationStatus: "agency_verified",
        });
        createdZoneIds.push(zSame.id);

        const zOrigin = await adminCaller.admin.upsertZoneTravelTime({
          destination: destName,
          fromZone: destName,
          toZone: "Central",
          estimatedMinutes: 15,
          verificationStatus: "agency_verified",
        });
        createdZoneIds.push(zOrigin.id);

        const zDrop = await adminCaller.admin.upsertZoneTravelTime({
          destination: destName,
          fromZone: "Central",
          toZone: destName,
          estimatedMinutes: 15,
          verificationStatus: "agency_verified",
        });
        createdZoneIds.push(zDrop.id);

        const icRoute = await adminCaller.admin.upsertIntercityTravelTime({
          originCity: "Pune",
          destination: destName,
          destinationEntryZone: null,
          estimatedMinutes: 120,
          estimatedDistanceKm: 95,
          verificationStatus: "agency_verified",
        });
        createdIntercityIds.push(icRoute.id);

        // 1-day simulation (2 attractions within destination)
        const sim1 = await adminCaller.admin.simulateFeasibility({
          packageId: pkg.id,
          selectedAttractionIds: attrIds.slice(0, 2),
          mustVisitAttractionIds: [attrIds[0]!],
          travelDate: "2027-03-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Central Station",
          dropCity: destName,
          dropLocation: "Central Station",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
        });
        expect(sim1.recommendedDays).toBe(1);
        expect(sim1.overnightNights).toBe(0);

        // 2-day simulation (5 attractions @ 90m + Pune->Dest 120m each way)
        const sim2 = await adminCaller.admin.simulateFeasibility({
          packageId: pkg.id,
          selectedAttractionIds: attrIds.slice(0, 5),
          mustVisitAttractionIds: [],
          travelDate: "2027-03-10",
          preferredPickupTime: "07:00",
          pickupCity: "Pune",
          pickupLocation: "Pune",
          dropCity: "Pune",
          dropLocation: "Pune",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
        });
        expect(sim2.recommendedDays).toBeGreaterThanOrEqual(2);
        expect(sim2.overnightNights).toBe(sim2.recommendedDays - 1);

        // 3+ day simulation (all 12 attractions)
        const sim3 = await adminCaller.admin.simulateFeasibility({
          packageId: pkg.id,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [attrIds[0]!],
          travelDate: "2027-03-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Central Station",
          dropCity: destName,
          dropLocation: "Central Station",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
        });
        expect(sim3.recommendedDays).toBeGreaterThanOrEqual(3);
        expect(sim3.scheduledAttractionCount).toBe(12);

        // Confirm zero enquiries were persisted
        const [afterEnqCount] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.localTourEnquiries);
        expect(afterEnqCount?.count).toBe(beforeEnqCount?.count);

        // Confirm package row was not mutated by simulations
        const [pkgAfter] = await db
          .select({ durationDays: schema.localTourPackages.durationDays })
          .from(schema.localTourPackages)
          .where(eq(schema.localTourPackages.id, pkg.id));
        expect(pkgAfter?.durationDays).toBe(1);
      },
      45000,
    );
  },
);
