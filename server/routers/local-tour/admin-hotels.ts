import { TRPCError } from "@trpc/server";
import { and, asc, eq, ilike } from "drizzle-orm";
import { z } from "zod";
import * as schema from "../../../db/schema.js";
import { localToursAdminQuery } from "../../middleware.js";
import { getDb } from "../../queries/connection.js";
import {
  escapeIlikePattern,
  handleLocalTourDbError,
  requireHotelExists,
  requireItineraryDay,
  requirePackageExists,
} from "./errors.js";
import {
  assignHotelToPackageInput,
  createHotelInput,
  listHotelsInput,
  removePackageHotelInput,
  updateHotelInput,
  updatePackageHotelInput,
} from "./schemas.js";

export const adminHotelProcedures = {
  listAllPackageHotels: localToursAdminQuery
    .input(z.object({ packageId: z.number().int().positive().optional() }).optional())
    .query(async ({ input }) => {
      const db = getDb();
      return db
        .select({
          assignment: schema.localTourPackageHotels,
          hotel: schema.localTourHotels,
          packageTitle: schema.localTourPackages.title,
          packageDestination: schema.localTourPackages.destination,
        })
        .from(schema.localTourPackageHotels)
        .innerJoin(
          schema.localTourHotels,
          eq(schema.localTourPackageHotels.hotelId, schema.localTourHotels.id),
        )
        .innerJoin(
          schema.localTourPackages,
          eq(
            schema.localTourPackageHotels.packageId,
            schema.localTourPackages.id,
          ),
        )
        .where(
          input?.packageId
            ? eq(schema.localTourPackageHotels.packageId, input.packageId)
            : undefined,
        )
        .orderBy(
          asc(schema.localTourPackageHotels.packageId),
          asc(schema.localTourPackageHotels.displayOrder),
          asc(schema.localTourPackageHotels.id),
        );
    }),

  listHotels: localToursAdminQuery
    .input(listHotelsInput)
    .query(async ({ input }) => {
      const db = getDb();
      const conditions = [];

      if (input?.isActive !== undefined) {
        conditions.push(eq(schema.localTourHotels.isActive, input.isActive));
      }
      if (input?.location) {
        conditions.push(
          ilike(
            schema.localTourHotels.location,
            `%${escapeIlikePattern(input.location)}%`,
          ),
        );
      }

      return db
        .select()
        .from(schema.localTourHotels)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(asc(schema.localTourHotels.id));
    }),

  createHotel: localToursAdminQuery
    .input(createHotelInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      try {
        const inserted = await db
          .insert(schema.localTourHotels)
          .values({
            name: input.name,
            location: input.location,
            address: input.address ?? null,
            description: input.description ?? null,
            image: input.image ?? null,
            hotelCategory: input.hotelCategory ?? null,
            contactInformation: input.contactInformation ?? null,
            amenities: input.amenities,
            isActive: input.isActive,
          })
          .returning();
        return inserted[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to create hotel.");
      }
    }),

  updateHotel: localToursAdminQuery
    .input(updateHotelInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, ...fields } = input;
      await requireHotelExists(db, id);

      if (Object.keys(fields).length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No fields provided to update.",
        });
      }

      try {
        const updated = await db
          .update(schema.localTourHotels)
          .set(fields)
          .where(eq(schema.localTourHotels.id, id))
          .returning();
        return updated[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to update hotel.");
      }
    }),

  assignHotelToPackage: localToursAdminQuery
    .input(assignHotelToPackageInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      await Promise.all([
        requirePackageExists(db, input.packageId),
        requireHotelExists(db, input.hotelId),
      ]);

      if (
        input.itineraryDayId !== undefined &&
        input.itineraryDayId !== null
      ) {
        await requireItineraryDay(db, input.itineraryDayId, input.packageId);
      }

      try {
        const inserted = await db
          .insert(schema.localTourPackageHotels)
          .values({
            packageId: input.packageId,
            hotelId: input.hotelId,
            itineraryDayId: input.itineraryDayId ?? null,
            checkInTime: input.checkInTime ?? null,
            checkOutTime: input.checkOutTime ?? null,
            roomInformation: input.roomInformation ?? null,
            roomCategory: input.roomCategory ?? null,
            perRoomPerNightPaise: input.perRoomPerNightPaise ?? null,
            maxOccupancyPerRoom: input.maxOccupancyPerRoom,
            extraBedChargePaise: input.extraBedChargePaise ?? null,
            mealPlan: input.mealPlan ?? null,
            mealPlanChargePerPersonPaise:
              input.mealPlanChargePerPersonPaise ?? null,
            pricingAvailabilityStatus: input.pricingAvailabilityStatus,
            notes: input.notes ?? null,
            displayOrder: input.displayOrder,
          })
          .returning();
        return inserted[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to assign hotel to package.");
      }
    }),

  updatePackageHotel: localToursAdminQuery
    .input(updatePackageHotelInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, packageId, ...fields } = input;

      const existingRows = await db
        .select()
        .from(schema.localTourPackageHotels)
        .where(eq(schema.localTourPackageHotels.id, id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Package hotel association not found.",
        });
      }
      if (packageId !== undefined && existing.packageId !== packageId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Hotel association does not belong to this package.",
        });
      }

      if (
        fields.itineraryDayId !== undefined &&
        fields.itineraryDayId !== null
      ) {
        await requireItineraryDay(db, fields.itineraryDayId, existing.packageId);
      }

      if (Object.keys(fields).length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No fields provided to update.",
        });
      }

      try {
        const updated = await db
          .update(schema.localTourPackageHotels)
          .set(fields)
          .where(eq(schema.localTourPackageHotels.id, id))
          .returning();
        return updated[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to update package hotel.");
      }
    }),

  removeHotelFromPackage: localToursAdminQuery
    .input(removePackageHotelInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const existingRows = await db
        .select()
        .from(schema.localTourPackageHotels)
        .where(eq(schema.localTourPackageHotels.id, input.id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Package hotel association not found.",
        });
      }
      if (
        input.packageId !== undefined &&
        existing.packageId !== input.packageId
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Hotel association does not belong to this package.",
        });
      }

      await db
        .delete(schema.localTourPackageHotels)
        .where(eq(schema.localTourPackageHotels.id, input.id));
      return { success: true };
    }),
};
