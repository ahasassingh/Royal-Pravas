import { z } from "zod";
import { eq, desc } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { createRouter, publicQuery, adminQuery } from "../middleware.js";
import { getDb } from "../queries/connection.js";
import { notifier } from "../lib/notifier.js";
import { TRPCError } from "@trpc/server";
import { isDepartureExpiredIndia } from "../../contracts/package-trust.js";
import { isEnquiryOnlyModeEnabled } from "../lib/env.js";

export const bookingRouter = createRouter({
  create: publicQuery
    .input(
      z.object({
        packageId: z.number(),
        name: z.string().min(1),
        phone: z.string().min(1),
        email: z.string().email(),
        travelers: z.number().default(1),
      })
    )
    .mutation(async ({ input }) => {
      if (isEnquiryOnlyModeEnabled()) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "Online seat reservations are currently disabled. Please submit a trip enquiry and our team will assist you.",
        });
      }
      const db = getDb();
      const [pkg] = await db
        .select({
          id: schema.packages.id,
          departureDate: schema.packages.departureDate,
          isActive: schema.packages.isActive,
        })
        .from(schema.packages)
        .where(eq(schema.packages.id, input.packageId))
        .limit(1);
      if (!pkg || !pkg.isActive) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Package not found.",
        });
      }
      if (isDepartureExpiredIndia(pkg.departureDate)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "This departure date has already passed. Please enquire about future dates.",
        });
      }
      const insertData = {
        ...input,
        paymentStatus: "pending",
        bookingStatus: "pending",
        amountPaid: "0",
      };
      const result = await db
        .insert(schema.bookings)
        .values(insertData as schema.InsertBooking)
        .returning({ id: schema.bookings.id });
      return { id: result[0]?.id ?? 1 };
    }),

  list: adminQuery.query(async ({ ctx }) => {
    if (!ctx.user?.isMasterAdmin && !ctx.user?.permissions?.manageBookings) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Access Denied: You do not have permission to view bookings.",
      });
    }
    const db = getDb();
    return db
      .select({
        id: schema.bookings.id,
        packageId: schema.bookings.packageId,
        name: schema.bookings.name,
        phone: schema.bookings.phone,
        email: schema.bookings.email,
        travelers: schema.bookings.travelers,
        paymentStatus: schema.bookings.paymentStatus,
        razorpayOrderId: schema.bookings.razorpayOrderId,
        razorpayPaymentId: schema.bookings.razorpayPaymentId,
        amountPaid: schema.bookings.amountPaid,
        bookingStatus: schema.bookings.bookingStatus,
        createdAt: schema.bookings.createdAt,
        packageTitle: schema.packages.title,
        packageDestination: schema.packages.destination,
      })
      .from(schema.bookings)
      .leftJoin(schema.packages, eq(schema.bookings.packageId, schema.packages.id))
      .orderBy(desc(schema.bookings.createdAt));
  }),

  updateStatus: adminQuery
    .input(
      z.object({
        id: z.number(),
        status: z.enum(["pending", "confirmed", "cancelled"]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user?.isMasterAdmin && !ctx.user?.permissions?.manageBookings) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Access Denied: You do not have permission to manage bookings.",
        });
      }
      const db = getDb();
      await db
        .update(schema.bookings)
        .set({ bookingStatus: input.status })
        .where(eq(schema.bookings.id, input.id));
      return { success: true };
    }),

  verifyPayment: publicQuery
    .input(
      z.object({
        bookingId: z.number(),
        razorpayPaymentId: z.string(),
        razorpayOrderId: z.string(),
        razorpaySignature: z.string(),
        amount: z.string(),
      })
    )
    .mutation(async ({ input }: { input: { bookingId: number; razorpayPaymentId: string; razorpayOrderId: string; amount: string } }) => {
      const db = getDb();
      await db
        .update(schema.bookings)
        .set({
          paymentStatus: "paid",
          razorpayPaymentId: input.razorpayPaymentId,
          razorpayOrderId: input.razorpayOrderId,
          amountPaid: input.amount,
          bookingStatus: "confirmed",
         })
        .where(eq(schema.bookings.id, input.bookingId));

      const [booking] = await db
        .select()
        .from(schema.bookings)
        .where(eq(schema.bookings.id, input.bookingId))
        .limit(1);
      if (booking) {
        const [pkg] = await db
          .select()
          .from(schema.packages)
          .where(eq(schema.packages.id, booking.packageId))
          .limit(1);
        await notifier.sendBookingConfirmation({
          name: booking.name,
          email: booking.email,
          amountPaid: input.amount,
          travelers: booking.travelers,
        }, pkg?.title ?? `Package #${booking.packageId}`);
      }

      return { success: true };
    }),
});
