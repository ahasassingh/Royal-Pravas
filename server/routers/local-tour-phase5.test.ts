import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inArray, eq } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import type { TrpcContext } from "../context.js";
import { notifier } from "../lib/notifier.js";
import { getDb } from "../queries/connection.js";
import { appRouter } from "../router.js";
import {
  calculateLocalTourPrice,
  roundHalfUpBps,
  type AddonCatalogItem,
  type PricingRuleInput,
} from "./local-tour/pricing-engine.js";

function makeCtx(
  role: "public" | "user" | "master_admin" | "sub_local" | "sub_leads_only",
): TrpcContext {
  const resHeaders = new Headers();
  if (role === "public") {
    return { req: {} as TrpcContext["req"], resHeaders, user: undefined };
  }
  const baseUser = {
    id: 500,
    unionId: `union_${role}`,
    name: `Test ${role}`,
    email: `${role}@royalpravas.in`,
    avatar: "",
    role: role === "user" ? ("user" as const) : ("admin" as const),
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignInAt: new Date(),
    isMasterAdmin: role === "master_admin",
    permissions:
      role === "sub_local"
        ? { manageLocalTours: true }
        : role === "sub_leads_only"
          ? { manageLeads: true, manageLocalTours: false }
          : {},
  };
  return { req: {} as TrpcContext["req"], resHeaders, user: baseUser };
}

describe("Phase 5 Unit Tests — Authoritative Pricing Engine (Pure Math)", () => {
  const addonsCatalog: AddonCatalogItem[] = [
    {
      id: 10,
      packageId: 1,
      name: "Toll Pass",
      pricePaise: 50000,
      pricingType: "fixed",
      isActive: true,
    },
    {
      id: 11,
      packageId: 1,
      name: "Museum Guide",
      pricePaise: 25000,
      pricingType: "per_person",
      isActive: true,
    },
    {
      id: 12,
      packageId: 1,
      name: "Inactive Addon",
      pricePaise: 10000,
      pricingType: "fixed",
      isActive: false,
    },
    {
      id: 13,
      packageId: 2,
      name: "Other Package Addon",
      pricePaise: 10000,
      pricingType: "fixed",
      isActive: true,
    },
  ];

  const baseInput = {
    packageId: 1,
    packageTitle: "Pune to Mahabaleshwar",
    packageSlug: "pune-to-mahabaleshwar",
    vehicleId: 7,
    vehicleName: "Ertiga",
    vehicleCategory: "MPV",
    basePricePaise: 600000,
    includedKm: 260,
    extraKmRatePaise: 1600,
    driverAllowancePaise: 40000,
    additionalChargesPaise: 10000,
    travelDate: "2027-01-10",
    returnDate: "2027-01-10",
    adults: 3,
    children: 1,
    pickupLocation: "Pune Station",
    seasonalRules: [] as PricingRuleInput[],
    addonsCatalog,
    selectedAddons: [],
    now: new Date("2026-12-13T00:00:00Z"),
  };

  it("computes normal base pricing with fixed allowances when no seasonal rules apply", () => {
    const res = calculateLocalTourPrice(baseInput);
    expect(res.basePricePaise).toBe(600000);
    expect(res.overridePricePaise).toBeNull();
    expect(res.seasonalAdjustmentPaise).toBe(0);
    expect(res.surchargePaise).toBe(0);
    expect(res.discountPaise).toBe(0);
    expect(res.totalQuotedPaise).toBe(650000);
    expect(res.appliedPricingRuleIds).toEqual([]);
  });

  it("enforces vehicle-specific override precedence over package-wide override", () => {
    const res = calculateLocalTourPrice({
      ...baseInput,
      seasonalRules: [
        {
          id: 1,
          vehicleId: null,
          name: "Package Wide Peak",
          ruleType: "seasonal_override",
          adjustmentMode: "fixed_paise",
          amountPaise: 700000,
          percentageBps: null,
          startDate: "2027-01-01",
          endDate: "2027-01-31",
          priority: 100,
          isActive: true,
        },
        {
          id: 2,
          vehicleId: 7,
          name: "Ertiga Override",
          ruleType: "seasonal_override",
          adjustmentMode: "fixed_paise",
          amountPaise: 750000,
          percentageBps: null,
          startDate: "2027-01-05",
          endDate: "2027-01-15",
          priority: 1,
          isActive: true,
        },
      ],
    });
    expect(res.overridePricePaise).toBe(750000);
    expect(res.seasonalAdjustmentPaise).toBe(150000);
    expect(res.appliedPricingRuleIds).toEqual([2]);
  });

  it("falls back to package-wide override and orders conflicting overrides by priority DESC, id DESC", () => {
    const res = calculateLocalTourPrice({
      ...baseInput,
      seasonalRules: [
        {
          id: 10,
          vehicleId: null,
          name: "Low Priority",
          ruleType: "seasonal_override",
          adjustmentMode: "fixed_paise",
          amountPaise: 620000,
          percentageBps: null,
          startDate: "2027-01-01",
          endDate: "2027-01-31",
          priority: 5,
          isActive: true,
        },
        {
          id: 11,
          vehicleId: null,
          name: "Tie Priority Lower ID",
          ruleType: "seasonal_override",
          adjustmentMode: "fixed_paise",
          amountPaise: 680000,
          percentageBps: null,
          startDate: "2027-01-01",
          endDate: "2027-01-31",
          priority: 20,
          isActive: true,
        },
        {
          id: 12,
          vehicleId: null,
          name: "Tie Priority Higher ID",
          ruleType: "seasonal_override",
          adjustmentMode: "fixed_paise",
          amountPaise: 710000,
          percentageBps: null,
          startDate: "2027-01-01",
          endDate: "2027-01-31",
          priority: 20,
          isActive: true,
        },
      ],
    });
    expect(res.overridePricePaise).toBe(710000);
    expect(res.appliedPricingRuleIds).toEqual([12]);
  });

  it("applies surcharges before discounts using deterministic half-up integer bps rounding", () => {
    // half-up check: 10001 * 500 bps (5%) = 500.05 -> 500; 10010 * 500 bps = 500.5 -> 501
    expect(roundHalfUpBps(10001, 500)).toBe(500);
    expect(roundHalfUpBps(10010, 500)).toBe(501);

    // Base = 600,000 + Surcharge 10% (60,000) = 660,000
    // Discount 10% after surcharge = 66,000 => Net vehicle = 594,000
    // + 40,000 driverAllowance + 10,000 additionalCharges = 644,000
    const res = calculateLocalTourPrice({
      ...baseInput,
      seasonalRules: [
        {
          id: 21,
          vehicleId: null,
          name: "Weekend +10%",
          ruleType: "surcharge",
          adjustmentMode: "percentage_bps",
          amountPaise: null,
          percentageBps: 1000,
          startDate: "2027-01-01",
          endDate: "2027-01-31",
          priority: 1,
          isActive: true,
        },
        {
          id: 22,
          vehicleId: 7,
          name: "Ertiga -10%",
          ruleType: "discount",
          adjustmentMode: "percentage_bps",
          amountPaise: null,
          percentageBps: 1000,
          startDate: "2027-01-01",
          endDate: "2027-01-31",
          priority: 1,
          isActive: true,
        },
      ],
    });
    expect(res.surchargePaise).toBe(60000);
    expect(res.discountPaise).toBe(66000);
    expect(res.adjustedVehiclePaise).toBe(594000);
    expect(res.totalQuotedPaise).toBe(644000);
    expect(res.appliedPricingRuleIds).toEqual([21, 22]);
  });

  it("handles multi-day seasonal boundaries deterministically and records all applied rule IDs", () => {
    // 2-day trip: 2027-01-10 (surcharge +200,000 paise -> 800,000) & 2027-01-11 (normal 600,000)
    // Pro-rata surcharge average across 2 days = 100,000 => adjusted vehicle = 700,000 + 50,000 fees = 750,000
    const res = calculateLocalTourPrice({
      ...baseInput,
      travelDate: "2027-01-10",
      returnDate: "2027-01-11",
      seasonalRules: [
        {
          id: 31,
          vehicleId: null,
          name: "Jan 10 Peak",
          ruleType: "surcharge",
          adjustmentMode: "fixed_paise",
          amountPaise: 200000,
          percentageBps: null,
          startDate: "2027-01-10",
          endDate: "2027-01-10",
          priority: 1,
          isActive: true,
        },
        {
          id: 32,
          vehicleId: null,
          name: "Jan 11 Discount",
          ruleType: "discount",
          adjustmentMode: "fixed_paise",
          amountPaise: 100000,
          percentageBps: null,
          startDate: "2027-01-11",
          endDate: "2027-01-11",
          priority: 1,
          isActive: true,
        },
      ],
    });
    expect(res.tripDays).toBe(2);
    expect(res.surchargePaise).toBe(100000);
    expect(res.discountPaise).toBe(50000);
    expect(res.adjustedVehiclePaise).toBe(650000);
    expect(res.totalQuotedPaise).toBe(700000);
    expect(res.appliedPricingRuleIds).toEqual([31, 32]);
  });

  it("calculates fixed & per_person add-ons server-side and rejects invalid/inactive add-ons", () => {
    // 3 adults + 1 child = 4 passengers. Fixed Toll Pass (50000 * 2 = 100000) + Per-Person Guide (25000 * 4 = 100000) = 200000
    const res = calculateLocalTourPrice({
      ...baseInput,
      selectedAddons: [
        { addonId: 10, quantity: 2 },
        { addonId: 11, quantity: 1 },
      ],
    });
    expect(res.addonsTotalPaise).toBe(200000);
    expect(res.totalQuotedPaise).toBe(850000);

    expect(() =>
      calculateLocalTourPrice({
        ...baseInput,
        selectedAddons: [{ addonId: 12, quantity: 1 }],
      }),
    ).toThrow(/invalid or unavailable/i);

    expect(() =>
      calculateLocalTourPrice({
        ...baseInput,
        selectedAddons: [{ addonId: 13, quantity: 1 }],
      }),
    ).toThrow(/invalid or unavailable/i);
  });

  it("never allows final vehicle or quote price to become negative", () => {
    const res = calculateLocalTourPrice({
      ...baseInput,
      driverAllowancePaise: 0,
      additionalChargesPaise: 0,
      seasonalRules: [
        {
          id: 40,
          vehicleId: null,
          name: "Huge Discount",
          ruleType: "discount",
          adjustmentMode: "fixed_paise",
          amountPaise: 9999999,
          percentageBps: null,
          startDate: "2027-01-01",
          endDate: "2027-01-31",
          priority: 1,
          isActive: true,
        },
      ],
    });
    expect(res.discountPaise).toBe(600000);
    expect(res.adjustedVehiclePaise).toBe(0);
    expect(res.totalQuotedPaise).toBe(0);
  });
});

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)(
  "Phase 5 PostgreSQL Integration Tests — Live Supabase Workflow, Immutability & Auth",
  () => {
    const tag = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let pkgId = 0;
    let inactivePkgId = 0;
    let vehWagonRId = 0;
    let vehUnassignedId = 0;
    let hotelId = 0;
    let dayId = 0;
    let addonId = 0;
    let inactiveAddonId = 0;
    let enquiryId = 0;
    let unapprovedEnquiryId = 0;
    let createdBookingId = 0;

    beforeAll(async () => {
      const db = getDb();
      vi.spyOn(notifier, "notifyAdminLocalTourEnquiry").mockResolvedValue({
        sent: false,
        whatsappUrl: "https://wa.me/917709805086?text=test",
      });

      const [pkg] = await db
        .insert(schema.localTourPackages)
        .values({
          title: `Phase 5 PG Test Tour ${tag}`,
          slug: `phase5-pg-test-${tag}`,
          departureCity: "Pune",
          destination: "Shirdi",
          shortDescription: "Test tour",
          description: "Full description",
          durationDays: 2,
          durationNights: 1,
          totalDistanceKm: 400,
          inclusions: ["Private car"],
          exclusions: ["Meals"],
          isActive: true,
        })
        .returning();
      pkgId = pkg.id;

      const [inactivePkg] = await db
        .insert(schema.localTourPackages)
        .values({
          title: `Phase 5 Inactive Tour ${tag}`,
          slug: `phase5-inactive-${tag}`,
          departureCity: "Pune",
          destination: "Draft",
          durationDays: 1,
          durationNights: 0,
          isActive: false,
        })
        .returning();
      inactivePkgId = inactivePkg.id;

      const [v1] = await db
        .insert(schema.localTourVehicles)
        .values({
          name: `TestWagonR-${tag}`,
          category: "Hatchback",
          passengerCapacity: 4,
          luggageCapacity: 2,
          vehicleFeatures: ["AC"],
          isActive: true,
        })
        .returning();
      vehWagonRId = v1.id;

      const [v2] = await db
        .insert(schema.localTourVehicles)
        .values({
          name: `UnassignedSUV-${tag}`,
          category: "SUV",
          passengerCapacity: 7,
          luggageCapacity: 4,
          vehicleFeatures: ["AC"],
          isActive: true,
        })
        .returning();
      vehUnassignedId = v2.id;

      await db.insert(schema.localTourVehiclePricing).values({
        packageId: pkgId,
        vehicleId: vehWagonRId,
        basePricePaise: 800000,
        includedKm: 400,
        extraKmRatePaise: 1400,
        driverAllowancePaise: 50000,
        additionalChargesPaise: 0,
        isActive: true,
      });

      const [day] = await db
        .insert(schema.localTourItineraryDays)
        .values({
          packageId: pkgId,
          dayNumber: 1,
          title: "Day 1 Shirdi Drive",
          description: "Morning departure",
        })
        .returning();
      dayId = day.id;

      await db.insert(schema.localTourItineraryItems).values({
        itineraryDayId: dayId,
        title: "Sai Temple Darshan",
        location: "Shirdi",
        activityType: "sightseeing",
        displayOrder: 1,
      });

      const [hotel] = await db
        .insert(schema.localTourHotels)
        .values({
          name: `Test Shirdi Stay ${tag}`,
          location: "Shirdi",
          hotelCategory: "3 Star",
          isActive: true,
        })
        .returning();
      hotelId = hotel.id;

      await db.insert(schema.localTourPackageHotels).values({
        packageId: pkgId,
        hotelId,
        itineraryDayId: dayId,
        roomInformation: "Deluxe AC",
        checkInTime: "13:00",
        checkOutTime: "11:00",
        displayOrder: 1,
      });

      const [addon] = await db
        .insert(schema.localTourAddons)
        .values({
          packageId: pkgId,
          name: "VIP Darshan Assistance",
          pricePaise: 30000,
          pricingType: "per_person",
          isOptional: true,
          isActive: true,
        })
        .returning();
      addonId = addon.id;

      const [inactAddon] = await db
        .insert(schema.localTourAddons)
        .values({
          packageId: pkgId,
          name: "Disabled Addon",
          pricePaise: 10000,
          pricingType: "fixed",
          isOptional: true,
          isActive: false,
        })
        .returning();
      inactiveAddonId = inactAddon.id;
    }, 30000);

    afterAll(async () => {
      const db = getDb();
      const pkgIds = [pkgId, inactivePkgId].filter((id) => id > 0);
      const vehIds = [vehWagonRId, vehUnassignedId].filter((id) => id > 0);

      if (pkgIds.length > 0) {
        await db
          .delete(schema.localTourBookings)
          .where(inArray(schema.localTourBookings.packageId, pkgIds));
        await db
          .delete(schema.localTourEnquiries)
          .where(inArray(schema.localTourEnquiries.packageId, pkgIds));
        await db
          .delete(schema.localTourPackageHotels)
          .where(inArray(schema.localTourPackageHotels.packageId, pkgIds));
        await db
          .delete(schema.localTourItineraryDays)
          .where(inArray(schema.localTourItineraryDays.packageId, pkgIds));
        await db
          .delete(schema.localTourAddons)
          .where(inArray(schema.localTourAddons.packageId, pkgIds));
        await db
          .delete(schema.localTourSeasonalPricing)
          .where(inArray(schema.localTourSeasonalPricing.packageId, pkgIds));
        await db
          .delete(schema.localTourVehiclePricing)
          .where(inArray(schema.localTourVehiclePricing.packageId, pkgIds));
        await db
          .delete(schema.localTourPackages)
          .where(inArray(schema.localTourPackages.id, pkgIds));
      }
      if (vehIds.length > 0) {
        await db
          .delete(schema.localTourVehicles)
          .where(inArray(schema.localTourVehicles.id, vehIds));
      }
      if (hotelId > 0) {
        await db
          .delete(schema.localTourHotels)
          .where(eq(schema.localTourHotels.id, hotelId));
      }
      vi.restoreAllMocks();
    }, 30000);

    it("rejects inactive package, unassigned vehicle, passenger overflow, past dates, and inactive add-ons on calculatePrice/submitEnquiry", async () => {
      const pubCaller = appRouter.createCaller(makeCtx("public"));

      await expect(
        pubCaller.localTour.calculatePrice({
          packageId: inactivePkgId,
          vehicleId: vehWagonRId,
          travelDate: "2027-02-10",
          adults: 2,
          children: 0,
        }),
      ).rejects.toThrow(/not found or is not published/i);

      await expect(
        pubCaller.localTour.calculatePrice({
          packageId: pkgId,
          vehicleId: vehUnassignedId,
          travelDate: "2027-02-10",
          adults: 2,
          children: 0,
        }),
      ).rejects.toThrow(/not configured for this tour package/i);

      await expect(
        pubCaller.localTour.calculatePrice({
          packageId: pkgId,
          vehicleId: vehWagonRId,
          travelDate: "2027-02-10",
          adults: 4,
          children: 1,
        }),
      ).rejects.toThrow(/capacity of 4/i);

      await expect(
        pubCaller.localTour.calculatePrice({
          packageId: pkgId,
          vehicleId: vehWagonRId,
          travelDate: "2020-01-01",
          adults: 2,
          children: 0,
        }),
      ).rejects.toThrow(/past/i);

      await expect(
        pubCaller.localTour.calculatePrice({
          packageId: pkgId,
          vehicleId: vehWagonRId,
          travelDate: "2027-02-10",
          adults: 2,
          children: 0,
          selectedAddons: [{ addonId: inactiveAddonId, quantity: 1 }],
        }),
      ).rejects.toThrow(/invalid or unavailable/i);
    }, 30000);

    it("submits enquiry with authoritative pricing & itinerary snapshots, idempotency, and safe notification failure handling", async () => {
      const pubCaller = appRouter.createCaller(makeCtx("public"));
      const idempKey = `pg-enq-${tag}`;

      // Simulate SMTP/notifier throwing an error: enquiry must STILL commit cleanly!
      vi.mocked(notifier.notifyAdminLocalTourEnquiry).mockRejectedValueOnce(
        new Error("SMTP offline"),
      );

      // Base 800,000 + Driver 50,000 + (3 * 30,000 = 90,000) = 940,000 paise
      const submitRes = await pubCaller.localTour.submitEnquiry({
        packageId: pkgId,
        vehicleId: vehWagonRId,
        customerName: "Sneha Kulkarni",
        phone: "+91 9822011223",
        email: "",
        travelDate: "2027-02-10",
        returnDate: "2027-02-11",
        adults: 2,
        children: 1,
        pickupLocation: "Kothrud, Pune",
        selectedAddons: [{ addonId, quantity: 1 }],
        message: "Morning pickup",
        idempotencyKey: idempKey,
      });

      enquiryId = submitRes.enquiryId;
      expect(submitRes.status).toBe("new");
      expect(submitRes.indicativePricePaise).toBe(940000);
      expect(submitRes.duplicatePrevented).toBe(false);
      expect(submitRes.confirmationMessage).toBe(
        "Your enquiry has been received. Our team will confirm vehicle and hotel availability and share the final quotation.",
      );
      expect(submitRes.whatsappUrl).toContain("https://wa.me/");

      // Retry with same idempotencyKey returns existing enquiry without duplicating
      const retryRes = await pubCaller.localTour.submitEnquiry({
        packageId: pkgId,
        vehicleId: vehWagonRId,
        customerName: "Sneha Kulkarni",
        phone: "+91 9822011223",
        email: "",
        travelDate: "2027-02-10",
        returnDate: "2027-02-11",
        adults: 2,
        children: 1,
        pickupLocation: "Kothrud, Pune",
        selectedAddons: [{ addonId, quantity: 1 }],
        idempotencyKey: idempKey,
      });
      expect(retryRes.enquiryId).toBe(enquiryId);
      expect(retryRes.duplicatePrevented).toBe(true);

      // Create second unapproved enquiry to test approval gates
      const unapprovedRes = await pubCaller.localTour.submitEnquiry({
        packageId: pkgId,
        vehicleId: vehWagonRId,
        customerName: "Rohan Patil",
        phone: "9822099887",
        travelDate: "2027-03-01",
        adults: 2,
        children: 0,
        pickupLocation: "Wakad, Pune",
        idempotencyKey: `pg-enq-unapproved-${tag}`,
      });
      unapprovedEnquiryId = unapprovedRes.enquiryId;
    }, 20000);

    it("enforces admin role/permission checks on all enquiry & booking endpoints", async () => {
      const publicCaller = appRouter.createCaller(makeCtx("public"));
      const userCaller = appRouter.createCaller(makeCtx("user"));
      const subNoPermCaller = appRouter.createCaller(makeCtx("sub_leads_only"));
      const subLocalCaller = appRouter.createCaller(makeCtx("sub_local"));

      await expect(publicCaller.localTour.admin.listEnquiries()).rejects.toThrow();
      await expect(userCaller.localTour.admin.listEnquiries()).rejects.toThrow();
      await expect(
        subNoPermCaller.localTour.admin.listBookings(),
      ).rejects.toThrow(/permission/i);
      await expect(
        subNoPermCaller.localTour.admin.createBookingFromEnquiry({
          enquiryId,
        }),
      ).rejects.toThrow(/permission/i);

      const listRes = await subLocalCaller.localTour.admin.listEnquiries({
        search: tag.slice(0, 0) || "Sneha",
      });
      expect(listRes.items.some((i) => i.id === enquiryId)).toBe(true);

      // Verify public API never leaks enquiries/bookings
      const publicPkg = await publicCaller.localTour.getBySlug({
        slug: `phase5-pg-test-${tag}`,
      });
      expect("enquiries" in publicPkg).toBe(false);
      expect("bookings" in publicPkg).toBe(false);
    });

    it("blocks booking conversion before approval, creates booking after quote+availability approval, blocks duplicate conversion, and keeps snapshots immutable", async () => {
      const masterCaller = appRouter.createCaller(makeCtx("master_admin"));

      // Cannot convert unapproved enquiry
      await expect(
        masterCaller.localTour.admin.createBookingFromEnquiry({
          enquiryId: unapprovedEnquiryId,
        }),
      ).rejects.toThrow(/availability/i);

      // Cannot mark as 'quoted' without availability & quotedPricePaise
      await expect(
        masterCaller.localTour.admin.updateEnquiry({
          id: enquiryId,
          status: "quoted",
        }),
      ).rejects.toThrow(/availability/i);

      // Confirm availability + set confirmed agency quote
      await masterCaller.localTour.admin.updateEnquiry({
        id: enquiryId,
        status: "quoted",
        vehicleAvailabilityConfirmed: true,
        hotelAvailabilityConfirmed: true,
        quotedPricePaise: 915000,
        quoteAdjustmentReason: "₹250 loyalty discount applied",
        adminNotes: "Confirmed vehicle & Shirdi hotel; ₹250 goodwill discount applied.",
      });

      // Cannot convert before explicit customer acceptance
      await expect(
        masterCaller.localTour.admin.createBookingFromEnquiry({
          enquiryId,
        }),
      ).rejects.toThrow(/acceptance/i);

      // Record explicit customer acceptance
      await masterCaller.localTour.admin.recordQuoteDecision({
        enquiryId,
        decision: "accepted",
        acceptanceMethod: "whatsapp",
      });

      // Convert approved & accepted enquiry into booking request
      const bookingRes =
        await masterCaller.localTour.admin.createBookingFromEnquiry({
          enquiryId,
          idempotencyKey: `pg-bk-${tag}`,
        });
      createdBookingId = bookingRes.booking.id;
      expect(bookingRes.duplicatePrevented).toBe(false);
      expect(bookingRes.booking.quotedPricePaise).toBe(915000);
      expect(bookingRes.booking.bookingStatus).toBe("pending");
      expect(bookingRes.booking.paymentStatus).toBe("unpaid");
      expect(bookingRes.booking.finalPricePaise).toBeNull();
      expect(bookingRes.booking.itinerarySnapshot.days.length).toBe(1);
      expect(bookingRes.booking.itinerarySnapshot.hotels.length).toBe(1);

      // Duplicate conversion rejected with CONFLICT
      await expect(
        masterCaller.localTour.admin.createBookingFromEnquiry({
          enquiryId,
          idempotencyKey: `pg-bk-dup-${tag}`,
        }),
      ).rejects.toThrow(/already been converted/i);

      // Admin edits live catalog price, package title, and hotel name AFTER conversion
      const db = getDb();
      await db
        .update(schema.localTourPackages)
        .set({ title: `Edited Live Title ${tag}` })
        .where(eq(schema.localTourPackages.id, pkgId));
      await db
        .update(schema.localTourVehiclePricing)
        .set({ basePricePaise: 1500000 })
        .where(eq(schema.localTourVehiclePricing.packageId, pkgId));
      await db
        .update(schema.localTourHotels)
        .set({ name: `Edited Live Hotel ${tag}` })
        .where(eq(schema.localTourHotels.id, hotelId));

      // Existing booking retains original snapshot and quote immutably!
      const fetchedBooking = await masterCaller.localTour.admin.getBooking({
        id: createdBookingId,
      });
      expect(fetchedBooking.quotedPricePaise).toBe(915000);
      expect(fetchedBooking.pricingSnapshot.packageTitle).toBe(
        `Phase 5 PG Test Tour ${tag}`,
      );
      expect(fetchedBooking.pricingSnapshot.basePricePaise).toBe(800000);
      expect(fetchedBooking.itinerarySnapshot.hotels[0]?.hotelName).toBe(
        `Test Shirdi Stay ${tag}`,
      );

      // Booking status transitions enforced
      await masterCaller.localTour.admin.updateBooking({
        id: createdBookingId,
        bookingStatus: "cancelled",
        adminNotes: "Customer rescheduled.",
      });
      await expect(
        masterCaller.localTour.admin.updateBooking({
          id: createdBookingId,
          bookingStatus: "confirmed",
        }),
      ).rejects.toThrow(/cannot transition booking status/i);
    }, 20000);
  },
);
