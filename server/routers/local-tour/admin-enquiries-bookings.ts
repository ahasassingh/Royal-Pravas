import { TRPCError } from "@trpc/server";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import * as schema from "../../../db/schema.js";
import type {
  LocalTourItinerarySnapshot,
  LocalTourPricingSnapshot,
} from "../../../db/schema.js";
import { notifier } from "../../lib/notifier.js";
import { localToursAdminQuery } from "../../middleware.js";
import { getDb } from "../../queries/connection.js";
import { escapeIlikePattern, handleLocalTourDbError } from "./errors.js";
import { buildPackageItinerarySnapshot } from "./pricing-engine.js";
import {
  bookingIdInput,
  createBookingFromEnquiryInput,
  enquiryIdInput,
  listAdminBookingsInput,
  listAdminEnquiriesInput,
  recordQuoteDecisionInput,
  updateBookingInput,
  updateEnquiryInput,
} from "./schemas.js";

const ALLOWED_ENQUIRY_TRANSITIONS: Record<string, string[]> = {
  new: ["new", "contacted", "quoted", "closed"],
  contacted: ["contacted", "quoted", "closed"],
  quoted: ["contacted", "quoted", "closed"],
  closed: ["new", "contacted", "closed"],
  converted: ["converted"],
};

const ALLOWED_BOOKING_TRANSITIONS: Record<string, string[]> = {
  pending: ["pending", "confirmed", "cancelled"],
  confirmed: ["confirmed", "completed", "cancelled"],
  cancelled: ["cancelled"],
  completed: ["completed"],
};

function freezeSnapshot<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export const adminEnquiryAndBookingProcedures = {
  listEnquiries: localToursAdminQuery
    .input(listAdminEnquiriesInput)
    .query(async ({ input }) => {
      const db = getDb();
      const conditions = [];

      if (input.status !== "all") {
        conditions.push(eq(schema.localTourEnquiries.status, input.status));
      }
      if (input.packageId) {
        conditions.push(eq(schema.localTourEnquiries.packageId, input.packageId));
      }
      if (input.search) {
        const pattern = `%${escapeIlikePattern(input.search)}%`;
        const searchCond = or(
          ilike(schema.localTourEnquiries.customerName, pattern),
          ilike(schema.localTourEnquiries.phone, pattern),
          ilike(schema.localTourEnquiries.email, pattern),
          ilike(schema.localTourEnquiries.pickupLocation, pattern),
        );
        if (searchCond) conditions.push(searchCond);
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      const offset = (input.page - 1) * input.limit;

      const [rows, countRows] = await Promise.all([
        db
          .select({
            enquiry: schema.localTourEnquiries,
            packageTitle: schema.localTourPackages.title,
            packageSlug: schema.localTourPackages.slug,
            vehicleName: schema.localTourVehicles.name,
            vehicleCategory: schema.localTourVehicles.category,
            bookingId: schema.localTourBookings.id,
          })
          .from(schema.localTourEnquiries)
          .leftJoin(
            schema.localTourPackages,
            eq(schema.localTourEnquiries.packageId, schema.localTourPackages.id),
          )
          .leftJoin(
            schema.localTourVehicles,
            eq(
              schema.localTourEnquiries.selectedVehicleId,
              schema.localTourVehicles.id,
            ),
          )
          .leftJoin(
            schema.localTourBookings,
            eq(schema.localTourBookings.enquiryId, schema.localTourEnquiries.id),
          )
          .where(whereClause)
          .orderBy(desc(schema.localTourEnquiries.createdAt))
          .limit(input.limit)
          .offset(offset),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.localTourEnquiries)
          .where(whereClause),
      ]);

      const total = countRows[0]?.count ?? 0;
      return {
        items: rows.map((r) => ({
          ...r.enquiry,
          packageTitle: r.packageTitle ?? r.enquiry.pricingSnapshot?.packageTitle ?? "Local Tour",
          packageSlug: r.packageSlug ?? r.enquiry.pricingSnapshot?.packageSlug ?? null,
          vehicleName: r.vehicleName ?? r.enquiry.pricingSnapshot?.vehicleName ?? null,
          vehicleCategory: r.vehicleCategory ?? r.enquiry.pricingSnapshot?.vehicleCategory ?? null,
          convertedBookingId: r.bookingId ?? null,
        })),
        total,
        page: input.page,
        limit: input.limit,
        totalPages: Math.max(1, Math.ceil(total / input.limit)),
      };
    }),

  getEnquiry: localToursAdminQuery
    .input(enquiryIdInput)
    .query(async ({ input }) => {
      const db = getDb();
      const rows = await db
        .select({
          enquiry: schema.localTourEnquiries,
          packageTitle: schema.localTourPackages.title,
          packageSlug: schema.localTourPackages.slug,
          vehicleName: schema.localTourVehicles.name,
          bookingId: schema.localTourBookings.id,
        })
        .from(schema.localTourEnquiries)
        .leftJoin(
          schema.localTourPackages,
          eq(schema.localTourEnquiries.packageId, schema.localTourPackages.id),
        )
        .leftJoin(
          schema.localTourVehicles,
          eq(
            schema.localTourEnquiries.selectedVehicleId,
            schema.localTourVehicles.id,
          ),
        )
        .leftJoin(
          schema.localTourBookings,
          eq(schema.localTourBookings.enquiryId, schema.localTourEnquiries.id),
        )
        .where(eq(schema.localTourEnquiries.id, input.id))
        .limit(1);

      const row = rows[0];
      if (!row) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Local tour enquiry not found.",
        });
      }

      return {
        ...row.enquiry,
        packageTitle:
          row.packageTitle ??
          row.enquiry.pricingSnapshot?.packageTitle ??
          "Local Tour",
        packageSlug:
          row.packageSlug ?? row.enquiry.pricingSnapshot?.packageSlug ?? null,
        vehicleName:
          row.vehicleName ?? row.enquiry.pricingSnapshot?.vehicleName ?? null,
        convertedBookingId: row.bookingId ?? null,
      };
    }),

  updateEnquiry: localToursAdminQuery
    .input(updateEnquiryInput)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const existingRows = await db
        .select()
        .from(schema.localTourEnquiries)
        .where(eq(schema.localTourEnquiries.id, input.id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Local tour enquiry not found.",
        });
      }

      if (existing.status === "converted") {
        const attemptingLockedChange =
          input.status !== undefined ||
          input.vehicleAvailabilityConfirmed !== undefined ||
          input.hotelAvailabilityConfirmed !== undefined ||
          input.quotedPricePaise !== undefined ||
          input.quoteAdjustmentReason !== undefined;
        if (attemptingLockedChange) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Converted enquiries are locked; availability and confirmed quotation cannot be altered after booking creation.",
          });
        }
      }

      const nextStatus = input.status ?? existing.status;
      const allowedNext = ALLOWED_ENQUIRY_TRANSITIONS[existing.status] ?? [];
      if (!allowedNext.includes(nextStatus)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Cannot transition enquiry status from '${existing.status}' to '${nextStatus}'.`,
        });
      }

      const nextVehicleConfirmed =
        input.vehicleAvailabilityConfirmed ??
        existing.vehicleAvailabilityConfirmed;
      const nextHotelConfirmed =
        input.hotelAvailabilityConfirmed ?? existing.hotelAvailabilityConfirmed;
      const nextQuotedPricePaise =
        input.quotedPricePaise !== undefined
          ? input.quotedPricePaise
          : existing.quotedPricePaise;

      if (nextStatus === "quoted") {
        if (!nextVehicleConfirmed || !nextHotelConfirmed) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Both vehicle availability and hotel availability must be confirmed before setting status to 'quoted'.",
          });
        }
        if (nextQuotedPricePaise === null) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Set a valid quotedPricePaise before marking the enquiry as quoted.",
          });
        }
      }

      const updates: Partial<typeof schema.localTourEnquiries.$inferInsert> = {};
      if (input.status !== undefined) updates.status = input.status;
      if (input.adminNotes !== undefined) updates.adminNotes = input.adminNotes;
      if (input.vehicleAvailabilityConfirmed !== undefined) {
        updates.vehicleAvailabilityConfirmed =
          input.vehicleAvailabilityConfirmed;
      }
      if (input.hotelAvailabilityConfirmed !== undefined) {
        updates.hotelAvailabilityConfirmed = input.hotelAvailabilityConfirmed;
      }
      if (input.quoteAdjustmentReason !== undefined) {
        updates.quoteAdjustmentReason = input.quoteAdjustmentReason;
      }
      if (input.quotedPricePaise !== undefined) {
        updates.quotedPricePaise = input.quotedPricePaise;
        updates.quoteConfirmedAt =
          input.quotedPricePaise !== null ? new Date() : null;
        if (input.quotedPricePaise !== existing.quotedPricePaise) {
          // Any change to quoted price invalidates any earlier customer quote decision
          updates.quoteAcceptanceStatus = "pending";
          updates.quoteAcceptedAt = null;
          updates.quoteAcceptanceMethod = null;
          updates.quoteAcceptanceRecordedBy = null;
          updates.quoteRejectionReason = null;
        }
      }

      if (nextVehicleConfirmed && nextHotelConfirmed) {
        if (!existing.availabilityConfirmedAt) {
          updates.availabilityConfirmedAt = new Date();
          updates.availabilityConfirmedBy = ctx.user.email;
        }
      } else {
        updates.availabilityConfirmedAt = null;
        updates.availabilityConfirmedBy = null;
      }

      if (Object.keys(updates).length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No fields provided to update.",
        });
      }

      try {
        const updated = await db
          .update(schema.localTourEnquiries)
          .set(updates)
          .where(eq(schema.localTourEnquiries.id, input.id))
          .returning();
        return updated[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to update local tour enquiry.");
      }
    }),

  recordQuoteDecision: localToursAdminQuery
    .input(recordQuoteDecisionInput)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const existingRows = await db
        .select()
        .from(schema.localTourEnquiries)
        .where(eq(schema.localTourEnquiries.id, input.enquiryId))
        .limit(1);
      const enquiry = existingRows[0];
      if (!enquiry) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Local tour enquiry not found.",
        });
      }

      if (enquiry.status === "converted") {
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "Cannot modify quotation acceptance after booking request has been created.",
        });
      }

      if (
        enquiry.status !== "quoted" ||
        !enquiry.vehicleAvailabilityConfirmed ||
        !enquiry.hotelAvailabilityConfirmed ||
        enquiry.quotedPricePaise === null
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Availability must be confirmed and the quotation sent (status 'quoted' with final quoted price) before recording customer acceptance.",
        });
      }

      if (enquiry.quoteAcceptanceStatus !== "pending") {
        throw new TRPCError({
          code: "CONFLICT",
          message: `Quotation decision ('${enquiry.quoteAcceptanceStatus}') has already been recorded. Update the quotation first if issuing a revised quote.`,
        });
      }

      try {
        const updated = await db
          .update(schema.localTourEnquiries)
          .set({
            quoteAcceptanceStatus: input.decision,
            quoteAcceptedAt: input.decision === "accepted" ? new Date() : null,
            quoteAcceptanceMethod: input.acceptanceMethod,
            quoteAcceptanceRecordedBy: ctx.user.email,
            quoteRejectionReason:
              input.decision === "rejected"
                ? (input.rejectionReason?.trim() || null)
                : null,
          })
          .where(eq(schema.localTourEnquiries.id, enquiry.id))
          .returning();
        return updated[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to record quotation decision.");
      }
    }),

  createBookingFromEnquiry: localToursAdminQuery
    .input(createBookingFromEnquiryInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const idempotencyKey = input.idempotencyKey?.trim() || null;

      if (idempotencyKey) {
        const existingByKey = await db
          .select()
          .from(schema.localTourBookings)
          .where(eq(schema.localTourBookings.idempotencyKey, idempotencyKey))
          .limit(1);
        if (existingByKey[0]) {
          return { booking: existingByKey[0], duplicatePrevented: true };
        }
      }

      try {
        const createdBooking = await db.transaction(async (tx) => {
          const enquiryRows = await tx
            .select()
            .from(schema.localTourEnquiries)
            .where(eq(schema.localTourEnquiries.id, input.enquiryId))
            .limit(1);
          const enquiry = enquiryRows[0];
          if (!enquiry) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Enquiry not found.",
            });
          }

          if (enquiry.isCustomized) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "Customized Local Tour enquiries cannot be converted using the legacy fixed-package booking workflow.",
            });
          }

          if (enquiry.status === "converted") {
            throw new TRPCError({
              code: "CONFLICT",
              message: "This enquiry has already been converted to a booking request.",
            });
          }

          const existingForEnquiry = await tx
            .select({ id: schema.localTourBookings.id })
            .from(schema.localTourBookings)
            .where(eq(schema.localTourBookings.enquiryId, enquiry.id))
            .limit(1);
          if (existingForEnquiry[0]) {
            throw new TRPCError({
              code: "CONFLICT",
              message: "A booking request already exists for this enquiry.",
            });
          }

          if (!enquiry.selectedVehicleId || !enquiry.travelDate) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "Enquiry must specify a vehicle and travel date before booking creation.",
            });
          }
          if (!enquiry.pickupLocation?.trim()) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "Enquiry must specify a pickup location before booking creation.",
            });
          }
          if (
            !enquiry.vehicleAvailabilityConfirmed ||
            !enquiry.hotelAvailabilityConfirmed
          ) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "Both vehicle availability and hotel availability must be confirmed before creating a booking request.",
            });
          }
          if (
            enquiry.status !== "quoted" ||
            enquiry.quotedPricePaise === null ||
            enquiry.quotedPricePaise < 0
          ) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "Enquiry must have a confirmed final quotation and status 'quoted' before creating a booking request.",
            });
          }
          if (enquiry.quoteAcceptanceStatus === "rejected") {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "This quotation was rejected by the customer and cannot be converted into a booking request.",
            });
          }
          if (
            enquiry.quoteAcceptanceStatus !== "accepted" ||
            !enquiry.quoteAcceptedAt
          ) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "Explicit customer quote acceptance must be recorded before creating a booking request.",
            });
          }

          const pkgRows = await tx
            .select()
            .from(schema.localTourPackages)
            .where(eq(schema.localTourPackages.id, enquiry.packageId))
            .limit(1);
          const pkg = pkgRows[0];

          const itinerarySnapshot: LocalTourItinerarySnapshot =
            enquiry.itinerarySnapshot
              ? freezeSnapshot(enquiry.itinerarySnapshot)
              : await buildPackageItinerarySnapshot(tx, enquiry.packageId);

          const baseSnapshot: LocalTourPricingSnapshot =
            enquiry.pricingSnapshot
              ? freezeSnapshot(enquiry.pricingSnapshot)
              : {
                  packageId: enquiry.packageId,
                  packageTitle: pkg?.title ?? "Local Tour",
                  vehicleId: enquiry.selectedVehicleId,
                  vehicleName: "Assigned Vehicle",
                  basePricePaise: enquiry.quotedPricePaise,
                  includedKm: 0,
                  extraKmRatePaise: 0,
                  driverAllowancePaise: 0,
                  additionalChargesPaise: 0,
                  indicativeTotalPaise:
                    enquiry.indicativePricePaise ?? enquiry.quotedPricePaise,
                  totalQuotedPaise: enquiry.quotedPricePaise,
                  currency: "INR",
                  capturedAt: new Date().toISOString(),
                };

          const originalIndicativePaise =
            baseSnapshot.indicativeTotalPaise ??
            enquiry.indicativePricePaise ??
            baseSnapshot.totalQuotedPaise;

          const frozenPricingSnapshot: LocalTourPricingSnapshot = {
            ...baseSnapshot,
            indicativeTotalPaise: originalIndicativePaise,
            acceptedFinalPricePaise: enquiry.quotedPricePaise,
            totalQuotedPaise: enquiry.quotedPricePaise,
            quoteAdjustmentDeltaPaise:
              enquiry.quotedPricePaise - originalIndicativePaise,
            quoteAdjustmentReason: enquiry.quoteAdjustmentReason ?? null,
            quoteCreatedAt: enquiry.quoteConfirmedAt
              ? enquiry.quoteConfirmedAt.toISOString()
              : null,
            quoteAcceptanceStatus: "accepted",
            quoteAcceptedAt: enquiry.quoteAcceptedAt.toISOString(),
            quoteAcceptanceMethod: enquiry.quoteAcceptanceMethod ?? null,
            quoteAcceptanceRecordedBy: enquiry.quoteAcceptanceRecordedBy ?? null,
            capturedAt: baseSnapshot.capturedAt || new Date().toISOString(),
          };

          const inserted = await tx
            .insert(schema.localTourBookings)
            .values({
              enquiryId: enquiry.id,
              packageId: enquiry.packageId,
              selectedVehicleId: enquiry.selectedVehicleId,
              customerName: enquiry.customerName,
              phone: enquiry.phone,
              email: enquiry.email,
              travelDate: enquiry.travelDate,
              returnDate: enquiry.returnDate,
              adults: enquiry.adults,
              children: enquiry.children,
              passengerCount: enquiry.passengerCount,
              pickupLocation: enquiry.pickupLocation.trim(),
              totalDistanceKm: pkg?.totalDistanceKm ?? null,
              quotedPricePaise: enquiry.quotedPricePaise,
              finalPricePaise: null,
              bookingStatus: "pending",
              paymentStatus: "unpaid",
              itinerarySnapshot,
              pricingSnapshot: frozenPricingSnapshot,
              idempotencyKey,
              customerNotes: input.customerNotes ?? enquiry.message ?? null,
              adminNotes: input.adminNotes ?? enquiry.adminNotes ?? null,
            })
            .returning();

          await tx
            .update(schema.localTourEnquiries)
            .set({ status: "converted" })
            .where(eq(schema.localTourEnquiries.id, enquiry.id));

          return inserted[0];
        });

        return { booking: createdBooking, duplicatePrevented: false };
      } catch (err) {
        handleLocalTourDbError(err, "Failed to create booking request.");
      }
    }),

  listBookings: localToursAdminQuery
    .input(listAdminBookingsInput)
    .query(async ({ input }) => {
      const db = getDb();
      const conditions = [];

      if (input.bookingStatus !== "all") {
        conditions.push(
          eq(schema.localTourBookings.bookingStatus, input.bookingStatus),
        );
      }
      if (input.packageId) {
        conditions.push(eq(schema.localTourBookings.packageId, input.packageId));
      }
      if (input.search) {
        const pattern = `%${escapeIlikePattern(input.search)}%`;
        const searchCond = or(
          ilike(schema.localTourBookings.customerName, pattern),
          ilike(schema.localTourBookings.phone, pattern),
          ilike(schema.localTourBookings.email, pattern),
          ilike(schema.localTourBookings.pickupLocation, pattern),
        );
        if (searchCond) conditions.push(searchCond);
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      const offset = (input.page - 1) * input.limit;

      const [rows, countRows] = await Promise.all([
        db
          .select({
            booking: schema.localTourBookings,
            packageTitle: schema.localTourPackages.title,
            vehicleName: schema.localTourVehicles.name,
          })
          .from(schema.localTourBookings)
          .leftJoin(
            schema.localTourPackages,
            eq(schema.localTourBookings.packageId, schema.localTourPackages.id),
          )
          .leftJoin(
            schema.localTourVehicles,
            eq(
              schema.localTourBookings.selectedVehicleId,
              schema.localTourVehicles.id,
            ),
          )
          .where(whereClause)
          .orderBy(desc(schema.localTourBookings.createdAt))
          .limit(input.limit)
          .offset(offset),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.localTourBookings)
          .where(whereClause),
      ]);

      const total = countRows[0]?.count ?? 0;
      return {
        items: rows.map((r) => ({
          ...r.booking,
          packageTitle:
            r.booking.pricingSnapshot?.packageTitle ??
            r.packageTitle ??
            "Local Tour",
          vehicleName:
            r.booking.pricingSnapshot?.vehicleName ??
            r.vehicleName ??
            "Vehicle",
        })),
        total,
        page: input.page,
        limit: input.limit,
        totalPages: Math.max(1, Math.ceil(total / input.limit)),
      };
    }),

  getBooking: localToursAdminQuery
    .input(bookingIdInput)
    .query(async ({ input }) => {
      const db = getDb();
      const rows = await db
        .select()
        .from(schema.localTourBookings)
        .where(eq(schema.localTourBookings.id, input.id))
        .limit(1);
      const booking = rows[0];
      if (!booking) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Local tour booking request not found.",
        });
      }
      return booking;
    }),

  updateBooking: localToursAdminQuery
    .input(updateBookingInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const existingRows = await db
        .select()
        .from(schema.localTourBookings)
        .where(eq(schema.localTourBookings.id, input.id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Local tour booking request not found.",
        });
      }

      const updates: Partial<typeof schema.localTourBookings.$inferInsert> = {};

      if (input.bookingStatus !== undefined) {
        const allowed = ALLOWED_BOOKING_TRANSITIONS[existing.bookingStatus] ?? [];
        if (!allowed.includes(input.bookingStatus)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Cannot transition booking status from '${existing.bookingStatus}' to '${input.bookingStatus}'.`,
          });
        }
        updates.bookingStatus = input.bookingStatus;
      }

      if (input.customerNotes !== undefined) {
        updates.customerNotes = input.customerNotes;
      }
      if (input.adminNotes !== undefined) {
        updates.adminNotes = input.adminNotes;
      }

      if (Object.keys(updates).length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No allowed fields provided to update.",
        });
      }

      // Snapshots, quotedPricePaise, finalPricePaise, and paymentStatus are intentionally immutable here.
      try {
        const updated = await db
          .update(schema.localTourBookings)
          .set(updates)
          .where(eq(schema.localTourBookings.id, input.id))
          .returning();
        return updated[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to update booking request.");
      }
    }),

  retryCustomEnquiryNotification: localToursAdminQuery
    .input(enquiryIdInput)
    .mutation(async ({ input }) => {
      const db = getDb();

      // Atomic conditional claim prevents concurrent retry races from sending duplicates
      const claimed = await db
        .update(schema.localTourEnquiries)
        .set({
          notificationStatus: "sending",
          notificationError: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.localTourEnquiries.id, input.id),
            inArray(schema.localTourEnquiries.notificationStatus, [
              "pending",
              "failed",
            ]),
          ),
        )
        .returning();

      const enquiry = claimed[0];
      if (!enquiry) {
        const [existing] = await db
          .select({
            id: schema.localTourEnquiries.id,
            notificationStatus: schema.localTourEnquiries.notificationStatus,
          })
          .from(schema.localTourEnquiries)
          .where(eq(schema.localTourEnquiries.id, input.id))
          .limit(1);

        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Local tour enquiry not found.",
          });
        }
        if (existing.notificationStatus === "sent") {
          return {
            status: "already_sent" as const,
            enquiryId: existing.id,
            notificationStatus: "sent" as const,
          };
        }
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "Notification dispatch is already in progress for this enquiry.",
        });
      }

      const [pkg] = await db
        .select({ title: schema.localTourPackages.title })
        .from(schema.localTourPackages)
        .where(eq(schema.localTourPackages.id, enquiry.packageId))
        .limit(1);

      let vehicleName = "To be confirmed";
      if (enquiry.selectedVehicleId) {
        const [veh] = await db
          .select({ name: schema.localTourVehicles.name })
          .from(schema.localTourVehicles)
          .where(eq(schema.localTourVehicles.id, enquiry.selectedVehicleId))
          .limit(1);
        if (veh) vehicleName = veh.name;
      }

      try {
        await notifier.notifyAdminLocalTourEnquiry({
          enquiryId: enquiry.id,
          customerName: enquiry.customerName,
          phone: enquiry.phone,
          email: enquiry.email,
          packageTitle: pkg?.title
            ? enquiry.isCustomized
              ? `${pkg.title} (Customized ${enquiry.recommendedDays ?? 1}D/${enquiry.recommendedNights ?? 0}N)`
              : pkg.title
            : `Local Tour #${enquiry.packageId}`,
          vehicleName,
          travelDate: enquiry.travelDate ?? "TBD",
          returnDate: enquiry.returnDate ?? enquiry.travelDate ?? "TBD",
          passengerCount:
            enquiry.passengerCount ??
            (enquiry.adults ?? 0) + (enquiry.children ?? 0),
          pickupLocation: enquiry.pickupLocation ?? "TBD",
          indicativePricePaise: enquiry.indicativePricePaise ?? 0,
        });

        await db
          .update(schema.localTourEnquiries)
          .set({
            notificationStatus: "sent",
            notificationError: null,
            updatedAt: new Date(),
          })
          .where(eq(schema.localTourEnquiries.id, enquiry.id));

        return {
          status: "sent" as const,
          enquiryId: enquiry.id,
          notificationStatus: "sent" as const,
        };
      } catch (notifyErr) {
        const errMsg =
          notifyErr instanceof Error ? notifyErr.message : String(notifyErr);
        await db
          .update(schema.localTourEnquiries)
          .set({
            notificationStatus: "failed",
            notificationError: errMsg.slice(0, 1000),
            updatedAt: new Date(),
          })
          .where(eq(schema.localTourEnquiries.id, enquiry.id));

        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Notification retry failed: ${errMsg}`,
        });
      }
    }),

  saveAgencyCustomRevision: localToursAdminQuery
    .input(
      z.object({
        id: z.number().int().positive(),
        agencyRevisionNotes: z.string().trim().max(4000).nullable().optional(),
        agencyRevisedItinerarySnapshot: z
          .record(z.string(), z.unknown())
          .nullable()
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const [existing] = await db
        .select({
          id: schema.localTourEnquiries.id,
          isCustomized: schema.localTourEnquiries.isCustomized,
        })
        .from(schema.localTourEnquiries)
        .where(eq(schema.localTourEnquiries.id, input.id))
        .limit(1);

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Local tour enquiry not found.",
        });
      }
      if (!existing.isCustomized) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Agency custom itinerary revisions only apply to customized enquiries.",
        });
      }

      const updates: Partial<typeof schema.localTourEnquiries.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (input.agencyRevisionNotes !== undefined) {
        updates.agencyRevisionNotes = input.agencyRevisionNotes;
      }
      if (input.agencyRevisedItinerarySnapshot !== undefined) {
        updates.agencyRevisedItinerarySnapshot =
          input.agencyRevisedItinerarySnapshot;
      }

      const updated = await db
        .update(schema.localTourEnquiries)
        .set(updates)
        .where(eq(schema.localTourEnquiries.id, input.id))
        .returning();

      return updated[0];
    }),
};
