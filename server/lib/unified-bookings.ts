import { TRPCError } from "@trpc/server";
import { eq, sql, type SQL } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import {
  buildUnifiedBookingId,
  formatUnifiedBookingRef,
  listUnifiedBookingsInputSchema,
  parseUnifiedBookingId,
  type UnifiedBookingDetail,
  type UnifiedBookingListItem,
  type UnifiedBookingListResponse,
  type UnifiedBookingRecordType,
} from "../../contracts/unified-booking.js";
import type { z } from "zod";
import type { getDb } from "../queries/connection.js";

export type UnifiedBookingAdminUser = {
  isMasterAdmin?: boolean;
  permissions?: {
    manageBookings?: boolean;
    manageLocalTours?: boolean;
  };
} | null;

export function getAuthorizedBookingScopes(user: UnifiedBookingAdminUser) {
  return {
    holidayBookings: Boolean(
      user?.isMasterAdmin || user?.permissions?.manageBookings,
    ),
    localTourBookings: Boolean(
      user?.isMasterAdmin || user?.permissions?.manageLocalTours,
    ),
  };
}

function getIndiaTodayIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function extractRows<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  if (
    res &&
    typeof res === "object" &&
    "rows" in res &&
    Array.isArray((res as { rows: unknown }).rows)
  ) {
    return (res as { rows: T[] }).rows;
  }
  return [];
}

export async function queryUnifiedBookings(
  db: ReturnType<typeof getDb>,
  user: UnifiedBookingAdminUser,
  rawInput: z.infer<typeof listUnifiedBookingsInputSchema>,
): Promise<UnifiedBookingListResponse> {
  const input = listUnifiedBookingsInputSchema.parse(rawInput);
  const auth = getAuthorizedBookingScopes(user);

  if (!auth.holidayBookings && !auth.localTourBookings) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You do not have permission to view bookings.",
    });
  }

  if (input.scope === "holiday_bookings" && !auth.holidayBookings) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You do not have permission to view holiday bookings.",
    });
  }
  if (input.scope === "local_tour_bookings" && !auth.localTourBookings) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You do not have permission to view local tour bookings.",
    });
  }

  const includeHolidays =
    auth.holidayBookings &&
    (input.scope === "all" || input.scope === "holiday_bookings");
  const includeLocalTours =
    auth.localTourBookings &&
    (input.scope === "all" || input.scope === "local_tour_bookings");

  const branches: SQL[] = [];

  if (includeHolidays) {
    branches.push(sql`
      SELECT
        'holiday_booking'::text AS record_type,
        b.id::int AS record_id,
        b.name::text AS customer_name,
        b.phone::text AS phone,
        b.email::text AS email,
        COALESCE(p.destination, 'Holiday Destination')::text AS destination,
        COALESCE(p.title, 'Package #' || b.package_id::text)::text AS package_title,
        p.departure_date::text AS travel_date,
        p.return_date::text AS return_date,
        b.travelers::int AS passenger_count,
        b.booking_status::text AS booking_status,
        b.payment_status::text AS payment_status,
        ROUND(COALESCE(b.amount_paid, 0) * 100)::bigint AS amount_paise,
        COALESCE(b.amount_paid, 0)::double precision AS amount_inr,
        b.created_at AS created_at
      FROM bookings b
      LEFT JOIN packages p ON p.id = b.package_id
    `);
  }

  if (includeLocalTours) {
    branches.push(sql`
      SELECT
        'local_tour_booking'::text AS record_type,
        lb.id::int AS record_id,
        lb.customer_name::text AS customer_name,
        lb.phone::text AS phone,
        lb.email::text AS email,
        COALESCE(lp.destination, 'Local Tour')::text AS destination,
        COALESCE(lp.title, 'Local Tour #' || lb.package_id::text)::text AS package_title,
        lb.travel_date::text AS travel_date,
        lb.return_date::text AS return_date,
        lb.passenger_count::int AS passenger_count,
        lb.booking_status::text AS booking_status,
        lb.payment_status::text AS payment_status,
        COALESCE(lb.final_price_paise, lb.quoted_price_paise)::bigint AS amount_paise,
        NULL::double precision AS amount_inr,
        lb.created_at AS created_at
      FROM local_tour_bookings lb
      LEFT JOIN local_tour_packages lp ON lp.id = lb.package_id
    `);
  }

  const unionQuery =
    branches.length === 2
      ? sql`(${branches[0]} UNION ALL ${branches[1]})`
      : sql`(${branches[0]})`;

  const filters: SQL[] = [];
  if (input.status !== "all") {
    filters.push(sql`u.booking_status = ${input.status}`);
  }
  if (input.paymentStatus !== "all") {
    filters.push(sql`u.payment_status = ${input.paymentStatus}`);
  }
  if (input.upcomingOnly) {
    const today = getIndiaTodayIso();
    filters.push(
      sql`u.travel_date IS NOT NULL AND u.travel_date >= ${today} AND u.booking_status IN ('pending', 'confirmed')`,
    );
  }
  if (input.travelFrom) {
    filters.push(sql`u.travel_date >= ${input.travelFrom}`);
  }
  if (input.travelTo) {
    filters.push(sql`u.travel_date <= ${input.travelTo}`);
  }
  if (input.search) {
    const pattern = `%${input.search}%`;
    filters.push(sql`(
      u.customer_name ILIKE ${pattern}
      OR u.phone ILIKE ${pattern}
      OR COALESCE(u.email, '') ILIKE ${pattern}
      OR u.destination ILIKE ${pattern}
      OR u.package_title ILIKE ${pattern}
      OR ('HB-' || u.record_id::text) ILIKE ${pattern}
      OR ('LB-' || u.record_id::text) ILIKE ${pattern}
    )`);
  }

  const whereSql =
    filters.length > 0 ? sql`WHERE ${sql.join(filters, sql` AND `)}` : sql``;
  const offset = (input.page - 1) * input.pageSize;

  const countRes = await db.execute(sql`
    SELECT COUNT(*)::int AS total
    FROM ${unionQuery} AS u
    ${whereSql}
  `);
  const countRow = extractRows<{ total?: number }>(countRes)[0];
  const total = Number(countRow?.total ?? 0);

  const rowsRes = await db.execute(sql`
    SELECT
      u.record_type,
      u.record_id,
      u.customer_name,
      u.phone,
      u.email,
      u.destination,
      u.package_title,
      u.travel_date,
      u.return_date,
      u.passenger_count,
      u.booking_status,
      u.payment_status,
      u.amount_paise,
      u.amount_inr,
      u.created_at
    FROM ${unionQuery} AS u
    ${whereSql}
    ORDER BY u.created_at DESC, u.record_id DESC
    LIMIT ${input.pageSize}
    OFFSET ${offset}
  `);

  const rows = extractRows<{
    record_type: UnifiedBookingRecordType;
    record_id: number;
    customer_name: string;
    phone: string;
    email: string | null;
    destination: string;
    package_title: string;
    travel_date: string | null;
    return_date: string | null;
    passenger_count: number;
    booking_status: string;
    payment_status: string;
    amount_paise: number | string | null;
    amount_inr: number | null;
    created_at: Date | string;
  }>(rowsRes);

  const items: UnifiedBookingListItem[] = rows.map((r) => {
    const recordId = Number(r.record_id);
    const amountPaise =
      r.amount_paise !== null && r.amount_paise !== undefined
        ? Number(r.amount_paise)
        : null;
    return {
      unifiedId: buildUnifiedBookingId(r.record_type, recordId),
      bookingRef: formatUnifiedBookingRef(r.record_type, recordId),
      recordType: r.record_type,
      recordId,
      customerName: r.customer_name,
      phone: r.phone,
      email: r.email,
      destination: r.destination,
      packageTitle: r.package_title,
      travelDate: r.travel_date,
      returnDate: r.return_date,
      passengerCount: Number(r.passenger_count),
      bookingStatus: r.booking_status,
      paymentStatus: r.payment_status,
      amountInr: r.amount_inr !== null ? Number(r.amount_inr) : null,
      amountPaise,
      createdAt:
        r.created_at instanceof Date
          ? r.created_at.toISOString()
          : String(r.created_at),
    };
  });

  return {
    items,
    total,
    page: input.page,
    pageSize: input.pageSize,
    totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
    authorizedScopes: auth,
  };
}

export async function getUnifiedBookingDetail(
  db: ReturnType<typeof getDb>,
  user: UnifiedBookingAdminUser,
  unifiedId: string,
): Promise<UnifiedBookingDetail> {
  const parsed = parseUnifiedBookingId(unifiedId);
  if (!parsed) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Invalid booking identifier.",
    });
  }

  const auth = getAuthorizedBookingScopes(user);

  if (parsed.recordType === "holiday_booking") {
    if (!auth.holidayBookings) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You do not have permission to view holiday bookings.",
      });
    }
    const rows = await db
      .select({
        booking: schema.bookings,
        pkgTitle: schema.packages.title,
        pkgDestination: schema.packages.destination,
        pkgDuration: schema.packages.duration,
        pkgDepartureDate: schema.packages.departureDate,
        pkgReturnDate: schema.packages.returnDate,
        pkgPrice: schema.packages.price,
      })
      .from(schema.bookings)
      .leftJoin(
        schema.packages,
        eq(schema.bookings.packageId, schema.packages.id),
      )
      .where(eq(schema.bookings.id, parsed.recordId))
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Holiday booking not found.",
      });
    }

    return {
      recordType: "holiday_booking",
      unifiedId,
      bookingRef: formatUnifiedBookingRef("holiday_booking", row.booking.id),
      id: row.booking.id,
      packageId: row.booking.packageId,
      packageTitle: row.pkgTitle ?? null,
      packageDestination: row.pkgDestination ?? null,
      packageDuration: row.pkgDuration ?? null,
      departureDate: row.pkgDepartureDate ?? null,
      returnDate: row.pkgReturnDate ?? null,
      packagePriceInr: row.pkgPrice ?? null,
      customerName: row.booking.name,
      phone: row.booking.phone,
      email: row.booking.email,
      travelers: row.booking.travelers,
      bookingStatus: row.booking.bookingStatus,
      paymentStatus: row.booking.paymentStatus,
      amountPaidInr: row.booking.amountPaid,
      razorpayOrderId: row.booking.razorpayOrderId,
      razorpayPaymentId: row.booking.razorpayPaymentId,
      createdAt:
        row.booking.createdAt instanceof Date
          ? row.booking.createdAt.toISOString()
          : String(row.booking.createdAt),
    };
  }

  if (!auth.localTourBookings) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You do not have permission to view local tour bookings.",
    });
  }

  const rows = await db
    .select({
      booking: schema.localTourBookings,
      pkgTitle: schema.localTourPackages.title,
      pkgDestination: schema.localTourPackages.destination,
      vehicleName: schema.localTourVehicles.name,
      vehicleCategory: schema.localTourVehicles.category,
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
    .where(eq(schema.localTourBookings.id, parsed.recordId))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Local tour booking not found.",
    });
  }

  return {
    recordType: "local_tour_booking",
    unifiedId,
    bookingRef: formatUnifiedBookingRef("local_tour_booking", row.booking.id),
    id: row.booking.id,
    enquiryId: row.booking.enquiryId,
    packageId: row.booking.packageId,
    packageTitle:
      row.pkgTitle ??
      row.booking.pricingSnapshot?.packageTitle ??
      "Local Tour",
    packageDestination: row.pkgDestination ?? null,
    selectedVehicleId: row.booking.selectedVehicleId,
    vehicleName:
      row.vehicleName ?? row.booking.pricingSnapshot?.vehicleName ?? null,
    vehicleCategory:
      row.vehicleCategory ??
      row.booking.pricingSnapshot?.vehicleCategory ??
      null,
    customerName: row.booking.customerName,
    phone: row.booking.phone,
    email: row.booking.email,
    travelDate: row.booking.travelDate,
    returnDate: row.booking.returnDate,
    adults: row.booking.adults,
    children: row.booking.children,
    passengerCount: row.booking.passengerCount,
    pickupLocation: row.booking.pickupLocation,
    totalDistanceKm: row.booking.totalDistanceKm,
    quotedPricePaise: row.booking.quotedPricePaise,
    finalPricePaise: row.booking.finalPricePaise,
    bookingStatus: row.booking.bookingStatus,
    paymentStatus: row.booking.paymentStatus,
    itinerarySnapshot: row.booking.itinerarySnapshot,
    pricingSnapshot: row.booking.pricingSnapshot,
    customerNotes: row.booking.customerNotes,
    adminNotes: row.booking.adminNotes,
    createdAt:
      row.booking.createdAt instanceof Date
        ? row.booking.createdAt.toISOString()
        : String(row.booking.createdAt),
    updatedAt:
      row.booking.updatedAt instanceof Date
        ? row.booking.updatedAt.toISOString()
        : String(row.booking.updatedAt),
  };
}
