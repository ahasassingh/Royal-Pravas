import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import * as schema from "../../../db/schema.js";
import { localToursAdminQuery } from "../../middleware.js";
import { getDb } from "../../queries/connection.js";
import {
  handleLocalTourDbError,
  requirePackageExists,
  requireVehicleExists,
} from "./errors.js";
import {
  createVehicleInput,
  createVehiclePricingInput,
  listVehiclesInput,
  packageIdInput,
  setActiveInput,
  setPackageScopedActiveInput,
  updateVehicleInput,
  updateVehiclePricingInput,
} from "./schemas.js";

export const adminVehicleProcedures = {
  listVehicles: localToursAdminQuery
    .input(listVehiclesInput)
    .query(async ({ input }) => {
      const db = getDb();
      return db
        .select()
        .from(schema.localTourVehicles)
        .where(
          input?.isActive !== undefined
            ? eq(schema.localTourVehicles.isActive, input.isActive)
            : undefined,
        )
        .orderBy(asc(schema.localTourVehicles.id));
    }),

  createVehicle: localToursAdminQuery
    .input(createVehicleInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      try {
        const inserted = await db
          .insert(schema.localTourVehicles)
          .values({
            name: input.name,
            category: input.category,
            description: input.description ?? null,
            image: input.image ?? null,
            passengerCapacity: input.passengerCapacity,
            luggageCapacity: input.luggageCapacity,
            vehicleFeatures: input.vehicleFeatures,
            isActive: input.isActive,
          })
          .returning();
        return inserted[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to create vehicle.");
      }
    }),

  updateVehicle: localToursAdminQuery
    .input(updateVehicleInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, ...fields } = input;
      await requireVehicleExists(db, id);

      if (Object.keys(fields).length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No fields provided to update.",
        });
      }

      try {
        const updated = await db
          .update(schema.localTourVehicles)
          .set(fields)
          .where(eq(schema.localTourVehicles.id, id))
          .returning();
        return updated[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to update vehicle.");
      }
    }),

  setVehicleActive: localToursAdminQuery
    .input(setActiveInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      await requireVehicleExists(db, input.id);

      const updated = await db
        .update(schema.localTourVehicles)
        .set({ isActive: input.isActive })
        .where(eq(schema.localTourVehicles.id, input.id))
        .returning();
      return updated[0];
    }),

  listVehiclePricing: localToursAdminQuery
    .input(packageIdInput)
    .query(async ({ input }) => {
      const db = getDb();
      await requirePackageExists(db, input.packageId);

      return db
        .select({
          id: schema.localTourVehiclePricing.id,
          packageId: schema.localTourVehiclePricing.packageId,
          vehicleId: schema.localTourVehiclePricing.vehicleId,
          basePricePaise: schema.localTourVehiclePricing.basePricePaise,
          includedKm: schema.localTourVehiclePricing.includedKm,
          extraKmRatePaise: schema.localTourVehiclePricing.extraKmRatePaise,
          driverAllowancePaise:
            schema.localTourVehiclePricing.driverAllowancePaise,
          additionalChargesPaise:
            schema.localTourVehiclePricing.additionalChargesPaise,
          pricingModel: schema.localTourVehiclePricing.pricingModel,
          fixedDurationRates:
            schema.localTourVehiclePricing.fixedDurationRates,
          overnightVehicleChargePaise:
            schema.localTourVehiclePricing.overnightVehicleChargePaise,
          driverOvernightAllowancePaise:
            schema.localTourVehiclePricing.driverOvernightAllowancePaise,
          minimumChargePaise: schema.localTourVehiclePricing.minimumChargePaise,
          parkingChargesPaise:
            schema.localTourVehiclePricing.parkingChargesPaise,
          tollChargesPaise: schema.localTourVehiclePricing.tollChargesPaise,
          includedChargeLabels:
            schema.localTourVehiclePricing.includedChargeLabels,
          excludedChargeLabels:
            schema.localTourVehiclePricing.excludedChargeLabels,
          seasonalPricingApplicable:
            schema.localTourVehiclePricing.seasonalPricingApplicable,
          pricingNotes: schema.localTourVehiclePricing.pricingNotes,
          isActive: schema.localTourVehiclePricing.isActive,
          createdAt: schema.localTourVehiclePricing.createdAt,
          updatedAt: schema.localTourVehiclePricing.updatedAt,
          vehicle: schema.localTourVehicles,
        })
        .from(schema.localTourVehiclePricing)
        .innerJoin(
          schema.localTourVehicles,
          eq(
            schema.localTourVehiclePricing.vehicleId,
            schema.localTourVehicles.id,
          ),
        )
        .where(eq(schema.localTourVehiclePricing.packageId, input.packageId))
        .orderBy(
          asc(schema.localTourVehiclePricing.basePricePaise),
          asc(schema.localTourVehiclePricing.id),
        );
    }),

  createVehiclePricing: localToursAdminQuery
    .input(createVehiclePricingInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      await Promise.all([
        requirePackageExists(db, input.packageId),
        requireVehicleExists(db, input.vehicleId),
      ]);

      try {
        const existing = await db
          .select({ id: schema.localTourVehiclePricing.id })
          .from(schema.localTourVehiclePricing)
          .where(
            and(
              eq(schema.localTourVehiclePricing.packageId, input.packageId),
              eq(schema.localTourVehiclePricing.vehicleId, input.vehicleId),
            ),
          )
          .limit(1);

        if (existing[0]) {
          throw new TRPCError({
            code: "CONFLICT",
            message:
              "A pricing configuration already exists for this package and vehicle.",
          });
        }

        const inserted = await db
          .insert(schema.localTourVehiclePricing)
          .values({
            packageId: input.packageId,
            vehicleId: input.vehicleId,
            basePricePaise: input.basePricePaise,
            includedKm: input.includedKm,
            extraKmRatePaise: input.extraKmRatePaise,
            driverAllowancePaise: input.driverAllowancePaise,
            additionalChargesPaise: input.additionalChargesPaise,
            pricingModel: input.pricingModel,
            fixedDurationRates: input.fixedDurationRates ?? null,
            overnightVehicleChargePaise: input.overnightVehicleChargePaise,
            driverOvernightAllowancePaise: input.driverOvernightAllowancePaise,
            minimumChargePaise: input.minimumChargePaise,
            parkingChargesPaise: input.parkingChargesPaise,
            tollChargesPaise: input.tollChargesPaise,
            includedChargeLabels: input.includedChargeLabels,
            excludedChargeLabels: input.excludedChargeLabels,
            seasonalPricingApplicable: input.seasonalPricingApplicable,
            pricingNotes: input.pricingNotes ?? null,
            isActive: input.isActive,
          })
          .returning();

        return inserted[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to create vehicle pricing.");
      }
    }),

  updateVehiclePricing: localToursAdminQuery
    .input(updateVehiclePricingInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, packageId, ...fields } = input;

      const existingRows = await db
        .select()
        .from(schema.localTourVehiclePricing)
        .where(eq(schema.localTourVehiclePricing.id, id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Vehicle pricing record not found.",
        });
      }
      if (packageId !== undefined && existing.packageId !== packageId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Vehicle pricing record does not belong to this package.",
        });
      }
      if (Object.keys(fields).length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No fields provided to update.",
        });
      }

      try {
        const updated = await db
          .update(schema.localTourVehiclePricing)
          .set(fields)
          .where(eq(schema.localTourVehiclePricing.id, id))
          .returning();
        return updated[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to update vehicle pricing.");
      }
    }),

  setVehiclePricingActive: localToursAdminQuery
    .input(setPackageScopedActiveInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const existingRows = await db
        .select()
        .from(schema.localTourVehiclePricing)
        .where(eq(schema.localTourVehiclePricing.id, input.id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Vehicle pricing record not found.",
        });
      }
      if (
        input.packageId !== undefined &&
        existing.packageId !== input.packageId
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Vehicle pricing record does not belong to this package.",
        });
      }

      const updated = await db
        .update(schema.localTourVehiclePricing)
        .set({ isActive: input.isActive })
        .where(eq(schema.localTourVehiclePricing.id, input.id))
        .returning();
      return updated[0];
    }),
};
