import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, inArray, lte, ne, or, sql } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import {
  LEAD_STATUSES,
  type LeadStatus,
} from "../../contracts/trip-enquiry.js";
import { isDepartureExpiredIndia } from "../../contracts/package-trust.js";
import { isEnquiryOnlyModeEnabled } from "./env.js";
import type { getDb } from "../queries/connection.js";

export type LocalTourEnquiryStatus =
  (typeof schema.localTourEnquiryStatusEnum.enumValues)[number];
export type LocalTourQuoteAcceptanceStatus =
  (typeof schema.localTourQuoteAcceptanceStatusEnum.enumValues)[number];
export type LocalTourBookingStatus =
  (typeof schema.localTourBookingStatusEnum.enumValues)[number];

export const ADMIN_DASHBOARD_STATUS_CONTRACT = {
  leadNew: "new" as const satisfies LeadStatus,
  leadFollowUp: ["contacted", "quote_sent"] as const satisfies readonly LeadStatus[],
  leadSupported: LEAD_STATUSES,
  localEnquiryNew: "new" as const satisfies LocalTourEnquiryStatus,
  localEnquiryFollowUp: [
    "contacted",
    "quoted",
  ] as const satisfies readonly LocalTourEnquiryStatus[],
  localEnquiryAvailabilityActive: [
    "new",
    "contacted",
  ] as const satisfies readonly LocalTourEnquiryStatus[],
  localEnquiryQuoted: "quoted" as const satisfies LocalTourEnquiryStatus,
  localEnquirySupported: schema.localTourEnquiryStatusEnum.enumValues,
  localQuotePending: "pending" as const satisfies LocalTourQuoteAcceptanceStatus,
  localBookingConfirmed: "confirmed" as const satisfies LocalTourBookingStatus,
  localBookingSupported: schema.localTourBookingStatusEnum.enumValues,
  holidayBookingConfirmed: "confirmed" as const,
  holidayPaymentPaid: "paid" as const,
} as const;

export type DashboardSectionKey =
  | "generalEnquiries"
  | "localEnquiries"
  | "holidayBookings"
  | "localBookings"
  | "recentEnquiries"
  | "upcomingTrips"
  | "financials"
  | "attentionItems"
  | "packageAlerts";

export interface DashboardSectionError {
  message: string;
  referenceId: string;
}

export interface DashboardUserContext {
  role: string;
  isMasterAdmin?: boolean;
  permissions?: {
    manageLeads?: boolean;
    manageBookings?: boolean;
    managePackages?: boolean;
    manageLocalTours?: boolean;
  } | null;
}

export function getIndiaDateIso(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function extractSqlState(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const record = err as Record<string, unknown>;
  if (typeof record.code === "string" && /^[0-9A-Z]{5}$/.test(record.code)) {
    return record.code;
  }
  if (record.cause && typeof record.cause === "object") {
    const cause = record.cause as Record<string, unknown>;
    if (typeof cause.code === "string" && /^[0-9A-Z]{5}$/.test(cause.code)) {
      return cause.code;
    }
  }
  return null;
}

function logSanitizedDashboardError(
  group: string,
  err: unknown,
  referenceId: string,
  durationMs: number,
): void {
  const sqlState = extractSqlState(err);
  const errorClass =
    err instanceof Error ? err.name : typeof err === "object" && err ? "DatabaseError" : "UnknownError";
  console.error("[ADMIN_DASHBOARD_ERROR]", {
    procedure: "admin.getDashboardSummary",
    group,
    sqlState,
    errorClass,
    referenceId,
    durationMs,
  });
}

async function runIsolatedGroup<T>(
  group: string,
  fn: () => Promise<T>,
): Promise<
  | { ok: true; data: T }
  | { ok: false; error: DashboardSectionError }
> {
  const startedAt = Date.now();
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (err) {
    const referenceId = randomUUID().slice(0, 8);
    logSanitizedDashboardError(group, err, referenceId, Date.now() - startedAt);
    return {
      ok: false,
      error: {
        message: "Unable to load this section.",
        referenceId,
      },
    };
  }
}

export async function buildAdminDashboardSummary({
  db,
  user,
}: {
  db: ReturnType<typeof getDb>;
  user: DashboardUserContext;
}) {
  const canLeads = Boolean(user.isMasterAdmin || user.permissions?.manageLeads);
  const canBookings = Boolean(user.isMasterAdmin || user.permissions?.manageBookings);
  const canPackages = Boolean(user.isMasterAdmin || user.permissions?.managePackages);
  const canLocalTours = Boolean(user.isMasterAdmin || user.permissions?.manageLocalTours);

  const todayIso = getIndiaDateIso(0);
  const next30Iso = getIndiaDateIso(30);

  const sectionErrors: Partial<Record<DashboardSectionKey, DashboardSectionError>> = {};

  let newGeneralLeads: number | null = canLeads ? null : 0;
  let contactedGeneralLeads: number | null = canLeads ? null : 0;
  let newLocalEnquiries: number | null = canLocalTours ? null : 0;
  let inProgressLocalEnquiries: number | null = canLocalTours ? null : 0;
  let localVehicleAvailabilityPending = 0;
  let localHotelAvailabilityPending = 0;
  let localAvailabilityPending = 0;
  let localQuotationsAwaitingCustomer = 0;

  let confirmedHolidayBookings: number | null = canBookings ? null : 0;
  let confirmedLocalBookings: number | null = canLocalTours ? null : 0;
  let upcomingHolidayBookings: number | null = canBookings ? null : 0;
  let upcomingLocalBookings: number | null = canLocalTours ? null : 0;

  let collectedHolidayRevenueInr: number | null = null;
  let confirmedLocalQuotedPaise: number | null = null;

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
    const leadCountsRes = await runIsolatedGroup("generalEnquiries", async () => {
      const [counts] = await db
        .select({
          newCount: sql<number>`coalesce(sum(case when ${eq(
            schema.leads.status,
            ADMIN_DASHBOARD_STATUS_CONTRACT.leadNew,
          )} then 1 else 0 end), 0)`,
          followUpCount: sql<number>`coalesce(sum(case when ${inArray(
            schema.leads.status,
            [...ADMIN_DASHBOARD_STATUS_CONTRACT.leadFollowUp],
          )} then 1 else 0 end), 0)`,
        })
        .from(schema.leads);
      return {
        newCount: Number(counts?.newCount ?? 0),
        followUpCount: Number(counts?.followUpCount ?? 0),
      };
    });

    if (leadCountsRes.ok) {
      newGeneralLeads = leadCountsRes.data.newCount;
      contactedGeneralLeads = leadCountsRes.data.followUpCount;
      if (newGeneralLeads > 0) {
        attentionItems.push({
          id: "new-general-leads",
          severity: "amber",
          title: `${newGeneralLeads} trip ${
            newGeneralLeads === 1 ? "enquiry" : "enquiries"
          } waiting for review`,
          description:
            "General trip planning, AI planner, and callback enquiries with status 'new'.",
          count: newGeneralLeads,
          route: "/admin/enquiries/leads",
          actionLabel: "Review Enquiries",
        });
      }
    } else {
      sectionErrors.generalEnquiries = leadCountsRes.error;
      sectionErrors.attentionItems = leadCountsRes.error;
    }

    const recentLeadsRes = await runIsolatedGroup("recentGeneralLeads", async () => {
      return db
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
    });

    if (recentLeadsRes.ok) {
      for (const l of recentLeadsRes.data) {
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
    } else {
      sectionErrors.recentEnquiries = recentLeadsRes.error;
    }
  }

  if (canLocalTours) {
    const ltCountsRes = await runIsolatedGroup("localEnquiries", async () => {
      const activeAvailPredicate = inArray(
        schema.localTourEnquiries.status,
        [...ADMIN_DASHBOARD_STATUS_CONTRACT.localEnquiryAvailabilityActive],
      );
      const vehiclePendingPredicate = and(
        activeAvailPredicate,
        eq(schema.localTourEnquiries.vehicleAvailabilityConfirmed, false),
      );
      const overnightRequiresHotelPredicate = and(
        or(
          sql`${schema.localTourEnquiries.accommodationArrangement} is null`,
          and(
            ne(schema.localTourEnquiries.accommodationArrangement, "not_required"),
            ne(schema.localTourEnquiries.accommodationArrangement, "customer_arranged"),
          ),
        ),
        or(
          eq(schema.localTourEnquiries.accommodationArrangement, "agency_arranged"),
          sql`coalesce(${schema.localTourEnquiries.recommendedNights}, 0) > 0`,
          sql`coalesce(${schema.localTourEnquiries.recommendedDays}, 1) > 1`,
          sql`(${schema.localTourEnquiries.returnDate} is not null and ${schema.localTourEnquiries.travelDate} is not null and ${schema.localTourEnquiries.returnDate} > ${schema.localTourEnquiries.travelDate})`,
          sql`coalesce(${schema.localTourPackages.durationDays}, 1) > 1`,
        ),
      );
      const hotelPendingPredicate = and(
        activeAvailPredicate,
        eq(schema.localTourEnquiries.hotelAvailabilityConfirmed, false),
        overnightRequiresHotelPredicate,
      );

      const [ltCounts] = await db
        .select({
          newCount: sql<number>`coalesce(sum(case when ${eq(
            schema.localTourEnquiries.status,
            ADMIN_DASHBOARD_STATUS_CONTRACT.localEnquiryNew,
          )} then 1 else 0 end), 0)`,
          followUpCount: sql<number>`coalesce(sum(case when ${inArray(
            schema.localTourEnquiries.status,
            [...ADMIN_DASHBOARD_STATUS_CONTRACT.localEnquiryFollowUp],
          )} then 1 else 0 end), 0)`,
          vehiclePending: sql<number>`coalesce(sum(case when ${vehiclePendingPredicate} then 1 else 0 end), 0)`,
          hotelPending: sql<number>`coalesce(sum(case when ${hotelPendingPredicate} then 1 else 0 end), 0)`,
          anyAvailPending: sql<number>`coalesce(sum(case when ${or(
            vehiclePendingPredicate,
            hotelPendingPredicate,
          )} then 1 else 0 end), 0)`,
          awaitingQuoteAccept: sql<number>`coalesce(sum(case when ${and(
            eq(
              schema.localTourEnquiries.status,
              ADMIN_DASHBOARD_STATUS_CONTRACT.localEnquiryQuoted,
            ),
            eq(
              schema.localTourEnquiries.quoteAcceptanceStatus,
              ADMIN_DASHBOARD_STATUS_CONTRACT.localQuotePending,
            ),
          )} then 1 else 0 end), 0)`,
        })
        .from(schema.localTourEnquiries)
        .leftJoin(
          schema.localTourPackages,
          eq(schema.localTourEnquiries.packageId, schema.localTourPackages.id),
        );

      return {
        newCount: Number(ltCounts?.newCount ?? 0),
        followUpCount: Number(ltCounts?.followUpCount ?? 0),
        vehiclePending: Number(ltCounts?.vehiclePending ?? 0),
        hotelPending: Number(ltCounts?.hotelPending ?? 0),
        anyAvailPending: Number(ltCounts?.anyAvailPending ?? 0),
        awaitingQuoteAccept: Number(ltCounts?.awaitingQuoteAccept ?? 0),
      };
    });

    if (ltCountsRes.ok) {
      newLocalEnquiries = ltCountsRes.data.newCount;
      inProgressLocalEnquiries = ltCountsRes.data.followUpCount;
      localVehicleAvailabilityPending = ltCountsRes.data.vehiclePending;
      localHotelAvailabilityPending = ltCountsRes.data.hotelPending;
      localAvailabilityPending = ltCountsRes.data.anyAvailPending;
      localQuotationsAwaitingCustomer = ltCountsRes.data.awaitingQuoteAccept;

      if (localAvailabilityPending > 0) {
        const pendingParts: string[] = [];
        if (localVehicleAvailabilityPending > 0) {
          pendingParts.push(`${localVehicleAvailabilityPending} vehicle`);
        }
        if (localHotelAvailabilityPending > 0) {
          pendingParts.push(`${localHotelAvailabilityPending} hotel`);
        }
        attentionItems.push({
          id: "lt-availability-pending",
          severity: "amber",
          title: `${localAvailabilityPending} local tour ${
            localAvailabilityPending === 1 ? "enquiry needs" : "enquiries need"
          } availability check`,
          description:
            pendingParts.length > 0
              ? `Pending confirmation: ${pendingParts.join(" and ")} availability before issuing final quotations.`
              : "Confirm required vehicle and hotel availability before issuing final quotations.",
          count: localAvailabilityPending,
          route: "/admin/enquiries/local-tours",
          actionLabel: "Review Local Enquiries",
        });
      } else if (newLocalEnquiries > 0) {
        attentionItems.push({
          id: "lt-new-enquiries",
          severity: "amber",
          title: `${newLocalEnquiries} new local tour ${
            newLocalEnquiries === 1 ? "enquiry" : "enquiries"
          } waiting for review`,
          description:
            "New local tour requests ready for quotation preparation and customer follow-up.",
          count: newLocalEnquiries,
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
          description:
            "Record customer acceptance once confirmed via WhatsApp or phone.",
          count: localQuotationsAwaitingCustomer,
          route: "/admin/enquiries/local-tours",
          actionLabel: "Open Local Enquiries",
        });
      }
    } else {
      sectionErrors.localEnquiries = ltCountsRes.error;
      sectionErrors.attentionItems = ltCountsRes.error;
    }

    const recentLtRes = await runIsolatedGroup("recentLocalEnquiries", async () => {
      return db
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
    });

    if (recentLtRes.ok) {
      for (const e of recentLtRes.data) {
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
    } else {
      sectionErrors.recentEnquiries = recentLtRes.error;
    }

    const ltBookingsRes = await runIsolatedGroup("localBookings", async () => {
      const [ltBookCounts] = await db
        .select({
          confirmedCount: sql<number>`coalesce(sum(case when ${eq(
            schema.localTourBookings.bookingStatus,
            ADMIN_DASHBOARD_STATUS_CONTRACT.localBookingConfirmed,
          )} then 1 else 0 end), 0)`,
          upcomingCount: sql<number>`coalesce(sum(case when ${and(
            eq(
              schema.localTourBookings.bookingStatus,
              ADMIN_DASHBOARD_STATUS_CONTRACT.localBookingConfirmed,
            ),
            gte(schema.localTourBookings.travelDate, todayIso),
            lte(schema.localTourBookings.travelDate, next30Iso),
          )} then 1 else 0 end), 0)`,
          quotedPaise: sql<number>`coalesce(sum(case when ${eq(
            schema.localTourBookings.bookingStatus,
            ADMIN_DASHBOARD_STATUS_CONTRACT.localBookingConfirmed,
          )} then coalesce(${schema.localTourBookings.finalPricePaise}, ${
            schema.localTourBookings.quotedPricePaise
          }, 0) else 0 end), 0)`,
        })
        .from(schema.localTourBookings);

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
            eq(
              schema.localTourBookings.bookingStatus,
              ADMIN_DASHBOARD_STATUS_CONTRACT.localBookingConfirmed,
            ),
            gte(schema.localTourBookings.travelDate, todayIso),
            lte(schema.localTourBookings.travelDate, next30Iso),
          ),
        )
        .orderBy(schema.localTourBookings.travelDate)
        .limit(6);

      return {
        confirmedCount: Number(ltBookCounts?.confirmedCount ?? 0),
        upcomingCount: Number(ltBookCounts?.upcomingCount ?? 0),
        quotedPaise: Number(ltBookCounts?.quotedPaise ?? 0),
        upcomingRows: ltUpcomingRows,
      };
    });

    if (ltBookingsRes.ok) {
      confirmedLocalBookings = ltBookingsRes.data.confirmedCount;
      upcomingLocalBookings = ltBookingsRes.data.upcomingCount;
      confirmedLocalQuotedPaise = ltBookingsRes.data.quotedPaise;
      for (const b of ltBookingsRes.data.upcomingRows) {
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
    } else {
      sectionErrors.localBookings = ltBookingsRes.error;
      sectionErrors.upcomingTrips = ltBookingsRes.error;
      sectionErrors.financials = ltBookingsRes.error;
    }
  }

  if (canBookings) {
    const holidayBookingsRes = await runIsolatedGroup("holidayBookings", async () => {
      const [bookCounts] = await db
        .select({
          confirmedCount: sql<number>`coalesce(sum(case when ${eq(
            schema.bookings.bookingStatus,
            ADMIN_DASHBOARD_STATUS_CONTRACT.holidayBookingConfirmed,
          )} then 1 else 0 end), 0)`,
          paidInr: sql<number>`coalesce(sum(case when ${eq(
            schema.bookings.paymentStatus,
            ADMIN_DASHBOARD_STATUS_CONTRACT.holidayPaymentPaid,
          )} then ${schema.bookings.amountPaid} else 0 end), 0)`,
        })
        .from(schema.bookings);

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
        .where(
          eq(
            schema.bookings.bookingStatus,
            ADMIN_DASHBOARD_STATUS_CONTRACT.holidayBookingConfirmed,
          ),
        )
        .limit(20);

      return {
        confirmedCount: Number(bookCounts?.confirmedCount ?? 0),
        paidInr: Number(bookCounts?.paidInr ?? 0),
        upcomingRows: holidayUpcomingRows,
      };
    });

    if (holidayBookingsRes.ok) {
      confirmedHolidayBookings = holidayBookingsRes.data.confirmedCount;
      collectedHolidayRevenueInr = holidayBookingsRes.data.paidInr;
      let upcomingCount = 0;
      for (const b of holidayBookingsRes.data.upcomingRows) {
        if (b.departureDate && b.departureDate >= todayIso && b.departureDate <= next30Iso) {
          upcomingCount += 1;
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
      upcomingHolidayBookings = upcomingCount;
    } else {
      sectionErrors.holidayBookings = holidayBookingsRes.error;
      sectionErrors.upcomingTrips = holidayBookingsRes.error;
      sectionErrors.financials = holidayBookingsRes.error;
    }
  }

  if (canPackages) {
    const pkgAlertsRes = await runIsolatedGroup("packageAlerts", async () => {
      const activePkgs = await db
        .select({
          id: schema.packages.id,
          departureDate: schema.packages.departureDate,
        })
        .from(schema.packages)
        .where(eq(schema.packages.isActive, true));
      return activePkgs.filter((p) => isDepartureExpiredIndia(p.departureDate)).length;
    });

    if (pkgAlertsRes.ok) {
      const expiredActivePackages = pkgAlertsRes.data;
      if (expiredActivePackages > 0) {
        attentionItems.push({
          id: "expired-holiday-departures",
          severity: "blue",
          title: `${expiredActivePackages} holiday ${
            expiredActivePackages === 1 ? "package has" : "packages have"
          } past departure dates`,
          description:
            "Public booking is blocked automatically; update departure dates when ready.",
          count: expiredActivePackages,
          route: "/admin/holiday-packages",
          actionLabel: "Review Packages",
        });
      }
    } else {
      sectionErrors.packageAlerts = pkgAlertsRes.error;
      sectionErrors.attentionItems = pkgAlertsRes.error;
    }
  }

  recentEnquiries.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  upcomingTrips.sort((a, b) => a.travelDate.localeCompare(b.travelDate));

  const newEnquiriesTotal =
    newGeneralLeads !== null && newLocalEnquiries !== null
      ? newGeneralLeads + newLocalEnquiries
      : null;

  const contactedOrInProgressTotal =
    contactedGeneralLeads !== null && inProgressLocalEnquiries !== null
      ? contactedGeneralLeads + inProgressLocalEnquiries
      : null;

  const upcomingTripsTotal =
    upcomingHolidayBookings !== null && upcomingLocalBookings !== null
      ? upcomingHolidayBookings + upcomingLocalBookings
      : null;

  const confirmedBookingsTotal =
    confirmedHolidayBookings !== null && confirmedLocalBookings !== null
      ? confirmedHolidayBookings + confirmedLocalBookings
      : null;

  return {
    permissions: {
      canLeads,
      canBookings,
      canPackages,
      canLocalTours,
      isMasterAdmin: Boolean(user.isMasterAdmin),
    },
    businessDateIso: todayIso,
    sectionErrors,
    metrics: {
      newEnquiriesTotal,
      newGeneralLeads,
      newLocalEnquiries,
      contactedOrInProgressTotal,
      contactedGeneralLeads,
      inProgressLocalEnquiries,
      upcomingTripsTotal,
      upcomingHolidayBookings,
      upcomingLocalBookings,
      confirmedBookingsTotal,
      confirmedHolidayBookings,
      confirmedLocalBookings,
    },
    financials: {
      enquiryOnlyMode: isEnquiryOnlyModeEnabled(),
      collectedHolidayRevenueInr,
      confirmedLocalQuotedPaise,
    },
    attentionItems,
    recentEnquiries: recentEnquiries.slice(0, 8),
    upcomingTrips: upcomingTrips.slice(0, 8),
  };
}
