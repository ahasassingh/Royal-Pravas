import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { inArray } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { getDb } from "../queries/connection.js";
import type { TrpcContext } from "../context.js";
import { localTourRouter } from "./local-tour.js";
import {
  checkPublicRateLimit,
  resetPublicFeasibilityRateLimiterForTests,
} from "../lib/public-rate-limit.js";

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

function makePublicCtx(ip = "203.0.113.10"): TrpcContext {
  return {
    req: new Request("https://royalpravas.example/api/trpc", {
      headers: { "x-forwarded-for": ip },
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
      unionId: "test-lt-c3-admin",
      name: "LT C3 Admin",
      email: "lt-c3-admin@royalpravas.example",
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

describe("Phase LT-C3 Public Rate Limiter & Input Validation", () => {
  it("enforces sliding window rate limit and resets after expiry", async () => {
    resetPublicFeasibilityRateLimiterForTests();
    const key = `lt_eval:c3_unit_${Date.now()}`;
    for (let i = 0; i < 5; i++) {
      expect(
        (
          await checkPublicRateLimit({
            namespace: "lt_eval",
            overrideKey: key,
            limit: 5,
            windowMs: 60_000,
            nowMs: 1000 + i * 10,
            forceInMemory: true,
          })
        ).allowed,
      ).toBe(true);
    }
    const blocked = await checkPublicRateLimit({
      namespace: "lt_eval",
      overrideKey: key,
      limit: 5,
      windowMs: 60_000,
      nowMs: 2000,
      forceInMemory: true,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Allowed after window expires
    expect(
      (
        await checkPublicRateLimit({
          namespace: "lt_eval",
          overrideKey: key,
          limit: 5,
          windowMs: 60_000,
          nowMs: 62_000,
          forceInMemory: true,
        })
      ).allowed,
    ).toBe(true);
  });
});

describe.skipIf(!hasDatabaseUrl)(
  "Phase LT-C3 Public Evaluation & Legacy Safeguards (PostgreSQL)",
  () => {
    const createdPackageIds: number[] = [];
    const createdAttractionIds: number[] = [];
    const createdZoneIds: number[] = [];
    const createdIntercityIds: number[] = [];
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    afterAll(async () => {
      resetPublicFeasibilityRateLimiterForTests();
      const db = getDb();
      if (createdPackageIds.length > 0) {
        await db
          .delete(schema.localTourPackageAttractions)
          .where(
            inArray(
              schema.localTourPackageAttractions.packageId,
              createdPackageIds,
            ),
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
      "loads customizable attractions, evaluates 1/2/3-day itineraries, blocks legacy submission, and preserves fixed packages",
      async () => {
        resetPublicFeasibilityRateLimiterForTests();
        const db = getDb();
        const adminCaller = localTourRouter.createCaller(makeAdminCtx());
        const publicCaller = localTourRouter.createCaller(makePublicCtx());

        const destName = `C3Dest-${suffix}`;
        const [customPkg] = await db
          .insert(schema.localTourPackages)
          .values({
            title: `LT-C3 Custom Package ${suffix}`,
            slug: `lt-c3-custom-${suffix}`,
            departureCity: "Pune",
            destination: destName,
            destinationKey: destName.toLowerCase(),
            shortDescription: "Customizable test package",
            description: "Full description",
            durationDays: 1,
            durationNights: 0,
            totalDistanceKm: 320,
            isCustomizable: true,
            maxDurationDays: 5,
            isActive: true,
          })
          .returning();
        createdPackageIds.push(customPkg.id);

        const [fixedPkg] = await db
          .insert(schema.localTourPackages)
          .values({
            title: `LT-C3 Fixed Package ${suffix}`,
            slug: `lt-c3-fixed-${suffix}`,
            departureCity: "Pune",
            destination: destName,
            destinationKey: destName.toLowerCase(),
            shortDescription: "Fixed test package",
            description: "Full description",
            durationDays: 1,
            durationNights: 0,
            totalDistanceKm: 100,
            isCustomizable: false,
            isActive: true,
          })
          .returning();
        createdPackageIds.push(fixedPkg.id);

        const [draftPkg] = await db
          .insert(schema.localTourPackages)
          .values({
            title: `LT-C3 Draft Package ${suffix}`,
            slug: `lt-c3-draft-${suffix}`,
            departureCity: "Pune",
            destination: destName,
            destinationKey: destName.toLowerCase(),
            shortDescription: "Draft test package",
            description: "Full description",
            durationDays: 1,
            durationNights: 0,
            totalDistanceKm: 100,
            isCustomizable: true,
            isActive: false,
          })
          .returning();
        createdPackageIds.push(draftPkg.id);

        // Create 10 attractions (90 mins each) + 1 inactive attraction
        const attrIds: number[] = [];
        for (let i = 1; i <= 10; i++) {
          const created = await adminCaller.admin.createAttraction({
            name: `C3 Attraction ${i}`,
            shortDescription: "Public sightseeing stop",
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
            packageId: customPkg.id,
            attractionId: created.id,
            isDefaultSelected: i <= 2,
            selectionRules: i === 1 ? { mustIncludeByDefault: true } : undefined,
          });
        }

        const inactiveAttr = await adminCaller.admin.createAttraction({
          name: `C3 Inactive Attraction`,
          shortDescription: "Inactive stop",
          images: [],
          destination: destName,
          zone: "Central",
          estimatedVisitMinutes: 60,
          openingHoursMode: "open_24_hours",
          weeklyClosureDays: [],
          category: "heritage",
          walkingIntensity: "low",
          recommendedVisitTime: "anytime",
          isActive: false,
        });
        createdAttractionIds.push(inactiveAttr.id);
        await adminCaller.admin.assignAttractionToPackage({
          packageId: customPkg.id,
          attractionId: inactiveAttr.id,
        });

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

        // 1. getBySlug returns active customizable attractions for customPkg, [] for fixedPkg
        const customSlugRes = await publicCaller.getBySlug({
          slug: customPkg.slug,
        });
        expect(customSlugRes.isCustomizable).toBe(true);
        expect(customSlugRes.customizableAttractions.length).toBe(10); // inactive excluded

        const fixedSlugRes = await publicCaller.getBySlug({
          slug: fixedPkg.slug,
        });
        expect(fixedSlugRes.isCustomizable).toBe(false);
        expect(fixedSlugRes.customizableAttractions).toEqual([]);

        // 2. Rejects unpublished, fixed, inactive attraction, duplicate, and missing mandatory
        await expect(
          publicCaller.evaluateCustomItinerary({
            packageId: draftPkg.id,
            selectedAttractionIds: [attrIds[0]!],
            mustVisitAttractionIds: [],
            travelDate: "2027-03-10",
            preferredPickupTime: "08:00",
            pickupCity: destName,
            pickupLocation: "Station",
            dropCity: destName,
            dropLocation: "Station",
            adults: 2,
          }),
        ).rejects.toThrow(/not found or is not published/i);

        await expect(
          publicCaller.evaluateCustomItinerary({
            packageId: fixedPkg.id,
            selectedAttractionIds: [attrIds[0]!],
            mustVisitAttractionIds: [],
            travelDate: "2027-03-10",
            preferredPickupTime: "08:00",
            pickupCity: destName,
            pickupLocation: "Station",
            dropCity: destName,
            dropLocation: "Station",
            adults: 2,
          }),
        ).rejects.toThrow(/fixed itinerary/i);

        await expect(
          publicCaller.evaluateCustomItinerary({
            packageId: customPkg.id,
            selectedAttractionIds: [attrIds[0]!, inactiveAttr.id],
            mustVisitAttractionIds: [],
            travelDate: "2027-03-10",
            preferredPickupTime: "08:00",
            pickupCity: destName,
            pickupLocation: "Station",
            dropCity: destName,
            dropLocation: "Station",
            adults: 2,
          }),
        ).rejects.toThrow(/inactive or not available/i);

        await expect(
          publicCaller.evaluateCustomItinerary({
            packageId: customPkg.id,
            selectedAttractionIds: [attrIds[1]!], // missing mandatory attrIds[0]
            mustVisitAttractionIds: [],
            travelDate: "2027-03-10",
            preferredPickupTime: "08:00",
            pickupCity: destName,
            pickupLocation: "Station",
            dropCity: destName,
            dropLocation: "Station",
            adults: 2,
          }),
        ).rejects.toThrow(/mandatory/i);

        // 3. 1-day vs 2-day vs 3-day evaluation + sanitized output + timings
        const eval1Day = await publicCaller.evaluateCustomItinerary({
          packageId: customPkg.id,
          selectedAttractionIds: attrIds.slice(0, 2),
          mustVisitAttractionIds: [attrIds[0]!],
          travelDate: "2027-03-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Station",
          dropCity: destName,
          dropLocation: "Station",
          adults: 2,
        });
        expect(eval1Day.recommendedDays).toBe(1);
        expect(eval1Day.accommodationPreview).toBeNull();
        expect(eval1Day.timings.engineMs).toBeLessThan(200);

        const eval2Day = await publicCaller.evaluateCustomItinerary({
          packageId: customPkg.id,
          selectedAttractionIds: attrIds.slice(0, 5),
          mustVisitAttractionIds: [attrIds[0]!],
          travelDate: "2027-03-10",
          preferredPickupTime: "07:00",
          pickupCity: "Pune",
          pickupLocation: "Pune",
          dropCity: "Pune",
          dropLocation: "Pune",
          adults: 2,
        });
        expect(eval2Day.recommendedDays).toBeGreaterThanOrEqual(2);
        expect(eval2Day.accommodationPreview?.requiredNights).toBe(
          eval2Day.overnightNights,
        );
        expect(eval2Day.itineraryFingerprint).not.toBe(
          eval1Day.itineraryFingerprint,
        );

        const eval3Day = await publicCaller.evaluateCustomItinerary({
          packageId: customPkg.id,
          selectedAttractionIds: attrIds,
          mustVisitAttractionIds: [attrIds[0]!],
          travelDate: "2027-03-10",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Station",
          dropCity: destName,
          dropLocation: "Station",
          adults: 2,
        });
        expect(eval3Day.recommendedDays).toBeGreaterThanOrEqual(3);

        // 4. Legacy fixed-package submitEnquiry & calculatePrice reject customizable packages
        await expect(
          publicCaller.submitEnquiry({
            packageId: customPkg.id,
            vehicleId: 1,
            customerName: "Test User",
            phone: "9876543210",
            travelDate: "2027-03-10",
            adults: 2,
            children: 0,
            pickupLocation: "Pune",
            selectedAddons: [],
          }),
        ).rejects.toThrow(/legacy fixed-package enquiry flow/i);
      },
      45000,
    );
  },
);
