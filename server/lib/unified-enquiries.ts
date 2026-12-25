import { TRPCError } from "@trpc/server";
import {
  and,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { z } from "zod";
import * as schema from "../../db/schema.js";
import {
  LEAD_STATUSES,
  type LeadStatus,
} from "../../contracts/trip-enquiry.js";
import {
  getUnifiedSourcePresentation,
  normalizeLeadStatus,
  normalizeLocalEnquiryStatus,
  UNIFIED_ENQUIRY_SOURCES,
  UNIFIED_OPERATIONAL_STATUSES,
  type UnifiedEnquiryAction,
  type UnifiedEnquiryListItem,
  type UnifiedEnquiryListResponse,
  type UnifiedEnquiryRecordType,
  type UnifiedOperationalStatusFilter,
} from "../../contracts/unified-enquiry.js";
import type { getDb } from "../queries/connection.js";
import { escapeIlikePattern } from "../routers/local-tour/errors.js";

export const listUnifiedEnquiriesInput = z.object({
  search: z.string().trim().max(120).optional(),
  source: z.enum(UNIFIED_ENQUIRY_SOURCES).default("all"),
  operationalStatus: z.enum(UNIFIED_OPERATIONAL_STATUSES).default("all"),
  createdFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  createdTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  travelFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  travelTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notificationStatus: z
    .enum(["all", "pending", "sent", "failed"])
    .default("all"),
  sort: z.enum(["newest", "oldest", "travel_date"]).default("newest"),
  page: z.number().int().min(1).default(1),
  pageSize: z
    .union([z.literal(10), z.literal(20), z.literal(50)])
    .default(20),
});

export type ListUnifiedEnquiriesInput = z.infer<typeof listUnifiedEnquiriesInput>;

export interface UnifiedEnquiryUserContext {
  role: string;
  isMasterAdmin?: boolean;
  permissions?: {
    manageLeads?: boolean;
    manageBookings?: boolean;
    managePackages?: boolean;
    manageLocalTours?: boolean;
  } | null;
}

type LocalTourEnquiryStatus =
  (typeof schema.localTourEnquiryStatusEnum.enumValues)[number];

function mapOperationalStatusToLeadStatuses(
  status: UnifiedOperationalStatusFilter,
): LeadStatus[] | null {
  switch (status) {
    case "all":
      return null;
    case "new":
      return ["new"];
    case "contacted":
      return ["contacted"];
    case "quoted":
      return ["quote_sent"];
    case "booked_converted":
      return ["booked"];
    case "closed":
      return ["closed"];
  }
}

function mapOperationalStatusToLocalStatuses(
  status: UnifiedOperationalStatusFilter,
): LocalTourEnquiryStatus[] | null {
  switch (status) {
    case "all":
      return null;
    case "new":
      return ["new"];
    case "contacted":
      return ["contacted"];
    case "quoted":
      return ["quoted"];
    case "booked_converted":
      return ["converted"];
    case "closed":
      return ["closed"];
  }
}

function buildLeadWhere(input: ListUnifiedEnquiriesInput): {
  eligible: boolean;
  where: SQL | undefined;
} {
  if (
    input.source === "local_tour_fixed" ||
    input.source === "local_tour_custom" ||
    input.notificationStatus !== "all"
  ) {
    return { eligible: false, where: undefined };
  }

  const conditions: SQL[] = [];

  if (input.source === "quick_enquiry") {
    conditions.push(eq(schema.leads.enquirySource, "quick_enquiry"));
  } else if (input.source === "ai_planner") {
    conditions.push(eq(schema.leads.enquirySource, "ai_planner"));
  } else if (input.source === "trip_planner") {
    conditions.push(eq(schema.leads.enquirySource, "trip_planner"));
  } else if (input.source === "legacy") {
    conditions.push(
      sql`${schema.leads.enquirySource} not in ('quick_enquiry', 'ai_planner', 'trip_planner')`,
    );
  }

  const leadStatuses = mapOperationalStatusToLeadStatuses(
    input.operationalStatus,
  );
  if (leadStatuses) {
    conditions.push(inArray(schema.leads.status, leadStatuses));
  }

  if (input.search) {
    const pattern = `%${escapeIlikePattern(input.search)}%`;
    const searchCond = or(
      ilike(schema.leads.name, pattern),
      ilike(schema.leads.phone, pattern),
      ilike(schema.leads.email, pattern),
      ilike(schema.leads.destination, pattern),
    );
    if (searchCond) conditions.push(searchCond);
  }

  if (input.createdFrom) {
    conditions.push(
      gte(schema.leads.createdAt, new Date(`${input.createdFrom}T00:00:00.000Z`)),
    );
  }
  if (input.createdTo) {
    conditions.push(
      lte(schema.leads.createdAt, new Date(`${input.createdTo}T23:59:59.999Z`)),
    );
  }
  if (input.travelFrom) {
    conditions.push(gte(schema.leads.departureDate, input.travelFrom));
  }
  if (input.travelTo) {
    conditions.push(lte(schema.leads.departureDate, input.travelTo));
  }

  return {
    eligible: true,
    where: conditions.length > 0 ? and(...conditions) : undefined,
  };
}

function buildLocalWhere(input: ListUnifiedEnquiriesInput): {
  eligible: boolean;
  where: SQL | undefined;
} {
  if (
    input.source === "quick_enquiry" ||
    input.source === "ai_planner" ||
    input.source === "trip_planner" ||
    input.source === "legacy"
  ) {
    return { eligible: false, where: undefined };
  }

  const conditions: SQL[] = [];

  if (input.source === "local_tour_fixed") {
    conditions.push(eq(schema.localTourEnquiries.isCustomized, false));
  } else if (input.source === "local_tour_custom") {
    conditions.push(eq(schema.localTourEnquiries.isCustomized, true));
  }

  const ltStatuses = mapOperationalStatusToLocalStatuses(
    input.operationalStatus,
  );
  if (ltStatuses) {
    conditions.push(inArray(schema.localTourEnquiries.status, ltStatuses));
  }

  if (input.notificationStatus !== "all") {
    conditions.push(
      eq(
        schema.localTourEnquiries.notificationStatus,
        input.notificationStatus,
      ),
    );
  }

  if (input.search) {
    const pattern = `%${escapeIlikePattern(input.search)}%`;
    const searchCond = or(
      ilike(schema.localTourEnquiries.customerName, pattern),
      ilike(schema.localTourEnquiries.phone, pattern),
      ilike(schema.localTourEnquiries.email, pattern),
      ilike(schema.localTourEnquiries.pickupLocation, pattern),
      ilike(schema.localTourPackages.title, pattern),
    );
    if (searchCond) conditions.push(searchCond);
  }

  if (input.createdFrom) {
    conditions.push(
      gte(
        schema.localTourEnquiries.createdAt,
        new Date(`${input.createdFrom}T00:00:00.000Z`),
      ),
    );
  }
  if (input.createdTo) {
    conditions.push(
      lte(
        schema.localTourEnquiries.createdAt,
        new Date(`${input.createdTo}T23:59:59.999Z`),
      ),
    );
  }
  if (input.travelFrom) {
    conditions.push(gte(schema.localTourEnquiries.travelDate, input.travelFrom));
  }
  if (input.travelTo) {
    conditions.push(lte(schema.localTourEnquiries.travelDate, input.travelTo));
  }

  return {
    eligible: true,
    where: conditions.length > 0 ? and(...conditions) : undefined,
  };
}

export async function queryUnifiedEnquiries({
  db,
  user,
  input,
}: {
  db: ReturnType<typeof getDb>;
  user: UnifiedEnquiryUserContext;
  input: ListUnifiedEnquiriesInput;
}): Promise<UnifiedEnquiryListResponse> {
  const canLeads = Boolean(user.isMasterAdmin || user.permissions?.manageLeads);
  const canLocalTours = Boolean(
    user.isMasterAdmin || user.permissions?.manageLocalTours,
  );
  const canTripPlanning = canLocalTours;

  if (!canLeads && !canLocalTours) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You do not have permission to view enquiries.",
    });
  }

  const leadFilter = canLeads
    ? buildLeadWhere(input)
    : { eligible: false, where: undefined };
  const localFilter = canLocalTours
    ? buildLocalWhere(input)
    : { eligible: false, where: undefined };

  // Global counts across permitted tables (ignoring operationalStatus filter so filter tabs always show counts)
  const counts = {
    all: 0,
    new: 0,
    contacted: 0,
    quoted: 0,
    booked_converted: 0,
    closed: 0,
  };

  if (canLeads) {
    const [leadStats] = await db
      .select({
        all: sql<number>`count(*)::int`,
        newCount: sql<number>`coalesce(sum(case when ${eq(schema.leads.status, "new" satisfies LeadStatus)} then 1 else 0 end), 0)::int`,
        contactedCount: sql<number>`coalesce(sum(case when ${eq(schema.leads.status, "contacted" satisfies LeadStatus)} then 1 else 0 end), 0)::int`,
        quotedCount: sql<number>`coalesce(sum(case when ${eq(schema.leads.status, "quote_sent" satisfies LeadStatus)} then 1 else 0 end), 0)::int`,
        bookedCount: sql<number>`coalesce(sum(case when ${eq(schema.leads.status, "booked" satisfies LeadStatus)} then 1 else 0 end), 0)::int`,
        closedCount: sql<number>`coalesce(sum(case when ${eq(schema.leads.status, "closed" satisfies LeadStatus)} then 1 else 0 end), 0)::int`,
      })
      .from(schema.leads);
    if (leadStats) {
      counts.all += Number(leadStats.all ?? 0);
      counts.new += Number(leadStats.newCount ?? 0);
      counts.contacted += Number(leadStats.contactedCount ?? 0);
      counts.quoted += Number(leadStats.quotedCount ?? 0);
      counts.booked_converted += Number(leadStats.bookedCount ?? 0);
      counts.closed += Number(leadStats.closedCount ?? 0);
    }
  }

  if (canLocalTours) {
    const [ltStats] = await db
      .select({
        all: sql<number>`count(*)::int`,
        newCount: sql<number>`coalesce(sum(case when ${eq(schema.localTourEnquiries.status, "new" satisfies LocalTourEnquiryStatus)} then 1 else 0 end), 0)::int`,
        contactedCount: sql<number>`coalesce(sum(case when ${eq(schema.localTourEnquiries.status, "contacted" satisfies LocalTourEnquiryStatus)} then 1 else 0 end), 0)::int`,
        quotedCount: sql<number>`coalesce(sum(case when ${eq(schema.localTourEnquiries.status, "quoted" satisfies LocalTourEnquiryStatus)} then 1 else 0 end), 0)::int`,
        convertedCount: sql<number>`coalesce(sum(case when ${eq(schema.localTourEnquiries.status, "converted" satisfies LocalTourEnquiryStatus)} then 1 else 0 end), 0)::int`,
        closedCount: sql<number>`coalesce(sum(case when ${eq(schema.localTourEnquiries.status, "closed" satisfies LocalTourEnquiryStatus)} then 1 else 0 end), 0)::int`,
      })
      .from(schema.localTourEnquiries);
    if (ltStats) {
      counts.all += Number(ltStats.all ?? 0);
      counts.new += Number(ltStats.newCount ?? 0);
      counts.contacted += Number(ltStats.contactedCount ?? 0);
      counts.quoted += Number(ltStats.quotedCount ?? 0);
      counts.booked_converted += Number(ltStats.convertedCount ?? 0);
      counts.closed += Number(ltStats.closedCount ?? 0);
    }
  }

  const unionParts: SQL[] = [];
  let filteredTotal = 0;

  if (leadFilter.eligible) {
    const [c] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.leads)
      .where(leadFilter.where);
    filteredTotal += Number(c?.count ?? 0);

    const whereSql = leadFilter.where ? sql`where ${leadFilter.where}` : sql``;
    unionParts.push(sql`
      select
        'lead'::text as record_type,
        ${schema.leads.id} as record_id,
        ${schema.leads.createdAt} as sort_created_at,
        coalesce(${schema.leads.departureDate}::text, '') as sort_travel_date
      from ${schema.leads}
      ${whereSql}
    `);
  }

  if (localFilter.eligible) {
    const [c] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.localTourEnquiries)
      .leftJoin(
        schema.localTourPackages,
        eq(schema.localTourEnquiries.packageId, schema.localTourPackages.id),
      )
      .where(localFilter.where);
    filteredTotal += Number(c?.count ?? 0);

    const whereSql = localFilter.where ? sql`where ${localFilter.where}` : sql``;
    unionParts.push(sql`
      select
        'local_tour_enquiry'::text as record_type,
        ${schema.localTourEnquiries.id} as record_id,
        ${schema.localTourEnquiries.createdAt} as sort_created_at,
        coalesce(${schema.localTourEnquiries.travelDate}::text, '')::text as sort_travel_date
      from ${schema.localTourEnquiries}
      left join ${schema.localTourPackages}
        on ${schema.localTourEnquiries.packageId} = ${schema.localTourPackages.id}
      ${whereSql}
    `);
  }

  const totalPages = Math.max(1, Math.ceil(filteredTotal / input.pageSize));
  const safePage = Math.min(input.page, totalPages);
  const offset = (safePage - 1) * input.pageSize;

  if (unionParts.length === 0 || filteredTotal === 0) {
    return {
      items: [],
      totalCount: filteredTotal,
      page: safePage,
      pageSize: input.pageSize,
      totalPages,
      permissions: {
        canLeads,
        canLocalTours,
        canTripPlanning,
        isMasterAdmin: Boolean(user.isMasterAdmin),
      },
      counts,
    };
  }

  const unionQuery =
    unionParts.length === 1
      ? unionParts[0]
      : sql`${unionParts[0]} union all ${unionParts[1]}`;

  const orderBySql =
    input.sort === "oldest"
      ? sql`order by sort_created_at asc, record_type asc, record_id asc`
      : input.sort === "travel_date"
        ? sql`order by (case when sort_travel_date = '' then 1 else 0 end) asc, sort_travel_date asc, sort_created_at desc, record_type asc, record_id desc`
        : sql`order by sort_created_at desc, record_type asc, record_id desc`;

  const keyResult = await db.execute<{
    record_type: UnifiedEnquiryRecordType;
    record_id: number;
  }>(sql`
    select record_type, record_id
    from (${unionQuery}) as unified_enquiries
    ${orderBySql}
    limit ${input.pageSize}
    offset ${offset}
  `);

  const rawRows =
    (
      keyResult as unknown as {
        rows?: Array<{
          record_type: UnifiedEnquiryRecordType;
          record_id: number;
        }>;
      }
    ).rows ??
    Array.from(
      keyResult as unknown as Iterable<{
        record_type: UnifiedEnquiryRecordType;
        record_id: number;
      }>,
    );

  const orderedKeys = rawRows.map((r) => ({
    recordType: r.record_type,
    recordId: Number(r.record_id),
  }));

  const leadIds = orderedKeys
    .filter((k) => k.recordType === "lead")
    .map((k) => k.recordId);
  const localIds = orderedKeys
    .filter((k) => k.recordType === "local_tour_enquiry")
    .map((k) => k.recordId);

  const leadMap = new Map<number, UnifiedEnquiryListItem>();
  if (leadIds.length > 0 && canLeads) {
    const [leadRows, tripPlanRows] = await Promise.all([
      db
        .select({
          id: schema.leads.id,
          name: schema.leads.name,
          destination: schema.leads.destination,
          destinations: schema.leads.destinations,
          enquirySource: schema.leads.enquirySource,
          departureDate: schema.leads.departureDate,
          returnDate: schema.leads.returnDate,
          travelDates: schema.leads.travelDates,
          adults: schema.leads.adults,
          children: schema.leads.children,
          seniorCitizens: schema.leads.seniorCitizens,
          budget: schema.leads.budget,
          estimatedBudget: schema.leads.estimatedBudget,
          status: schema.leads.status,
          createdAt: schema.leads.createdAt,
        })
        .from(schema.leads)
        .where(inArray(schema.leads.id, leadIds)),
      canTripPlanning
        ? db
            .select({
              id: schema.tripPlans.id,
              leadId: schema.tripPlans.leadId,
            })
            .from(schema.tripPlans)
            .where(inArray(schema.tripPlans.leadId, leadIds))
        : Promise.resolve([]),
    ]);

    const tripPlanByLeadId = new Map<number, number>();
    for (const tp of tripPlanRows) {
      tripPlanByLeadId.set(tp.leadId, tp.id);
    }

    for (const l of leadRows) {
      const src = getUnifiedSourcePresentation("lead", l.enquirySource);
      const destList = Array.isArray(l.destinations)
        ? l.destinations.filter(Boolean)
        : [];
      const destinationSummary =
        destList.length > 0 ? destList.join(", ") : l.destination || "Custom Trip";
      const tripPlanId = tripPlanByLeadId.get(l.id) ?? null;
      const actions: UnifiedEnquiryAction[] = ["update_lead_status"];
      if (canTripPlanning) {
        actions.push(tripPlanId ? "continue_planning" : "start_planning");
      }

      leadMap.set(l.id, {
        recordType: "lead",
        recordId: l.id,
        uniqueKey: `lead:${l.id}`,
        enquiryReference: `TR-${l.id}`,
        customerName: l.name,
        destinationSummary,
        source: src.source,
        sourceLabel: src.sourceLabel,
        createdAt: l.createdAt.toISOString(),
        travelStartDate: l.departureDate ?? l.travelDates ?? null,
        travelEndDate: l.returnDate ?? null,
        travellerCount:
          (l.adults ?? 0) + (l.children ?? 0) + (l.seniorCitizens ?? 0),
        budgetSummary: l.budget || l.estimatedBudget || null,
        originalStatus: l.status,
        normalizedDisplayStatus: normalizeLeadStatus(l.status),
        quoteAcceptanceStatus: null,
        tripPlanId,
        notificationStatus: null,
        availableActions: actions,
      });
    }
  }

  const localMap = new Map<number, UnifiedEnquiryListItem>();
  if (localIds.length > 0 && canLocalTours) {
    const ltRows = await db
      .select({
        id: schema.localTourEnquiries.id,
        customerName: schema.localTourEnquiries.customerName,
        travelDate: schema.localTourEnquiries.travelDate,
        returnDate: schema.localTourEnquiries.returnDate,
        passengerCount: schema.localTourEnquiries.passengerCount,
        indicativePricePaise: schema.localTourEnquiries.indicativePricePaise,
        quotedPricePaise: schema.localTourEnquiries.quotedPricePaise,
        status: schema.localTourEnquiries.status,
        quoteAcceptanceStatus: schema.localTourEnquiries.quoteAcceptanceStatus,
        isCustomized: schema.localTourEnquiries.isCustomized,
        notificationStatus: schema.localTourEnquiries.notificationStatus,
        createdAt: schema.localTourEnquiries.createdAt,
        packageTitle: schema.localTourPackages.title,
        bookingId: schema.localTourBookings.id,
      })
      .from(schema.localTourEnquiries)
      .leftJoin(
        schema.localTourPackages,
        eq(schema.localTourEnquiries.packageId, schema.localTourPackages.id),
      )
      .leftJoin(
        schema.localTourBookings,
        eq(schema.localTourBookings.enquiryId, schema.localTourEnquiries.id),
      )
      .where(inArray(schema.localTourEnquiries.id, localIds));

    for (const e of ltRows) {
      const rawSrc = e.isCustomized ? "local_tour_custom" : "local_tour_fixed";
      const src = getUnifiedSourcePresentation("local_tour_enquiry", rawSrc);
      const pricePaise = e.quotedPricePaise ?? e.indicativePricePaise;
      const budgetSummary =
        pricePaise !== null && pricePaise !== undefined
          ? `₹${Math.round(pricePaise / 100).toLocaleString("en-IN")}`
          : null;

      const actions: UnifiedEnquiryAction[] = [
        "manage_availability",
        "manage_quote",
      ];
      if (e.status === "quoted") actions.push("record_quote_decision");
      if (e.bookingId) actions.push("view_booking_request");
      if (e.notificationStatus === "failed") actions.push("retry_notification");
      if (e.isCustomized) actions.push("edit_agency_revision");

      localMap.set(e.id, {
        recordType: "local_tour_enquiry",
        recordId: e.id,
        uniqueKey: `local_tour_enquiry:${e.id}`,
        enquiryReference: `LT-${e.id}`,
        customerName: e.customerName,
        destinationSummary: e.packageTitle || "Local Tour",
        source: src.source,
        sourceLabel: src.sourceLabel,
        createdAt: e.createdAt.toISOString(),
        travelStartDate: e.travelDate ?? null,
        travelEndDate: e.returnDate ?? null,
        travellerCount: e.passengerCount,
        budgetSummary,
        originalStatus: e.status,
        normalizedDisplayStatus: normalizeLocalEnquiryStatus(e.status),
        quoteAcceptanceStatus: e.quoteAcceptanceStatus,
        tripPlanId: null,
        notificationStatus:
          (e.notificationStatus as "pending" | "sent" | "failed") ?? "pending",
        availableActions: actions,
      });
    }
  }

  const items: UnifiedEnquiryListItem[] = [];
  for (const key of orderedKeys) {
    const item =
      key.recordType === "lead"
        ? leadMap.get(key.recordId)
        : localMap.get(key.recordId);
    if (item) items.push(item);
  }

  return {
    items,
    totalCount: filteredTotal,
    page: safePage,
    pageSize: input.pageSize,
    totalPages,
    permissions: {
      canLeads,
      canLocalTours,
      canTripPlanning,
      isMasterAdmin: Boolean(user.isMasterAdmin),
    },
    counts,
  };
}

export async function getUnifiedEnquiryDetail({
  db,
  user,
  recordType,
  recordId,
}: {
  db: ReturnType<typeof getDb>;
  user: UnifiedEnquiryUserContext;
  recordType: UnifiedEnquiryRecordType;
  recordId: number;
}) {
  const canLeads = Boolean(user.isMasterAdmin || user.permissions?.manageLeads);
  const canLocalTours = Boolean(
    user.isMasterAdmin || user.permissions?.manageLocalTours,
  );

  if (recordType === "lead") {
    if (!canLeads) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Access Denied: You do not have permission to view general leads.",
      });
    }
    const [lead] = await db
      .select()
      .from(schema.leads)
      .where(eq(schema.leads.id, recordId))
      .limit(1);
    if (!lead) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Enquiry not found." });
    }
    const [tp] = canLocalTours
      ? await db
          .select({ id: schema.tripPlans.id })
          .from(schema.tripPlans)
          .where(eq(schema.tripPlans.leadId, recordId))
          .limit(1)
      : [];
    return {
      recordType: "lead" as const,
      lead,
      tripPlanId: tp?.id ?? null,
    };
  }

  if (!canLocalTours) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Access Denied: You do not have permission to view local tour enquiries.",
    });
  }

  const [row] = await db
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
    .where(eq(schema.localTourEnquiries.id, recordId))
    .limit(1);

  if (!row) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Local tour enquiry not found.",
    });
  }

  return {
    recordType: "local_tour_enquiry" as const,
    enquiry: row.enquiry,
    packageTitle: row.packageTitle,
    packageSlug: row.packageSlug,
    vehicleName: row.vehicleName,
    vehicleCategory: row.vehicleCategory,
    bookingId: row.bookingId,
  };
}

export { LEAD_STATUSES };
