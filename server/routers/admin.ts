import { sql } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { createRouter, adminQuery } from "../middleware.js";
import { getDb } from "../queries/connection.js";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  listSubAdmins,
  addSubAdmin,
  updateSubAdminPermissions,
  removeSubAdmin,
} from "../queries/users.js";

export const adminRouter = createRouter({
  getMetrics: adminQuery.query(async ({ ctx }) => {
    // Sub-admins with lead/booking/package permissions can view metrics
    const user = ctx.user;
    if (!user?.isMasterAdmin && !user?.permissions?.manageBookings && !user?.permissions?.managePackages && !user?.permissions?.manageLeads) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You do not have permission to view dashboard metrics.",
      });
    }

    const db = getDb();

    const totalLeadsResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.leads);
    const totalLeads = totalLeadsResult[0]?.count ?? 0;

    const totalBookingsResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.bookings);
    const totalBookings = totalBookingsResult[0]?.count ?? 0;

    const pendingRequestsResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.leads)
      .where(sql`${schema.leads.status} = 'new'`);
    const pendingRequests = pendingRequestsResult[0]?.count ?? 0;

    const revenueResult = await db
      .select({ total: sql<number>`COALESCE(SUM(${schema.bookings.amountPaid}), 0)` })
      .from(schema.bookings)
      .where(sql`${schema.bookings.paymentStatus} = 'paid'`);
    const revenueCollected = revenueResult[0]?.total ?? 0;

    const activePackagesResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.packages)
      .where(sql`${schema.packages.isActive} = true`);
    const activePackages = activePackagesResult[0]?.count ?? 0;

    return {
      totalLeads,
      totalBookings,
      pendingRequests,
      revenueCollected,
      activePackages,
    };
  }),

  listSubAdmins: adminQuery.query(async ({ ctx }) => {
    if (!ctx.user?.isMasterAdmin) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only the Master Admin can manage sub-admins.",
      });
    }
    return await listSubAdmins();
  }),

  addSubAdmin: adminQuery
    .input(
      z.object({
        email: z.string().email(),
        permissions: z.object({
          managePackages: z.boolean().default(false),
          manageBookings: z.boolean().default(false),
          manageLeads: z.boolean().default(false),
          manageLocalTours: z.boolean().default(false),
        }),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user?.isMasterAdmin) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the Master Admin can manage sub-admins.",
        });
      }
      await addSubAdmin(input.email, input.permissions);
      return { success: true };
    }),

  updateSubAdminPermissions: adminQuery
    .input(
      z.object({
        email: z.string().email(),
        permissions: z.object({
          managePackages: z.boolean().optional(),
          manageBookings: z.boolean().optional(),
          manageLeads: z.boolean().optional(),
          manageLocalTours: z.boolean().optional(),
        }),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user?.isMasterAdmin) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the Master Admin can manage sub-admins.",
        });
      }
      const updated = await updateSubAdminPermissions(
        input.email,
        input.permissions,
      );
      if (!updated) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Sub-admin not found.",
        });
      }
      return updated;
    }),

  removeSubAdmin: adminQuery
    .input(
      z.object({
        email: z.string().email(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user?.isMasterAdmin) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the Master Admin can manage sub-admins.",
        });
      }
      await removeSubAdmin(input.email);
      return { success: true };
    }),
});
