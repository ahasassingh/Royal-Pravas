import { TRPCError } from "@trpc/server";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import * as schema from "../../../db/schema.js";
import { localToursAdminQuery } from "../../middleware.js";
import { getDb } from "../../queries/connection.js";
import {
  handleLocalTourDbError,
  requireItineraryDay,
  requirePackageExists,
} from "./errors.js";
import {
  createItineraryDayInput,
  createItineraryItemInput,
  deleteItineraryDayInput,
  deleteItineraryItemInput,
  reorderItineraryItemsInput,
  updateItineraryDayInput,
  updateItineraryItemInput,
} from "./schemas.js";

export const adminItineraryProcedures = {
  createItineraryDay: localToursAdminQuery
    .input(createItineraryDayInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      await requirePackageExists(db, input.packageId);

      try {
        const duplicate = await db
          .select({ id: schema.localTourItineraryDays.id })
          .from(schema.localTourItineraryDays)
          .where(
            and(
              eq(schema.localTourItineraryDays.packageId, input.packageId),
              eq(schema.localTourItineraryDays.dayNumber, input.dayNumber),
            ),
          )
          .limit(1);

        if (duplicate[0]) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `Day ${input.dayNumber} already exists for this package.`,
          });
        }

        const inserted = await db
          .insert(schema.localTourItineraryDays)
          .values({
            packageId: input.packageId,
            dayNumber: input.dayNumber,
            title: input.title,
            description: input.description ?? null,
          })
          .returning();
        return inserted[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to create itinerary day.");
      }
    }),

  updateItineraryDay: localToursAdminQuery
    .input(updateItineraryDayInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, packageId, ...fields } = input;
      const existing = await requireItineraryDay(db, id, packageId);

      if (Object.keys(fields).length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No fields provided to update.",
        });
      }

      try {
        if (
          fields.dayNumber !== undefined &&
          fields.dayNumber !== existing.dayNumber
        ) {
          const duplicate = await db
            .select({ id: schema.localTourItineraryDays.id })
            .from(schema.localTourItineraryDays)
            .where(
              and(
                eq(schema.localTourItineraryDays.packageId, existing.packageId),
                eq(schema.localTourItineraryDays.dayNumber, fields.dayNumber),
                ne(schema.localTourItineraryDays.id, id),
              ),
            )
            .limit(1);

          if (duplicate[0]) {
            throw new TRPCError({
              code: "CONFLICT",
              message: `Day ${fields.dayNumber} already exists for this package.`,
            });
          }
        }

        const updated = await db
          .update(schema.localTourItineraryDays)
          .set(fields)
          .where(eq(schema.localTourItineraryDays.id, id))
          .returning();
        return updated[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to update itinerary day.");
      }
    }),

  deleteItineraryDay: localToursAdminQuery
    .input(deleteItineraryDayInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      await requireItineraryDay(db, input.id, input.packageId);

      try {
        const hotelRefs = await db
          .select({ id: schema.localTourPackageHotels.id })
          .from(schema.localTourPackageHotels)
          .where(eq(schema.localTourPackageHotels.itineraryDayId, input.id))
          .limit(1);

        if (hotelRefs[0]) {
          throw new TRPCError({
            code: "CONFLICT",
            message:
              "Cannot delete itinerary day while hotels are assigned to it. Reassign or remove the hotel association first.",
          });
        }

        await db
          .delete(schema.localTourItineraryDays)
          .where(eq(schema.localTourItineraryDays.id, input.id));
        return { success: true };
      } catch (err) {
        handleLocalTourDbError(err, "Failed to delete itinerary day.");
      }
    }),

  createItineraryItem: localToursAdminQuery
    .input(createItineraryItemInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      await requireItineraryDay(db, input.itineraryDayId, input.packageId);

      try {
        let displayOrder = input.displayOrder;
        if (displayOrder === undefined) {
          const maxRows = await db
            .select({
              maxOrder: sql<number | null>`max(${schema.localTourItineraryItems.displayOrder})`,
            })
            .from(schema.localTourItineraryItems)
            .where(
              eq(
                schema.localTourItineraryItems.itineraryDayId,
                input.itineraryDayId,
              ),
            );
          const maxOrder = maxRows[0]?.maxOrder;
          displayOrder =
            maxOrder === null || maxOrder === undefined ? 0 : maxOrder + 1;
        }

        const inserted = await db
          .insert(schema.localTourItineraryItems)
          .values({
            itineraryDayId: input.itineraryDayId,
            title: input.title,
            description: input.description ?? null,
            location: input.location ?? null,
            arrivalTime: input.arrivalTime ?? null,
            departureTime: input.departureTime ?? null,
            activityType: input.activityType,
            displayOrder,
          })
          .returning();
        return inserted[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to create itinerary item.");
      }
    }),

  updateItineraryItem: localToursAdminQuery
    .input(updateItineraryItemInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, packageId, ...fields } = input;

      const existingRows = await db
        .select()
        .from(schema.localTourItineraryItems)
        .where(eq(schema.localTourItineraryItems.id, id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Itinerary item not found.",
        });
      }

      const currentDay = await requireItineraryDay(
        db,
        existing.itineraryDayId,
        packageId,
      );

      if (fields.itineraryDayId !== undefined) {
        await requireItineraryDay(db, fields.itineraryDayId, currentDay.packageId);
      }

      if (Object.keys(fields).length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No fields provided to update.",
        });
      }

      try {
        const updated = await db
          .update(schema.localTourItineraryItems)
          .set(fields)
          .where(eq(schema.localTourItineraryItems.id, id))
          .returning();
        return updated[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to update itinerary item.");
      }
    }),

  deleteItineraryItem: localToursAdminQuery
    .input(deleteItineraryItemInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const existingRows = await db
        .select()
        .from(schema.localTourItineraryItems)
        .where(eq(schema.localTourItineraryItems.id, input.id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Itinerary item not found.",
        });
      }

      await requireItineraryDay(db, existing.itineraryDayId, input.packageId);

      await db
        .delete(schema.localTourItineraryItems)
        .where(eq(schema.localTourItineraryItems.id, input.id));
      return { success: true };
    }),

  reorderItineraryItems: localToursAdminQuery
    .input(reorderItineraryItemsInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      await requireItineraryDay(db, input.itineraryDayId, input.packageId);

      const uniqueIds = new Set(input.itemIds);
      if (uniqueIds.size !== input.itemIds.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Duplicate item IDs provided for reordering.",
        });
      }

      return db.transaction(async (tx) => {
        const currentItems = await tx
          .select({ id: schema.localTourItineraryItems.id })
          .from(schema.localTourItineraryItems)
          .where(
            eq(
              schema.localTourItineraryItems.itineraryDayId,
              input.itineraryDayId,
            ),
          )
          .orderBy(asc(schema.localTourItineraryItems.id));

        if (currentItems.length !== input.itemIds.length) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Reorder list must include every item belonging to the itinerary day.",
          });
        }

        const currentIdSet = new Set(currentItems.map((item) => item.id));
        for (const itemId of input.itemIds) {
          if (!currentIdSet.has(itemId)) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "All reordered items must belong to the specified itinerary day.",
            });
          }
        }

        for (let idx = 0; idx < input.itemIds.length; idx += 1) {
          await tx
            .update(schema.localTourItineraryItems)
            .set({ displayOrder: idx })
            .where(
              and(
                eq(schema.localTourItineraryItems.id, input.itemIds[idx]),
                eq(
                  schema.localTourItineraryItems.itineraryDayId,
                  input.itineraryDayId,
                ),
              ),
            );
        }

        return tx
          .select()
          .from(schema.localTourItineraryItems)
          .where(
            eq(
              schema.localTourItineraryItems.itineraryDayId,
              input.itineraryDayId,
            ),
          )
          .orderBy(
            asc(schema.localTourItineraryItems.displayOrder),
            asc(schema.localTourItineraryItems.id),
          );
      });
    }),
};
