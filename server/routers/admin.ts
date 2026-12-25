import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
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
import { isDepartureExpiredIndia } from "../../contracts/package-trust.js";

function getIndiaDateIso(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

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

    const db = getDb();
    const todayIso = getIndiaDateIso(0);
    const next30Iso = getIndiaDateIso(30);

    let newGeneralLeads = 0;
    let contactedGeneralLeads = 0;
    let newLocalEnquiries = 0;
    let inProgressLocalEnquiries = 0;
    let localAvailabilityPending = 0;
    let localQuotationsAwaitingCustomer = 0;
    let confirmedHolidayBookings = 0;
    let confirmedLocalBookings = 0;
    let upcomingHolidayBookings = 0;
    let upcomingLocalBookings = 0;
    let collectedHolidayRevenueInr = 0;
    let confirmedLocalQuotedPaise = 0;
    let expiredActivePackages = 0;

    const recentEnquiries: Array<{
      compositeId: string;
      recordId: number;
      domain: "general_lead" | "local_tour";
      customerName: string;
      destination: string;
      source: string;
      travelDate: string | null;
      status: string;
      createdAt: string;
    }> = [];

    const upcomingTrips: Array<{
      compositeId: string;
      recordId: number;
      domain: "holiday_booking" | "local_tour_booking";
      customerName: string;
      destination: string;
      travelDate: string;
      travellers: number;
      status: string;
    }> = [];

    const attentionItems: Array<{
      id: string;
      severity: "red" | "amber" | "blue" | "green";
      title: string;
      description: string;
      count?: number;
      route: string;
      actionLabel: string;
    }> = [];

    if (canLeads) {
      const [counts] = await db
        .select({
          newCount: sql<number>`coalesce(sum(case when ${schema.leads.status} = 'new' then 1 else 0 end), 0)`,
          contactedCount: sql<number>`coalesce(sum(case when ${schema.leads.status} = 'contacted' then 1 else 0 end), 0)`,
        })
        .from(schema.leads);
      newGeneralLeads = Number(counts?.newCount ?? 0);
      contactedGeneralLeads = Number(counts?.contactedCount ?? 0);

      const recentLeads = await db
        .select({
          id: schema.leads.id,
          name: schema.leads.name,
          destination: schema.leads.destination,
          enquirySource: schema.leads.enquirySource,
          departureDate: schema.leads.departureDate,
          travelDates: schema.leads.travelDates,
          status: schema.leads.status,
          createdAt: schema.leads.createdAt,
        })
        .from(schema.leads)
        .orderBy(desc(schema.leads.createdAt))
        .limit(6);

      for (const l of recentLeads) {
        recentEnquiries.push({
          compositeId: `lead-${l.id}`,
          recordId: l.id,
          domain: "general_lead",
          customerName: l.name,
          destination: l.destination,
          source: l.enquirySource || "ai_planner",
          travelDate: l.departureDate ?? l.travelDates ?? null,
          status: l.status,
          createdAt: l.createdAt.toISOString(),
        });
      }

      if (newGeneralLeads > 0) {
        attentionItems.push({
          id: "new-general-leads",
          severity: "amber",
          title: `${newGeneralLeads} trip ${newGeneralLeads === 1 ? "enquiry" : "enquiries"} waiting for review`,
          description: "General trip planning, AI planner, and callback enquiries with status 'new'.",
          count: newGeneralLeads,
          route: "/admin/enquiries/leads",
          actionLabel: "Review Enquiries",
        });
      }
    }

    if (canLocalTours) {
      const [ltCounts] = await db
        .select({
          newCount: sql<number>`coalesce(sum(case when ${schema.localTourEnquiries.status} = 'new' then 1 else 0 end), 0)`,
          inProgCount: sql<number>`coalesce(sum(case when ${schema.localTourEnquiries.status} in ('under_review', 'quoted') then 1 else 0 end), 0)`,
          availPending: sql<number>`coalesce(sum(case when ${schema.localTourEnquiries.status} in ('new', 'under_review') and ${schema.localTourEnquiries.vehicleAvailabilityConfirmed} = false then 1 else 0 end), 0)`,
          awaitingQuoteAccept: sql<number>`coalesce(sum(case when ${schema.localTourEnquiries.status} = 'quoted' then 1 else 0 end), 0)`,
        })
        .from(schema.localTourEnquiries);

      newLocalEnquiries = Number(ltCounts?.newCount ?? 0);
      inProgressLocalEnquiries = Number(ltCounts?.inProgCount ?? 0);
      localAvailabilityPending = Number(ltCounts?.availPending ?? 0);
      localQuotationsAwaitingCustomer = Number(ltCounts?.awaitingQuoteAccept ?? 0);

      const recentLt = await db
        .select({
          id: schema.localTourEnquiries.id,
          customerName: schema.localTourEnquiries.customerName,
          travelDate: schema.localTourEnquiries.travelDate,
          status: schema.localTourEnquiries.status,
          isCustomized: schema.localTourEnquiries.isCustomized,
          createdAt: schema.localTourEnquiries.createdAt,
          packageTitle: schema.localTourPackages.title,
        })
        .from(schema.localTourEnquiries)
        .leftJoin(
          schema.localTourPackages,
          eq(schema.localTourEnquiries.packageId, schema.localTourPackages.id),
        )
        .orderBy(desc(schema.localTourEnquiries.createdAt))
        .limit(6);

      for (const e of recentLt) {
        recentEnquiries.push({
          compositeId: `lt-enq-${e.id}`,
          recordId: e.id,
          domain: "local_tour",
          customerName: e.customerName,
          destination: e.packageTitle || "Local Tour",
          source: e.isCustomized ? "local_tour_custom" : "local_tour_fixed",
          travelDate: e.travelDate ?? null,
          status: e.status,
          createdAt: e.createdAt.toISOString(),
        });
      }

      const [ltBookCounts] = await db
        .select({
          confirmedCount: sql<number>`coalesce(sum(case when ${schema.localTourBookings.bookingStatus} = 'confirmed' then 1 else 0 end), 0)`,
          upcomingCount: sql<number>`coalesce(sum(case when ${schema.localTourBookings.bookingStatus} = 'confirmed' and ${schema.localTourBookings.travelDate} >= ${todayIso} and ${schema.localTourBookings.travelDate} <= ${next30Iso} then 1 else 0 end), 0)`,
          quotedPaise: sql<number>`coalesce(sum(case when ${schema.localTourBookings.bookingStatus} = 'confirmed' then coalesce(${schema.localTourBookings.finalPricePaise}, ${schema.localTourBookings.quotedPricePaise}, 0) else 0 end), 0)`,
        })
        .from(schema.localTourBookings);

      confirmedLocalBookings = Number(ltBookCounts?.confirmedCount ?? 0);
      upcomingLocalBookings = Number(ltBookCounts?.upcomingCount ?? 0);
      confirmedLocalQuotedPaise = Number(ltBookCounts?.quotedPaise ?? 0);

      const ltUpcomingRows = await db
        .select({
          id: schema.localTourBookings.id,
          customerName: schema.localTourBookings.customerName,
          travelDate: schema.localTourBookings.travelDate,
          passengerCount: schema.localTourBookings.passengerCount,
          bookingStatus: schema.localTourBookings.bookingStatus,
          packageTitle: schema.localTourPackages.title,
        })
        .from(schema.localTourBookings)
        .leftJoin(
          schema.localTourPackages,
          eq(schema.localTourBookings.packageId, schema.localTourPackages.id),
        )
        .where(
          and(
            eq(schema.localTourBookings.bookingStatus, "confirmed"),
            gte(schema.localTourBookings.travelDate, todayIso),
            lte(schema.localTourBookings.travelDate, next30Iso),
          ),
        )
        .orderBy(schema.localTourBookings.travelDate)
        .limit(6);

      for (const b of ltUpcomingRows) {
        upcomingTrips.push({
          compositeId: `lt-book-${b.id}`,
          recordId: b.id,
          domain: "local_tour_booking",
          customerName: b.customerName,
          destination: b.packageTitle || "Local Tour",
          travelDate: b.travelDate,
          travellers: b.passengerCount,
          status: b.bookingStatus,
        });
      }

      if (newLocalEnquiries > 0 || localAvailabilityPending > 0) {
        attentionItems.push({
          id: "lt-availability-pending",
          severity: "amber",
          title: `${localAvailabilityPending || newLocalEnquiries} local tour ${
            (localAvailabilityPending || newLocalEnquiries) === 1
              ? "enquiry needs"
              : "enquiries need"
          } availability check`,
          description: "Confirm vehicle and hotel availability before issuing final quotations.",
          count: localAvailabilityPending || newLocalEnquiries,
          route: "/admin/enquiries/local-tours",
          actionLabel: "Review Local Enquiries",
        });
      }

      if (localQuotationsAwaitingCustomer > 0) {
        attentionItems.push({
          id: "lt-awaiting-decision",
          severity: "blue",
          title: `${localQuotationsAwaitingCustomer} local tour ${
            localQuotationsAwaitingCustomer === 1 ? "quotation" : "quotations"
          } awaiting customer decision`,
          description: "Record customer acceptance once confirmed via WhatsApp or phone.",
          count: localQuotationsAwaitingCustomer,
          route: "/admin/enquiries/local-tours",
          actionLabel: "Open Local Enquiries",
        });
      }
    }

    if (canBookings) {
      const [bookCounts] = await db
        .select({
          confirmedCount: sql<number>`coalesce(sum(case when ${schema.bookings.bookingStatus} = 'confirmed' then 1 else 0 end), 0)`,
          paidInr: sql<number>`coalesce(sum(case when ${schema.bookings.paymentStatus} = 'paid' then ${schema.bookings.amountPaid} else 0 end), 0)`,
        })
        .from(schema.bookings);

      confirmedHolidayBookings = Number(bookCounts?.confirmedCount ?? 0);
      collectedHolidayRevenueInr = Number(bookCounts?.paidInr ?? 0);

      const holidayUpcomingRows = await db
        .select({
          id: schema.bookings.id,
          name: schema.bookings.name,
          travelers: schema.bookings.travelers,
          bookingStatus: schema.bookings.bookingStatus,
          packageTitle: schema.packages.title,
          departureDate: schema.packages.departureDate,
        })
        .from(schema.bookings)
        .leftJoin(schema.packages, eq(schema.bookings.packageId, schema.packages.id))
        .where(eq(schema.bookings.bookingStatus, "confirmed"))
        .limit(20);

      for (const b of holidayUpcomingRows) {
        if (b.departureDate && b.departureDate >= todayIso && b.departureDate <= next30Iso) {
          upcomingHolidayBookings += 1;
          upcomingTrips.push({
            compositeId: `hol-book-${b.id}`,
            recordId: b.id,
            domain: "holiday_booking",
            customerName: b.name,
            destination: b.packageTitle || "Holiday Package",
            travelDate: b.departureDate,
            travellers: b.travelers,
            status: b.bookingStatus,
          });
        }
      }
    }

    if (canPackages) {
      const activePkgs = await db
        .select({
          id: schema.packages.id,
          departureDate: schema.packages.departureDate,
        })
        .from(schema.packages)
        .where(eq(schema.packages.isActive, true));

      expiredActivePackages = activePkgs.filter((p) =>
        isDepartureExpiredIndia(p.departureDate),
      ).length;

      if (expiredActivePackages > 0) {
        attentionItems.push({
          id: "expired-holiday-departures",
          severity: "blue",
          title: `${expiredActivePackages} holiday ${
            expiredActivePackages === 1 ? "package has" : "packages have"
          } past departure dates`,
          description: "Public booking is blocked automatically; update departure dates when ready.",
          count: expiredActivePackages,
          route: "/admin/holiday-packages",
          actionLabel: "Review Packages",
        });
      }
    }

    recentEnquiries.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    upcomingTrips.sort((a, b) => a.travelDate.localeCompare(b.travelDate));

    return {
      permissions: {
        canLeads,
        canBookings,
        canPackages,
        canLocalTours,
        isMasterAdmin: Boolean(user.isMasterAdmin),
      },
      businessDateIso: todayIso,
      metrics: {
        newEnquiriesTotal: newGeneralLeads + newLocalEnquiries,
        newGeneralLeads,
        newLocalEnquiries,
        contactedOrInProgressTotal: contactedGeneralLeads + inProgressLocalEnquiries,
        contactedGeneralLeads,
        inProgressLocalEnquiries,
        upcomingTripsTotal: upcomingHolidayBookings + upcomingLocalBookings,
        upcomingHolidayBookings,
        upcomingLocalBookings,
        confirmedBookingsTotal: confirmedHolidayBookings + confirmedLocalBookings,
        confirmedHolidayBookings,
        confirmedLocalBookings,
      },
      financials: {
        enquiryOnlyMode: isEnquiryOnlyModeEnabled(),
        collectedHolidayRevenueInr: canBookings ? collectedHolidayRevenueInr : null,
        confirmedLocalQuotedPaise: canLocalTours ? confirmedLocalQuotedPaise : null,
      },
      attentionItems,
      recentEnquiries: recentEnquiries.slice(0, 8),
      upcomingTrips: upcomingTrips.slice(0, 8),
    };
  }),
});
