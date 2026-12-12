import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import type { TrpcContext } from "../context.js";
import { notifier } from "../lib/notifier.js";
import { getDb } from "../queries/connection.js";
import { appRouter } from "../router.js";

function makeCtx(
  role: "public" | "user" | "master_admin" | "sub_local" | "sub_leads_only",
): TrpcContext {
  const resHeaders = new Headers();
  if (role === "public") {
    return { req: {} as TrpcContext["req"], resHeaders, user: undefined };
  }
  return {
    req: {} as TrpcContext["req"],
    resHeaders,
    user: {
      id: 600,
      unionId: `union_p51_${role}`,
      name: `Phase51 ${role}`,
      email: `p51.${role}@royalpravas.in`,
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
    },
  };
}

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)(
  "Phase 5.1 Quote Acceptance, Final Snapshot Audit & Authoritative Pricing Verification",
  () => {
    const tag = `p51_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let pkgId = 0;
    let vehId = 0;
    let hotelId = 0;
    let enquiryId = 0;
    let bookingId = 0;

    beforeAll(async () => {
      const db = getDb();
      vi.spyOn(notifier, "notifyAdminLocalTourEnquiry").mockResolvedValue({
        sent: false,
        whatsappUrl: "https://wa.me/917709805086?text=p51",
      });

      const [pkg] = await db
        .insert(schema.localTourPackages)
        .values({
          title: `Pune to Nashik Audit ${tag}`,
          slug: `pune-to-nashik-${tag}`,
          departureCity: "Pune",
          destination: "Nashik",
          durationDays: 2,
          durationNights: 1,
          totalDistanceKm: 420,
          isActive: true,
        })
        .returning();
      pkgId = pkg.id;

      const [veh] = await db
        .insert(schema.localTourVehicles)
        .values({
          name: `Innova-${tag}`,
          category: "SUV",
          passengerCapacity: 6,
          luggageCapacity: 4,
          vehicleFeatures: ["AC"],
          isActive: true,
        })
        .returning();
      vehId = veh.id;

      await db.insert(schema.localTourVehiclePricing).values({
        packageId: pkgId,
        vehicleId: vehId,
        basePricePaise: 1000000, // ₹10,000
        includedKm: 420,
        extraKmRatePaise: 2000,
        driverAllowancePaise: 60000, // ₹600 from DB
        additionalChargesPaise: 25000, // ₹250 from DB
        isActive: true,
      });

      // Multi-day seasonal rule: Peak day 1 +₹2,000 surcharge
      await db.insert(schema.localTourSeasonalPricing).values({
        packageId: pkgId,
        vehicleId: vehId,
        name: "Nashik Festival Day 1",
        ruleType: "surcharge",
        adjustmentMode: "fixed_paise",
        amountPaise: 200000,
        startDate: "2027-04-10",
        endDate: "2027-04-10",
        priority: 10,
        isActive: true,
      });

      const [hotel] = await db
        .insert(schema.localTourHotels)
        .values({
          name: `Godavari Residency ${tag}`,
          location: "Nashik",
          isActive: true,
        })
        .returning();
      hotelId = hotel.id;

      await db.insert(schema.localTourPackageHotels).values({
        packageId: pkgId,
        hotelId,
        roomInformation: "Executive Twin",
        checkInTime: "12:00",
        checkOutTime: "10:00",
        displayOrder: 1,
      });
    }, 30000);

    afterAll(async () => {
      const db = getDb();
      if (pkgId > 0) {
        await db
          .delete(schema.localTourBookings)
          .where(inArray(schema.localTourBookings.packageId, [pkgId]));
        await db
          .delete(schema.localTourEnquiries)
          .where(inArray(schema.localTourEnquiries.packageId, [pkgId]));
        await db
          .delete(schema.localTourPackageHotels)
          .where(inArray(schema.localTourPackageHotels.packageId, [pkgId]));
        await db
          .delete(schema.localTourSeasonalPricing)
          .where(inArray(schema.localTourSeasonalPricing.packageId, [pkgId]));
        await db
          .delete(schema.localTourVehiclePricing)
          .where(inArray(schema.localTourVehiclePricing.packageId, [pkgId]));
        await db
          .delete(schema.localTourPackages)
          .where(inArray(schema.localTourPackages.id, [pkgId]));
      }
      if (vehId > 0) {
        await db
          .delete(schema.localTourVehicles)
          .where(eq(schema.localTourVehicles.id, vehId));
      }
      if (hotelId > 0) {
        await db
          .delete(schema.localTourHotels)
          .where(eq(schema.localTourHotels.id, hotelId));
      }
      vi.restoreAllMocks();
    }, 30000);

    it("verifies driverAllowance & additionalCharges come from trusted DB values, follows pro-rata multi-day policy, and ignores tampered client inputs", async () => {
      const pubCaller = appRouter.createCaller(makeCtx("public"));

      // Trip spans 2027-04-10 (Day 1: +200,000 surcharge) & 2027-04-11 (Day 2: +0 surcharge)
      // Pro-rata surcharge = 100,000 => vehicle 1,100,000 + DB driverAllowance 60,000 + DB additionalCharges 25,000 = 1,185,000
      const tamperedPayload = {
        packageId: pkgId,
        vehicleId: vehId,
        travelDate: "2027-04-10",
        returnDate: "2027-04-11",
        adults: 2,
        children: 0,
        driverAllowancePaise: 0,
        additionalChargesPaise: 0,
        totalQuotedPaise: 100,
      };

      const quote = await pubCaller.localTour.calculatePrice(tamperedPayload);
      expect(quote.driverAllowancePaise).toBe(60000);
      expect(quote.additionalChargesPaise).toBe(25000);
      expect(quote.surchargePaise).toBe(100000);
      expect(quote.adjustedVehiclePaise).toBe(1100000);
      expect(quote.totalQuotedPaise).toBe(1185000);
      expect(quote.multiDayPolicy).toBe("pro_rata_trip_days_half_up");
      expect(
        quote.adjustedVehiclePaise +
          quote.driverAllowancePaise +
          quote.additionalChargesPaise +
          quote.addonsTotalPaise,
      ).toBe(quote.totalQuotedPaise);
    });

    it("enforces quote acceptance workflow, rejects unauthorized acceptance, supports rejection & revised re-quoting, and preserves original indicative vs final booking snapshot", async () => {
      const pubCaller = appRouter.createCaller(makeCtx("public"));
      const userCaller = appRouter.createCaller(makeCtx("user"));
      const subNoPermCaller = appRouter.createCaller(makeCtx("sub_leads_only"));
      const subLocalCaller = appRouter.createCaller(makeCtx("sub_local"));
      const masterCaller = appRouter.createCaller(makeCtx("master_admin"));

      // 1. Customer submits enquiry (indicative = 1,185,000 paise)
      const submitted = await pubCaller.localTour.submitEnquiry({
        packageId: pkgId,
        vehicleId: vehId,
        customerName: "Vikram Joshi",
        phone: "+91 9823012345",
        email: "vikram@example.com",
        travelDate: "2027-04-10",
        returnDate: "2027-04-11",
        adults: 4,
        children: 0,
        pickupLocation: "Shivajinagar, Pune",
        idempotencyKey: `enq-${tag}`,
      });
      enquiryId = submitted.enquiryId;
      expect(submitted.indicativePricePaise).toBe(1185000);
      expect(submitted.pricingSnapshot?.totalQuotedPaise).toBe(1185000);

      // Unauthorized users cannot record quote decisions
      await expect(
        pubCaller.localTour.admin.recordQuoteDecision({
          enquiryId,
          decision: "accepted",
          acceptanceMethod: "whatsapp",
        }),
      ).rejects.toThrow();
      await expect(
        userCaller.localTour.admin.recordQuoteDecision({
          enquiryId,
          decision: "accepted",
          acceptanceMethod: "whatsapp",
        }),
      ).rejects.toThrow();
      await expect(
        subNoPermCaller.localTour.admin.recordQuoteDecision({
          enquiryId,
          decision: "accepted",
          acceptanceMethod: "whatsapp",
        }),
      ).rejects.toThrow(/permission/i);

      // Cannot record quote acceptance BEFORE availability confirmed & status = 'quoted'
      await expect(
        subLocalCaller.localTour.admin.recordQuoteDecision({
          enquiryId,
          decision: "accepted",
          acceptanceMethod: "whatsapp",
        }),
      ).rejects.toThrow(/quoted/i);

      // 2. Availability confirmed + first quote sent (status 'quoted')
      await subLocalCaller.localTour.admin.updateEnquiry({
        id: enquiryId,
        status: "quoted",
        vehicleAvailabilityConfirmed: true,
        hotelAvailabilityConfirmed: true,
        quotedPricePaise: 1250000,
        quoteAdjustmentReason: "High-demand Nashik room upgrade",
      });

      // Attempted conversion BEFORE customer acceptance is blocked
      await expect(
        subLocalCaller.localTour.admin.createBookingFromEnquiry({
          enquiryId,
        }),
      ).rejects.toThrow(/acceptance/i);

      // 3. Customer rejects initial quote
      const rejected = await subLocalCaller.localTour.admin.recordQuoteDecision({
        enquiryId,
        decision: "rejected",
        acceptanceMethod: "phone",
        rejectionReason: "Asked for ₹11,500 standard tariff.",
      });
      expect(rejected.quoteAcceptanceStatus).toBe("rejected");
      expect(rejected.quoteAcceptedAt).toBeNull();
      expect(rejected.quoteAcceptanceMethod).toBe("phone");
      expect(rejected.quoteAcceptanceRecordedBy).toBe("p51.sub_local@royalpravas.in");

      // Conversion of rejected quote fails
      await expect(
        masterCaller.localTour.admin.createBookingFromEnquiry({
          enquiryId,
        }),
      ).rejects.toThrow(/rejected/i);

      // Duplicate decision without revising quote fails
      await expect(
        masterCaller.localTour.admin.recordQuoteDecision({
          enquiryId,
          decision: "accepted",
          acceptanceMethod: "whatsapp",
        }),
      ).rejects.toThrow(/already been recorded/i);

      // 4. Admin revises quote to ₹11,500 (1,150,000 paise); acceptance resets to 'pending'
      const revised = await masterCaller.localTour.admin.updateEnquiry({
        id: enquiryId,
        status: "quoted",
        quotedPricePaise: 1150000,
        quoteAdjustmentReason: "Standard room category selected (-₹350 vs indicative).",
      });
      expect(revised.quoteAcceptanceStatus).toBe("pending");
      expect(revised.quoteAcceptedAt).toBeNull();

      // 5. Authorized admin records explicit customer acceptance
      const accepted = await subLocalCaller.localTour.admin.recordQuoteDecision({
        enquiryId,
        decision: "accepted",
        acceptanceMethod: "whatsapp",
      });
      expect(accepted.quoteAcceptanceStatus).toBe("accepted");
      expect(accepted.quoteAcceptedAt).toBeInstanceOf(Date);
      expect(accepted.quoteAcceptanceMethod).toBe("whatsapp");
      expect(accepted.quoteAcceptanceRecordedBy).toBe("p51.sub_local@royalpravas.in");

      // Duplicate acceptance blocked
      await expect(
        masterCaller.localTour.admin.recordQuoteDecision({
          enquiryId,
          decision: "accepted",
          acceptanceMethod: "email",
        }),
      ).rejects.toThrow(/already been recorded/i);

      // 6. Convert accepted enquiry -> booking request
      const converted =
        await masterCaller.localTour.admin.createBookingFromEnquiry({
          enquiryId,
          idempotencyKey: `bk-${tag}`,
        });
      bookingId = converted.booking.id;

      // Booking stores accepted final quotation AND retains original indicative total & delta
      expect(converted.booking.quotedPricePaise).toBe(1150000);
      expect(converted.booking.paymentStatus).toBe("unpaid");
      expect(converted.booking.bookingStatus).toBe("pending");
      expect(converted.booking.pricingSnapshot.indicativeTotalPaise).toBe(1185000);
      expect(converted.booking.pricingSnapshot.acceptedFinalPricePaise).toBe(1150000);
      expect(converted.booking.pricingSnapshot.totalQuotedPaise).toBe(1150000);
      expect(converted.booking.pricingSnapshot.quoteAdjustmentDeltaPaise).toBe(-35000);
      expect(converted.booking.pricingSnapshot.quoteAdjustmentReason).toBe(
        "Standard room category selected (-₹350 vs indicative).",
      );
      expect(converted.booking.pricingSnapshot.quoteAcceptanceStatus).toBe("accepted");
      expect(converted.booking.pricingSnapshot.quoteAcceptanceMethod).toBe("whatsapp");
      expect(converted.booking.pricingSnapshot.quoteAcceptanceRecordedBy).toBe(
        "p51.sub_local@royalpravas.in",
      );
      expect(converted.booking.pricingSnapshot.quoteAcceptedAt).toBeTruthy();
      expect(converted.booking.pricingSnapshot.quoteCreatedAt).toBeTruthy();

      // Duplicate conversion rejected
      await expect(
        masterCaller.localTour.admin.createBookingFromEnquiry({
          enquiryId,
          idempotencyKey: `bk-dup-${tag}`,
        }),
      ).rejects.toThrow(/already been converted/i);

      // Subsequent catalog edits cannot alter booking snapshot
      const db = getDb();
      await db
        .update(schema.localTourVehiclePricing)
        .set({ basePricePaise: 2500000, driverAllowancePaise: 99000 })
        .where(eq(schema.localTourVehiclePricing.packageId, pkgId));

      const reloaded = await masterCaller.localTour.admin.getBooking({
        id: bookingId,
      });
      expect(reloaded.quotedPricePaise).toBe(1150000);
      expect(reloaded.pricingSnapshot.basePricePaise).toBe(1000000);
      expect(reloaded.pricingSnapshot.driverAllowancePaise).toBe(60000);
      expect(reloaded.pricingSnapshot.indicativeTotalPaise).toBe(1185000);
    });
  },
);
