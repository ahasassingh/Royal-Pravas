import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { getDb } from "../queries/connection.js";
import type { TrpcContext } from "../context.js";
import { localTourRouter } from "./local-tour.js";
import { notifier } from "../lib/notifier.js";
import {
  buildPublicRateLimitKey,
  extractTrustedClientIp,
} from "../lib/public-rate-limit.js";

const hasDb = Boolean(process.env.DATABASE_URL?.trim());

function makeAdminCtx(): TrpcContext {
  return {
    req: new Request("http://127.0.0.1:3105/api/trpc", {
      headers: { "x-forwarded-for": "127.0.0.1" },
    }),
    resHeaders: new Headers(),
    user: {
      id: 1,
      unionId: "closeout-admin",
      name: "Closeout Admin",
      email: "closeout-admin@royalpravas.in",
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

let publicIpSeq = 1;
function makePublicCtx(headers?: Record<string, string>): TrpcContext {
  const ip = `10.${Math.floor(Math.random() * 200) + 10}.${publicIpSeq++}.${Math.floor(Math.random() * 200) + 10}`;
  return {
    req: new Request("http://127.0.0.1:3105/api/trpc", {
      headers: {
        "x-forwarded-for": ip,
        ...headers,
      },
    }),
    resHeaders: new Headers(),
    user: undefined,
  };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return Math.round(sorted[idx] * 100) / 100;
}

describe.skipIf(!hasDb)("Phase LT-C5 Closeout Verification & Benchmarks", () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const destName = `CloseoutDest-${suffix}`;
  const destKey = destName.toLowerCase();
  const pkgSlug = `closeout-pkg-${suffix}`;
  let pkgId = 0;
  const attrIds: number[] = [];
  let vehicleId = 0;
  const createdEnquiryIds: number[] = [];

  beforeAll(async () => {
    const db = getDb();
    const [pkg] = await db
      .insert(schema.localTourPackages)
      .values({
        title: `Closeout Test Tour ${suffix}`,
        slug: pkgSlug,
        departureCity: destName,
        destination: destName,
        destinationKey: destKey,
        shortDescription: "Closeout test package",
        description: "Closeout full description",
        durationDays: 1,
        durationNights: 0,
        totalDistanceKm: 120,
        isCustomizable: true,
        maxDurationDays: 4,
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
          name: `Closeout Spot ${i} ${suffix}`,
          shortDescription: `Closeout attraction ${i}`,
          images: [],
          zone: "Zone A",
          zoneKey: "zone-a",
          estimatedVisitMinutes: 90,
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
        name: `Closeout Sedan ${suffix}`,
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
      basePricePaise: 350000,
      extraKmRatePaise: 1500,
      driverAllowancePaise: 40000,
      isActive: true,
    });
  }, 30000);

  afterAll(async () => {
    const db = getDb();
    if (createdEnquiryIds.length > 0) {
      await db
        .delete(schema.localTourEnquiries)
        .where(inArray(schema.localTourEnquiries.id, createdEnquiryIds));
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
    "prevents duplicate rows on simultaneous burst, supports retries after catalogue change, and rejects changed payload on existing idempotency key",
    { timeout: 30000 },
    async () => {
      const caller = localTourRouter.createCaller(makePublicCtx());
      const notifySpy = vi
        .spyOn(notifier, "notifyAdminLocalTourEnquiry")
        .mockResolvedValue(undefined as never);

      try {
        const evalRes = await caller.evaluateCustomItinerary({
          packageId: pkgId,
          selectedAttractionIds: [attrIds[0], attrIds[1]],
          mustVisitAttractionIds: [attrIds[0]],
          travelDate: "2027-02-15",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Hotel Central",
          dropCity: destName,
          dropLocation: "Hotel Central",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
        });

        const priceRes = await caller.calculateCustomPrice({
          packageId: pkgId,
          selectedAttractionIds: [attrIds[0], attrIds[1]],
          mustVisitAttractionIds: [attrIds[0]],
          travelDate: "2027-02-15",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Hotel Central",
          dropCity: destName,
          dropLocation: "Hotel Central",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
          vehicleId,
          accommodationArrangement: "not_required",
          selectedAddons: [],
        });

        const idempotencyKey = `burst-idem-${suffix}`;
        const basePayload = {
          packageId: pkgId,
          selectedAttractionIds: [attrIds[0], attrIds[1]],
          mustVisitAttractionIds: [attrIds[0]],
          travelDate: "2027-02-15",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Hotel Central",
          dropCity: destName,
          dropLocation: "Hotel Central",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced" as const,
          vehicleId,
          accommodationArrangement: "not_required" as const,
          selectedAddons: [],
          customerName: "Burst Tester",
          phone: "9876543210",
          email: "burst@example.com",
          confirmedItineraryFingerprint: evalRes.itineraryFingerprint,
          acknowledgedPricingFingerprint: priceRes.pricingFingerprint,
          idempotencyKey,
        };

        // 3 simultaneous duplicate submissions
        const burst = await Promise.all(
          Array.from({ length: 3 }, () => caller.submitCustomEnquiry(basePayload)),
        );
        const uniqueIds = new Set(burst.map((b) => b.enquiryId));
        expect(uniqueIds.size).toBe(1);
        const persistedId = burst[0].enquiryId;
        createdEnquiryIds.push(persistedId);

        // Changed payload with same idempotencyKey -> CONFLICT
        await expect(
          caller.submitCustomEnquiry({
            ...basePayload,
            customerName: "Tampered Payload Name",
          }),
        ).rejects.toMatchObject({ code: "CONFLICT" });

        // Modify catalogue (attraction duration) -> equivalent retry still returns same enquiryId
        const db = getDb();
        await db
          .update(schema.localTourAttractions)
          .set({ estimatedVisitMinutes: 135 })
          .where(eq(schema.localTourAttractions.id, attrIds[0]));

        const retryAfterCatChange = await caller.submitCustomEnquiry(basePayload);
        expect(retryAfterCatChange.enquiryId).toBe(persistedId);
        expect(retryAfterCatChange.duplicatePrevented).toBe(true);

        // Configuration change during NEW submission with stale fingerprint -> CONFLICT
        await expect(
          caller.submitCustomEnquiry({
            ...basePayload,
            idempotencyKey: `stale-fp-${suffix}`,
          }),
        ).rejects.toMatchObject({ code: "CONFLICT" });
      } finally {
        notifySpy.mockRestore();
      }
    },
  );

  it(
    "ignores spoofed forwarding headers and User-Agent rotation in Vercel mode",
    () => {
      const prevVercel = process.env.VERCEL;
      const prevSecret = process.env.RATE_LIMIT_HMAC_SECRET;
      process.env.VERCEL = "1";
      process.env.RATE_LIMIT_HMAC_SECRET = "closeout-test-hmac-secret-32chars!";
      try {
        const reqA = new Request("https://royalpravas.in/api/trpc", {
          headers: {
            "x-vercel-forwarded-for": "203.0.113.42",
            "x-forwarded-for": "1.1.1.1",
            "cf-connecting-ip": "8.8.8.8",
            "user-agent": "Mozilla/5.0 Chrome/120",
          },
        });
        const reqB = new Request("https://royalpravas.in/api/trpc", {
          headers: {
            "x-vercel-forwarded-for": "203.0.113.42",
            "x-forwarded-for": "9.9.9.9",
            "cf-connecting-ip": "4.4.4.4",
            "user-agent": "curl/8.0 CustomBot",
          },
        });
        expect(extractTrustedClientIp(reqA)).toBe("203.0.113.42");
        expect(extractTrustedClientIp(reqB)).toBe("203.0.113.42");
        expect(buildPublicRateLimitKey("lt_eval", reqA)).toBe(
          buildPublicRateLimitKey("lt_eval", reqB),
        );
      } finally {
        process.env.VERCEL = prevVercel;
        process.env.RATE_LIMIT_HMAC_SECRET = prevSecret;
      }
    },
  );

  it(
    "enforces notification failure tracking, atomic admin retry concurrency, agency revision separation, legacy booking rejection, and safe rollback",
    { timeout: 30000 },
    async () => {
      const pubCaller = localTourRouter.createCaller(makePublicCtx());
      const adminCaller = localTourRouter.createCaller(makeAdminCtx());

      // 1. Rollback safety: an unpublished customizable package (isActive=false, isCustomizable=true) is blocked publicly, while fixed Mumbai package remains live
      const db = getDb();
      const [unpubPkg] = await db
        .insert(schema.localTourPackages)
        .values({
          title: `Unpublished Rollback Pilot ${suffix}`,
          slug: `unpublished-rollback-${suffix}`,
          departureCity: destName,
          destination: destName,
          destinationKey: destKey,
          durationDays: 1,
          durationNights: 0,
          isCustomizable: true,
          maxDurationDays: 3,
          isActive: false,
        })
        .returning({ id: schema.localTourPackages.id, slug: schema.localTourPackages.slug });
      try {
        await expect(
          pubCaller.getBySlug({ slug: unpubPkg.slug }),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });
      } finally {
        await db
          .delete(schema.localTourPackages)
          .where(eq(schema.localTourPackages.id, unpubPkg.id));
      }

      const fixedMumbai = await pubCaller.getBySlug({
        slug: "pune-to-mumbai-darshan",
      });
      expect(fixedMumbai.isCustomizable).toBe(false);

      // 2. Env kill-switch blocks customizer without mutating DB
      process.env.LOCAL_TOUR_CUSTOMIZER_DISABLED = "true";
      await expect(
        pubCaller.evaluateCustomItinerary({
          packageId: pkgId,
          selectedAttractionIds: [attrIds[0]],
          mustVisitAttractionIds: [],
          travelDate: "2027-02-18",
          preferredPickupTime: "08:00",
          pickupCity: destName,
          pickupLocation: "Station",
          dropCity: destName,
          dropLocation: "Station",
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          travelPace: "balanced",
        }),
      ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
      delete process.env.LOCAL_TOUR_CUSTOMIZER_DISABLED;

      // 3. Submit enquiry when SMTP/notifier fails -> persists with notificationStatus='failed'
      const evalRes = await pubCaller.evaluateCustomItinerary({
        packageId: pkgId,
        selectedAttractionIds: [attrIds[0], attrIds[1]],
        mustVisitAttractionIds: [],
        travelDate: "2027-02-20",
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
      const priceRes = await pubCaller.calculateCustomPrice({
        packageId: pkgId,
        selectedAttractionIds: [attrIds[0], attrIds[1]],
        mustVisitAttractionIds: [],
        travelDate: "2027-02-20",
        preferredPickupTime: "08:00",
        pickupCity: destName,
        pickupLocation: "Station",
        dropCity: destName,
        dropLocation: "Station",
        adults: 2,
        children: 0,
        seniorCitizens: 0,
        travelPace: "balanced",
        vehicleId,
        accommodationArrangement: "not_required",
        selectedAddons: [],
      });

      const failSpy = vi
        .spyOn(notifier, "notifyAdminLocalTourEnquiry")
        .mockRejectedValueOnce(new Error("SMTP connection refused"));

      const created = await pubCaller.submitCustomEnquiry({
        packageId: pkgId,
        selectedAttractionIds: [attrIds[0], attrIds[1]],
        mustVisitAttractionIds: [],
        travelDate: "2027-02-20",
        preferredPickupTime: "08:00",
        pickupCity: destName,
        pickupLocation: "Station",
        dropCity: destName,
        dropLocation: "Station",
        adults: 2,
        children: 0,
        seniorCitizens: 0,
        travelPace: "balanced",
        vehicleId,
        accommodationArrangement: "not_required",
        selectedAddons: [],
        customerName: "Notify Retry Tester",
        phone: "9876543211",
        email: "notify@example.com",
        confirmedItineraryFingerprint: evalRes.itineraryFingerprint,
        acknowledgedPricingFingerprint: priceRes.pricingFingerprint,
        idempotencyKey: `notify-fail-${suffix}`,
      });
      createdEnquiryIds.push(created.enquiryId);
      failSpy.mockRestore();

      const beforeRetry = await adminCaller.admin.getEnquiry({
        id: created.enquiryId,
      });
      expect(beforeRetry.notificationStatus).toBe("failed");
      expect(beforeRetry.notificationError).toContain("SMTP connection refused");

      // 4. Concurrent retry calls -> only 1 dispatches email, second gets CONFLICT or already_sent
      const okSpy = vi
        .spyOn(notifier, "notifyAdminLocalTourEnquiry")
        .mockImplementation(async () => {
          await new Promise((r) => setTimeout(r, 80));
          return { sent: true, whatsappUrl: "" };
        });
      const retryResults = await Promise.allSettled([
        adminCaller.admin.retryCustomEnquiryNotification({ id: created.enquiryId }),
        adminCaller.admin.retryCustomEnquiryNotification({ id: created.enquiryId }),
      ]);
      expect(okSpy).toHaveBeenCalledTimes(1);
      const sentCount = retryResults.filter(
        (r) => r.status === "fulfilled" && r.value.notificationStatus === "sent",
      ).length;
      expect(sentCount).toBeGreaterThanOrEqual(1);
      okSpy.mockRestore();

      // 5. Agency revision notes saved separately without altering customer snapshot
      const originalFingerprint = beforeRetry.confirmedItineraryRevision;
      const revised = await adminCaller.admin.saveAgencyCustomRevision({
        id: created.enquiryId,
        agencyRevisionNotes: "Start 30m earlier to beat traffic.",
      });
      expect(revised.agencyRevisionNotes).toBe(
        "Start 30m earlier to beat traffic.",
      );
      expect(revised.confirmedItineraryRevision).toBe(originalFingerprint);

      // 6. Quotation + acceptance -> legacy createBookingFromEnquiry still rejected
      await adminCaller.admin.updateEnquiry({
        id: created.enquiryId,
        status: "quoted",
        vehicleAvailabilityConfirmed: true,
        hotelAvailabilityConfirmed: true,
        quotedPricePaise: 420000,
        quoteAdjustmentReason: "Verified route quote",
      });
      await adminCaller.admin.recordQuoteDecision({
        enquiryId: created.enquiryId,
        decision: "accepted",
        acceptanceMethod: "whatsapp",
      });
      await expect(
        adminCaller.admin.createBookingFromEnquiry({
          enquiryId: created.enquiryId,
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    },
  );

  it(
    "measures live API latency (median & p95) for feasibility, custom pricing, and enquiry submission",
    { timeout: 30000 },
    async () => {
      const notifySpy = vi
        .spyOn(notifier, "notifyAdminLocalTourEnquiry")
        .mockResolvedValue(undefined as never);

      try {
        const evalTimings: number[] = [];
        const priceTimings: number[] = [];
        const submitTimings: number[] = [];

        for (let i = 0; i < 5; i++) {
          const caller = localTourRouter.createCaller(makePublicCtx());
          const t0 = performance.now();
          const lastEval = await caller.evaluateCustomItinerary({
            packageId: pkgId,
            selectedAttractionIds: [attrIds[0], attrIds[1]],
            mustVisitAttractionIds: [],
            travelDate: "2027-03-01",
            preferredPickupTime: "08:00",
            pickupCity: destName,
            pickupLocation: "Airport",
            dropCity: destName,
            dropLocation: "Airport",
            adults: 2,
            children: 0,
            seniorCitizens: 0,
            travelPace: "balanced",
          });
          evalTimings.push(performance.now() - t0);

          const t1 = performance.now();
          const lastPrice = await caller.calculateCustomPrice({
            packageId: pkgId,
            selectedAttractionIds: [attrIds[0], attrIds[1]],
            mustVisitAttractionIds: [],
            travelDate: "2027-03-01",
            preferredPickupTime: "08:00",
            pickupCity: destName,
            pickupLocation: "Airport",
            dropCity: destName,
            dropLocation: "Airport",
            adults: 2,
            children: 0,
            seniorCitizens: 0,
            travelPace: "balanced",
            vehicleId,
            accommodationArrangement: "not_required",
            selectedAddons: [],
          });
          priceTimings.push(performance.now() - t1);

          const t2 = performance.now();
          const res = await caller.submitCustomEnquiry({
            packageId: pkgId,
            selectedAttractionIds: [attrIds[0], attrIds[1]],
            mustVisitAttractionIds: [],
            travelDate: "2027-03-01",
            preferredPickupTime: "08:00",
            pickupCity: destName,
            pickupLocation: "Airport",
            dropCity: destName,
            dropLocation: "Airport",
            adults: 2,
            children: 0,
            seniorCitizens: 0,
            travelPace: "balanced",
            vehicleId,
            accommodationArrangement: "not_required",
            selectedAddons: [],
            customerName: `Latency Bench ${i}`,
            phone: "9876543210",
            email: "bench@example.com",
            confirmedItineraryFingerprint: lastEval.itineraryFingerprint,
            acknowledgedPricingFingerprint: lastPrice.pricingFingerprint,
            idempotencyKey: `bench-${i}-${suffix}`,
          });
          submitTimings.push(performance.now() - t2);
          createdEnquiryIds.push(res.enquiryId);
        }

        evalTimings.sort((a, b) => a - b);
        priceTimings.sort((a, b) => a - b);
        submitTimings.sort((a, b) => a - b);

        const report = {
          evaluateCustomItinerary: {
            medianMs: percentile(evalTimings, 50),
            p95Ms: percentile(evalTimings, 95),
          },
          calculateCustomPrice: {
            medianMs: percentile(priceTimings, 50),
            p95Ms: percentile(priceTimings, 95),
          },
          submitCustomEnquiry: {
            medianMs: percentile(submitTimings, 50),
            p95Ms: percentile(submitTimings, 95),
          },
        };
        console.log("LT-C5 API Latency Benchmark (ms):", JSON.stringify(report));
        expect(report.evaluateCustomItinerary.p95Ms).toBeGreaterThan(0);
      } finally {
        notifySpy.mockRestore();
      }
    },
  );
});
