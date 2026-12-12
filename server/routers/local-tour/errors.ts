import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import * as schema from "../../../db/schema.js";
import type { getDb } from "../../queries/connection.js";

export type DbClient = Pick<
  ReturnType<typeof getDb>,
  "select" | "insert" | "update" | "delete"
>;

interface PgLikeError {
  code?: string;
  constraint?: string;
  cause?: {
    code?: string;
    constraint?: string;
  };
}

export function handleLocalTourDbError(
  err: unknown,
  fallbackMessage = "Operation failed due to a data constraint.",
): never {
  if (err instanceof TRPCError) {
    throw err;
  }

  const pgErr = err as PgLikeError | undefined;
  const code = pgErr?.code ?? pgErr?.cause?.code;

  if (code === "23505") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "A record with the same unique value already exists.",
    });
  }

  if (code === "23503") {
    throw new TRPCError({
      code: "CONFLICT",
      message:
        "Operation blocked because the record is referenced by existing data or has an invalid relationship.",
    });
  }

  if (code === "23514" || code === "22P02") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Invalid input value for database constraints.",
    });
  }

  console.error("Local Tour database error:", err);
  throw new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: fallbackMessage,
  });
}

export function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function requirePackageExists(db: DbClient, packageId: number) {
  const rows = await db
    .select()
    .from(schema.localTourPackages)
    .where(eq(schema.localTourPackages.id, packageId))
    .limit(1);
  const pkg = rows[0];
  if (!pkg) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Local tour package not found.",
    });
  }
  return pkg;
}

export async function requireVehicleExists(db: DbClient, vehicleId: number) {
  const rows = await db
    .select()
    .from(schema.localTourVehicles)
    .where(eq(schema.localTourVehicles.id, vehicleId))
    .limit(1);
  const vehicle = rows[0];
  if (!vehicle) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Vehicle not found.",
    });
  }
  return vehicle;
}

export async function requireHotelExists(db: DbClient, hotelId: number) {
  const rows = await db
    .select()
    .from(schema.localTourHotels)
    .where(eq(schema.localTourHotels.id, hotelId))
    .limit(1);
  const hotel = rows[0];
  if (!hotel) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Hotel not found.",
    });
  }
  return hotel;
}

export async function requireItineraryDay(
  db: DbClient,
  dayId: number,
  expectedPackageId?: number,
) {
  const rows = await db
    .select()
    .from(schema.localTourItineraryDays)
    .where(eq(schema.localTourItineraryDays.id, dayId))
    .limit(1);
  const day = rows[0];
  if (!day) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Itinerary day not found.",
    });
  }
  if (expectedPackageId !== undefined && day.packageId !== expectedPackageId) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Itinerary day does not belong to the specified package.",
    });
  }
  return day;
}

export async function requirePackageVehiclePricing(
  db: DbClient,
  packageId: number,
  vehicleId: number,
) {
  const rows = await db
    .select()
    .from(schema.localTourVehiclePricing)
    .where(
      and(
        eq(schema.localTourVehiclePricing.packageId, packageId),
        eq(schema.localTourVehiclePricing.vehicleId, vehicleId),
      ),
    )
    .limit(1);
  const pricing = rows[0];
  if (!pricing) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Selected vehicle does not have a pricing configuration for this package.",
    });
  }
  return pricing;
}
