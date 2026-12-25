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
import {
  env,
  getGeminiApiKey,
  getGeminiModel,
  getLocalTourRoutingProvider,
  getOrsApiKey,
  isEnquiryOnlyModeEnabled,
  isLocalTourCustomerPricingEnabled,
  isLocalTourDynamicRoutingEnabled,
} from "../lib/env.js";
import { buildAdminDashboardSummary } from "../lib/admin-dashboard.js";
import {
  getUnifiedEnquiryDetail,
  listUnifiedEnquiriesInput,
  queryUnifiedEnquiries,
} from "../lib/unified-enquiries.js";
import {
  getUnifiedBookingDetail,
  queryUnifiedBookings,
} from "../lib/unified-bookings.js";
import { listUnifiedBookingsInputSchema } from "../../contracts/unified-booking.js";
import {
  DIAGNOSTIC_SERVICE_IDS,
  getLocalTourHealthSummary,
  getServiceDiagnosticsSnapshot,
  runSingleServiceDiagnostic,
} from "../lib/admin-diagnostics.js";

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
      if (
        ctx.user.email &&
        input.email.toLowerCase().trim() === ctx.user.email.toLowerCase().trim()
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Master Admin account cannot be added or downgraded as a sub-admin.",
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
      if (
        ctx.user.email &&
        input.email.toLowerCase().trim() === ctx.user.email.toLowerCase().trim()
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cannot remove the active Master Admin account.",
        });
      }
      await removeSubAdmin(input.email);
      return { success: true };
    }),

  getSettingsSummary: adminQuery.query(async ({ ctx }) => {
    if (!ctx.user?.isMasterAdmin) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only the Master Admin can view system configuration status.",
      });
    }

    return {
      managedNote: "Managed through deployment settings",
      enquiryOnlyMode: isEnquiryOnlyModeEnabled(),
      onlinePaymentsEnabled: !isEnquiryOnlyModeEnabled(),
      supabaseAuth: env.supabaseUrl && env.supabaseAnonKey ? "Configured" : "Not configured",
      database: env.databaseUrl ? "Configured" : "Not configured",
      smtpNotifications: env.smtpUser && env.smtpPass ? "Configured" : "Not configured",
      adminNotificationRecipientConfigured: Boolean(env.smtpTo),
      aiPlanner: {
        status: getGeminiApiKey() ? "Configured" : "Not configured",
        model: getGeminiModel(),
      },
      localToursRouting: {
        provider: getLocalTourRoutingProvider().toUpperCase(),
        dynamicRoutingEnabled: isLocalTourDynamicRoutingEnabled(),
        providerKeyStatus: getOrsApiKey() ? "Configured" : "Not configured",
        customerPricingEnabled: isLocalTourCustomerPricingEnabled(),
      },
    };
  }),

  getDashboardSummary: adminQuery.query(async ({ ctx }) => {
    const user = ctx.user;
    if (!user || user.role !== "admin") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Administrator access required.",
      });
    }

    const canLeads = Boolean(user.isMasterAdmin || user.permissions?.manageLeads);
    const canBookings = Boolean(user.isMasterAdmin || user.permissions?.manageBookings);
    const canPackages = Boolean(user.isMasterAdmin || user.permissions?.managePackages);
    const canLocalTours = Boolean(user.isMasterAdmin || user.permissions?.manageLocalTours);

    if (!canLeads && !canBookings && !canPackages && !canLocalTours) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "No administrative modules are assigned to this account.",
      });
    }

    return buildAdminDashboardSummary({
      db: getDb(),
      user,
    });
  }),

  listUnifiedEnquiries: adminQuery
    .input(listUnifiedEnquiriesInput)
    .query(async ({ ctx, input }) => {
      const user = ctx.user;
      if (!user || user.role !== "admin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Administrator access required.",
        });
      }
      return queryUnifiedEnquiries({
        db: getDb(),
        user,
        input,
      });
    }),

  getUnifiedEnquiryDetail: adminQuery
    .input(
      z.object({
        recordType: z.enum(["lead", "local_tour_enquiry"]),
        recordId: z.number().int().positive(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const user = ctx.user;
      if (!user || user.role !== "admin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Administrator access required.",
        });
      }
      return getUnifiedEnquiryDetail({
        db: getDb(),
        user,
        recordType: input.recordType,
        recordId: input.recordId,
      });
    }),

  listUnifiedBookings: adminQuery
    .input(listUnifiedBookingsInputSchema)
    .query(async ({ ctx, input }) => {
      const user = ctx.user;
      if (!user || user.role !== "admin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Administrator access required.",
        });
      }
      return queryUnifiedBookings(getDb(), user, input);
    }),

  getUnifiedBookingDetail: adminQuery
    .input(z.object({ unifiedId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const user = ctx.user;
      if (!user || user.role !== "admin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Administrator access required.",
        });
      }
      return getUnifiedBookingDetail(getDb(), user, input.unifiedId);
    }),

  getServiceDiagnosticsSnapshot: adminQuery.query(async ({ ctx }) => {
    if (!ctx.user?.isMasterAdmin) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only the Master Admin can view service diagnostics.",
      });
    }
    return getServiceDiagnosticsSnapshot();
  }),

  testServiceDiagnostic: adminQuery
    .input(z.object({ serviceId: z.enum(DIAGNOSTIC_SERVICE_IDS) }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user?.isMasterAdmin) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the Master Admin can run service diagnostics.",
        });
      }
      return runSingleServiceDiagnostic(
        getDb(),
        ctx.user.id,
        input.serviceId,
      );
    }),

  getLocalTourHealthSummary: adminQuery.query(async ({ ctx }) => {
    if (!ctx.user?.isMasterAdmin && !ctx.user?.permissions?.manageLocalTours) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You do not have permission to view Local Tours health.",
      });
    }
    return getLocalTourHealthSummary(getDb());
  }),
});
