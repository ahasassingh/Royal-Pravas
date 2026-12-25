import { TRPCError } from "@trpc/server";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import * as schema from "../../../db/schema.js";
import { localToursAdminQuery } from "../../middleware.js";
import { getDb } from "../../queries/connection.js";
import {
  handleLocalTourDbError,
  requirePackageExists,
  requirePackageVehiclePricing,
  requireVehicleExists,
} from "./errors.js";
import {
  createAddonInput,
  createPricingRuleInput,
  packageIdInput,
  setPackageScopedActiveInput,
  updateAddonInput,
  updatePricingRuleInput,
  validatePricingRuleValues,
} from "./schemas.js";

export const adminAddonAndPricingProcedures = {
  listAllAddons: localToursAdminQuery
    .input(z.object({ packageId: z.number().int().positive().optional() }).optional())
    .query(async ({ input }) => {
      const db = getDb();
      return db
        .select({
          addon: schema.localTourAddons,
          packageTitle: schema.localTourPackages.title,
          packageDestination: schema.localTourPackages.destination,
        })
        .from(schema.localTourAddons)
        .innerJoin(
          schema.localTourPackages,
          eq(schema.localTourAddons.packageId, schema.localTourPackages.id),
        )
        .where(
          input?.packageId
            ? eq(schema.localTourAddons.packageId, input.packageId)
            : undefined,
        )
        .orderBy(
          asc(schema.localTourAddons.packageId),
          asc(schema.localTourAddons.id),
        );
    }),

  listAllPricingRules: localToursAdminQuery
    .input(z.object({ packageId: z.number().int().positive().optional() }).optional())
    .query(async ({ input }) => {
      const db = getDb();
      return db
        .select({
          rule: schema.localTourSeasonalPricing,
          packageTitle: schema.localTourPackages.title,
          packageDestination: schema.localTourPackages.destination,
          vehicleName: schema.localTourVehicles.name,
        })
        .from(schema.localTourSeasonalPricing)
        .innerJoin(
          schema.localTourPackages,
          eq(
            schema.localTourSeasonalPricing.packageId,
            schema.localTourPackages.id,
          ),
        )
        .leftJoin(
          schema.localTourVehicles,
          eq(
            schema.localTourSeasonalPricing.vehicleId,
            schema.localTourVehicles.id,
          ),
        )
        .where(
          input?.packageId
            ? eq(schema.localTourSeasonalPricing.packageId, input.packageId)
            : undefined,
        )
        .orderBy(
          desc(schema.localTourSeasonalPricing.priority),
          asc(schema.localTourSeasonalPricing.startDate),
          asc(schema.localTourSeasonalPricing.id),
        );
    }),

  listAddons: localToursAdminQuery
    .input(packageIdInput)
    .query(async ({ input }) => {
      const db = getDb();
      await requirePackageExists(db, input.packageId);

      return db
        .select()
        .from(schema.localTourAddons)
        .where(eq(schema.localTourAddons.packageId, input.packageId))
        .orderBy(asc(schema.localTourAddons.id));
    }),

  createAddon: localToursAdminQuery
    .input(createAddonInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      await requirePackageExists(db, input.packageId);

      try {
        const inserted = await db
          .insert(schema.localTourAddons)
          .values({
            packageId: input.packageId,
            name: input.name,
            description: input.description ?? null,
            pricePaise: input.pricePaise,
            pricingType: input.pricingType,
            isOptional: input.isOptional,
            isActive: input.isActive,
          })
          .returning();
        return inserted[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to create add-on.");
      }
    }),

  updateAddon: localToursAdminQuery
    .input(updateAddonInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, packageId, ...fields } = input;

      const existingRows = await db
        .select()
        .from(schema.localTourAddons)
        .where(eq(schema.localTourAddons.id, id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Add-on not found.",
        });
      }
      if (packageId !== undefined && existing.packageId !== packageId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Add-on does not belong to this package.",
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
          .update(schema.localTourAddons)
          .set(fields)
          .where(eq(schema.localTourAddons.id, id))
          .returning();
        return updated[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to update add-on.");
      }
    }),

  setAddonActive: localToursAdminQuery
    .input(setPackageScopedActiveInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const existingRows = await db
        .select()
        .from(schema.localTourAddons)
        .where(eq(schema.localTourAddons.id, input.id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Add-on not found.",
        });
      }
      if (
        input.packageId !== undefined &&
        existing.packageId !== input.packageId
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Add-on does not belong to this package.",
        });
      }

      const updated = await db
        .update(schema.localTourAddons)
        .set({ isActive: input.isActive })
        .where(eq(schema.localTourAddons.id, input.id))
        .returning();
      return updated[0];
    }),

  listPricingRules: localToursAdminQuery
    .input(packageIdInput)
    .query(async ({ input }) => {
      const db = getDb();
      await requirePackageExists(db, input.packageId);

      return db
        .select()
        .from(schema.localTourSeasonalPricing)
        .where(eq(schema.localTourSeasonalPricing.packageId, input.packageId))
        .orderBy(
          desc(schema.localTourSeasonalPricing.priority),
          asc(schema.localTourSeasonalPricing.startDate),
          asc(schema.localTourSeasonalPricing.id),
        );
    }),

  createPricingRule: localToursAdminQuery
    .input(createPricingRuleInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      await requirePackageExists(db, input.packageId);

      if (input.vehicleId !== undefined && input.vehicleId !== null) {
        await requireVehicleExists(db, input.vehicleId);
        await requirePackageVehiclePricing(db, input.packageId, input.vehicleId);
      }

      try {
        const inserted = await db
          .insert(schema.localTourSeasonalPricing)
          .values({
            packageId: input.packageId,
            vehicleId: input.vehicleId ?? null,
            name: input.name,
            ruleType: input.ruleType,
            adjustmentMode: input.adjustmentMode,
            amountPaise: input.amountPaise ?? null,
            percentageBps: input.percentageBps ?? null,
            startDate: input.startDate,
            endDate: input.endDate,
            priority: input.priority,
            isActive: input.isActive,
            notes: input.notes ?? null,
          })
          .returning();
        return inserted[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to create pricing rule.");
      }
    }),

  updatePricingRule: localToursAdminQuery
    .input(updatePricingRuleInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, packageId, ...fields } = input;

      const existingRows = await db
        .select()
        .from(schema.localTourSeasonalPricing)
        .where(eq(schema.localTourSeasonalPricing.id, id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Pricing rule not found.",
        });
      }
      if (packageId !== undefined && existing.packageId !== packageId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Pricing rule does not belong to this package.",
        });
      }
      if (Object.keys(fields).length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No fields provided to update.",
        });
      }

      const merged = {
        ruleType: fields.ruleType ?? existing.ruleType,
        adjustmentMode: fields.adjustmentMode ?? existing.adjustmentMode,
        amountPaise:
          fields.amountPaise !== undefined
            ? fields.amountPaise
            : existing.amountPaise,
        percentageBps:
          fields.percentageBps !== undefined
            ? fields.percentageBps
            : existing.percentageBps,
        startDate: fields.startDate ?? existing.startDate,
        endDate: fields.endDate ?? existing.endDate,
      };

      const validation = z
        .object({
          ruleType: z.enum(["seasonal_override", "surcharge", "discount"]),
          adjustmentMode: z.enum(["fixed_paise", "percentage_bps"]),
          amountPaise: z.number().int().min(0).nullable(),
          percentageBps: z.number().int().min(0).nullable(),
          startDate: z.string(),
          endDate: z.string(),
        })
        .superRefine(validatePricingRuleValues)
        .safeParse(merged);

      if (!validation.success) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            validation.error.issues[0]?.message ??
            "Invalid pricing rule configuration.",
        });
      }

      const nextVehicleId =
        fields.vehicleId !== undefined ? fields.vehicleId : existing.vehicleId;
      if (nextVehicleId !== null && nextVehicleId !== undefined) {
        await requireVehicleExists(db, nextVehicleId);
        await requirePackageVehiclePricing(db, existing.packageId, nextVehicleId);
      }

      try {
        const updated = await db
          .update(schema.localTourSeasonalPricing)
          .set(fields)
          .where(eq(schema.localTourSeasonalPricing.id, id))
          .returning();
        return updated[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to update pricing rule.");
      }
    }),

  setPricingRuleActive: localToursAdminQuery
    .input(setPackageScopedActiveInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const existingRows = await db
        .select()
        .from(schema.localTourSeasonalPricing)
        .where(eq(schema.localTourSeasonalPricing.id, input.id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Pricing rule not found.",
        });
      }
      if (
        input.packageId !== undefined &&
        existing.packageId !== input.packageId
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Pricing rule does not belong to this package.",
        });
      }

      const updated = await db
        .update(schema.localTourSeasonalPricing)
        .set({ isActive: input.isActive })
        .where(eq(schema.localTourSeasonalPricing.id, input.id))
        .returning();
      return updated[0];
    }),
};
