import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import * as schema from "../../../db/schema.js";
import { localToursAdminQuery } from "../../middleware.js";
import { getDb } from "../../queries/connection.js";
import { computeCustomItineraryPricing } from "./custom-pricing-engine.js";
import { calculateLocalTourPrice } from "./pricing-engine.js";
import type { VehiclePricingModel } from "../../../contracts/local-tour-customizer.js";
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

  listAllVehiclePricing: localToursAdminQuery.query(async () => {
    const db = getDb();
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
      .orderBy(
        asc(schema.localTourVehiclePricing.packageId),
        asc(schema.localTourVehiclePricing.basePricePaise),
        asc(schema.localTourVehiclePricing.id),
      );
  }),

  previewVehiclePricing: localToursAdminQuery
    .input(
      z.object({
        packageId: z.number().int().positive(),
        vehicleId: z.number().int().positive(),
        travelDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        durationDays: z.number().int().min(1).max(30).default(1),
        nights: z.number().int().min(0).max(29).default(0),
        adults: z.number().int().min(1).max(50).default(2),
        children: z.number().int().min(0).max(50).default(0),
        seniorCitizens: z.number().int().min(0).max(50).default(0),
        estimatedRoadDistanceKm: z.number().int().min(0).max(10000).nullable().default(null),
        accommodationArrangement: z
          .enum(["agency_arranged", "customer_arranged", "not_required"])
          .default("not_required"),
        preferredHotelId: z.number().int().positive().nullable().default(null),
        roomsRequested: z.number().int().min(1).max(20).nullable().default(null),
        extraBedsRequested: z.number().int().min(0).max(20).default(0),
        selectedAddons: z
          .array(
            z.object({
              addonId: z.number().int().positive(),
              quantity: z.number().int().min(1).max(50).default(1),
            }),
          )
          .default([]),
      }),
    )
    .query(async ({ input }) => {
      const db = getDb();
      const pkg = await requirePackageExists(db, input.packageId);
      const vehicle = await requireVehicleExists(db, input.vehicleId);

      const [pricingRows, seasonalRows, addonRows, pkgHotelRows] =
        await Promise.all([
          db
            .select()
            .from(schema.localTourVehiclePricing)
            .where(
              and(
                eq(schema.localTourVehiclePricing.packageId, input.packageId),
                eq(schema.localTourVehiclePricing.vehicleId, input.vehicleId),
              ),
            )
            .limit(1),
          db
            .select()
            .from(schema.localTourSeasonalPricing)
            .where(eq(schema.localTourSeasonalPricing.packageId, input.packageId))
            .orderBy(desc(schema.localTourSeasonalPricing.priority)),
          db
            .select()
            .from(schema.localTourAddons)
            .where(
              and(
                eq(schema.localTourAddons.packageId, input.packageId),
                eq(schema.localTourAddons.isActive, true),
              ),
            ),
          input.preferredHotelId
            ? db
                .select({
                  pkgHotel: schema.localTourPackageHotels,
                  hotelName: schema.localTourHotels.name,
                })
                .from(schema.localTourPackageHotels)
                .innerJoin(
                  schema.localTourHotels,
                  eq(
                    schema.localTourPackageHotels.hotelId,
                    schema.localTourHotels.id,
                  ),
                )
                .where(
                  and(
                    eq(
                      schema.localTourPackageHotels.packageId,
                      input.packageId,
                    ),
                    eq(
                      schema.localTourPackageHotels.hotelId,
                      input.preferredHotelId,
                    ),
                  ),
                )
                .limit(1)
            : Promise.resolve([]),
        ]);

      const vp = pricingRows[0] ?? null;

      if (!vp || !vp.isActive) {
        return {
          mode: "quotation_required" as const,
          isPreviewOnly: true as const,
          completeness: "quotation_required" as const,
          reason: !vp
            ? "No package-specific rate is configured for this vehicle. Missing pricing is treated as quotation required (never ₹0)."
            : "This vehicle rate is currently inactive.",
          pricingModel: vp?.pricingModel ?? null,
          totalPaise: null,
          lineItems: [] as Array<{
            key: string;
            label: string;
            amountPaise: number | null;
            status: string;
            notes: string | null;
          }>,
          pendingCharges: [
            {
              key: "vehicle",
              label: `${vehicle.name} Rate`,
              reason: !vp ? "Missing vehicle pricing configuration." : "Vehicle pricing is inactive.",
            },
          ],
          appliedPricingRuleIds: [] as number[],
          warnings: [] as string[],
        };
      }

      const seasonalRules = seasonalRows.map((r) => ({
        id: r.id,
        vehicleId: r.vehicleId,
        name: r.name,
        ruleType: r.ruleType,
        adjustmentMode: r.adjustmentMode,
        amountPaise: r.amountPaise,
        percentageBps: r.percentageBps,
        startDate: r.startDate,
        endDate: r.endDate,
        priority: r.priority,
        isActive: r.isActive,
      }));

      // If fixed package and 1-day or legacy pure calculation without custom nights/hotel
      if (
        !pkg.isCustomizable &&
        vp.pricingModel === "fixed_package" &&
        input.accommodationArrangement === "not_required"
      ) {
        const [y, m, d] = input.travelDate.split("-").map(Number);
        const retDt = new Date(
          Date.UTC(y!, m! - 1, d! + Math.max(0, input.durationDays - 1)),
        );
        const returnDate = retDt.toISOString().slice(0, 10);
        const pure = calculateLocalTourPrice({
          packageId: pkg.id,
          packageTitle: pkg.title,
          packageSlug: pkg.slug,
          vehicleId: vehicle.id,
          vehicleName: vehicle.name,
          vehicleCategory: vehicle.category,
          basePricePaise: vp.basePricePaise,
          includedKm: vp.includedKm,
          extraKmRatePaise: vp.extraKmRatePaise,
          driverAllowancePaise: vp.driverAllowancePaise,
          additionalChargesPaise: vp.additionalChargesPaise,
          pricingNotes: vp.pricingNotes,
          travelDate: input.travelDate,
          returnDate,
          adults: input.adults,
          children: input.children + input.seniorCitizens,
          seasonalRules: vp.seasonalPricingApplicable ? seasonalRules : [],
          addonsCatalog: addonRows,
          selectedAddons: input.selectedAddons,
        });

        const lineItems = [
          {
            key: "vehicle_base",
            label: `${vehicle.name} (Fixed Package Base)`,
            amountPaise: pure.basePricePaise,
            status: "configured",
            notes: null,
          },
          ...(pure.seasonalAdjustmentPaise !== 0
            ? [
                {
                  key: "seasonal",
                  label: "Seasonal Adjustment (Pro-rata)",
                  amountPaise: pure.seasonalAdjustmentPaise,
                  status: "configured",
                  notes: null,
                },
              ]
            : []),
          ...(pure.driverAllowancePaise > 0
            ? [
                {
                  key: "driver_allowance",
                  label: "Driver Allowance",
                  amountPaise: pure.driverAllowancePaise,
                  status: "configured",
                  notes: null,
                },
              ]
            : []),
          ...(pure.additionalChargesPaise > 0
            ? [
                {
                  key: "additional",
                  label: "Additional Charges",
                  amountPaise: pure.additionalChargesPaise,
                  status: "configured",
                  notes: null,
                },
              ]
            : []),
          ...pure.addons.map((a) => ({
            key: `addon_${a.addonId}`,
            label: `${a.name} (${a.pricingType === "per_person" ? `${a.quantity} pax` : `×${a.quantity}`})`,
            amountPaise: a.totalPaise,
            status: "configured",
            notes: null,
          })),
        ];

        return {
          mode: "fixed_engine" as const,
          isPreviewOnly: true as const,
          completeness: "complete_indicative" as const,
          reason: null,
          pricingModel: vp.pricingModel as VehiclePricingModel,
          totalPaise: pure.totalQuotedPaise,
          lineItems,
          pendingCharges: [],
          appliedPricingRuleIds: pure.appliedPricingRuleIds,
          warnings: [],
        };
      }

      const hotelRow = pkgHotelRows[0] ?? null;
      const customAddons = input.selectedAddons
        .map((sel) => {
          const found = addonRows.find((a) => a.id === sel.addonId);
          if (!found) return null;
          return {
            addonId: found.id,
            name: found.name,
            pricePaise: found.pricePaise,
            pricingType: found.pricingType,
            quantity: sel.quantity,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const customResult = computeCustomItineraryPricing({
        feasibility: {
          recommendedDays: input.durationDays,
          overnightNights: input.nights,
          selectedAttractionCount: 0,
          scheduledAttractionCount: 0,
          unscheduledAttractions: [],
          feasibilityStatus: "comfortable",
          requiresOvernightConfirmation: input.nights > 0,
          totalSightseeingMinutes: 0,
          totalTravelMinutes: 0,
          totalDriverDutyMinutes: 0,
          totalDriverDrivingMinutes: 0,
          estimatedDistanceKm: input.estimatedRoadDistanceKm ?? 0,
          distanceIsApproximate: input.estimatedRoadDistanceKm === null,
          proposedDays: [],
          warnings: [],
          itineraryFingerprint: "admin-preview",
        } as unknown as Parameters<typeof computeCustomItineraryPricing>[0]["feasibility"],
        staleItinerary: false,
        travelDate: input.travelDate,
        adults: input.adults,
        children: input.children,
        seniorCitizens: input.seniorCitizens,
        vehicle: {
          vehicleId: vehicle.id,
          name: vehicle.name,
          passengerCapacity: vehicle.passengerCapacity,
          pricingModel: vp.pricingModel as VehiclePricingModel,
          basePricePaise: vp.basePricePaise,
          fixedDurationRates: vp.fixedDurationRates,
          includedKm: vp.includedKm,
          extraKmRatePaise: vp.extraKmRatePaise,
          driverAllowancePaise: vp.driverAllowancePaise,
          overnightVehicleChargePaise: vp.overnightVehicleChargePaise,
          driverOvernightAllowancePaise: vp.driverOvernightAllowancePaise,
          minimumChargePaise: vp.minimumChargePaise,
          parkingChargesPaise: vp.parkingChargesPaise,
          tollChargesPaise: vp.tollChargesPaise,
          additionalChargesPaise: vp.additionalChargesPaise,
          includedChargeLabels: vp.includedChargeLabels,
          excludedChargeLabels: vp.excludedChargeLabels,
          seasonalPricingApplicable: vp.seasonalPricingApplicable,
        },
        estimatedRoadDistanceKm: input.estimatedRoadDistanceKm,
        distanceIsApproximate: input.estimatedRoadDistanceKm === null,
        accommodationArrangement: input.accommodationArrangement,
        preferredHotel: hotelRow
          ? {
              hotelId: hotelRow.pkgHotel.hotelId,
              name: hotelRow.hotelName,
              roomCategory: hotelRow.pkgHotel.roomCategory,
              perRoomPerNightPaise: hotelRow.pkgHotel.perRoomPerNightPaise,
              maxOccupancyPerRoom: hotelRow.pkgHotel.maxOccupancyPerRoom,
              extraBedChargePaise: hotelRow.pkgHotel.extraBedChargePaise,
              mealPlan: hotelRow.pkgHotel.mealPlan,
              mealPlanChargePerPersonPaise:
                hotelRow.pkgHotel.mealPlanChargePerPersonPaise,
              pricingAvailabilityStatus: hotelRow.pkgHotel
                .pricingAvailabilityStatus as
                | "configured"
                | "pending_quotation"
                | "unavailable",
            }
          : null,
        preferredHotelCategory: null,
        roomsRequested: input.roomsRequested,
        extraBedsRequested: input.extraBedsRequested,
        addons: customAddons,
        entryFeeEstimatePaise: null,
        seasonalRules,
        timings: { dbLoadMs: 0 },
      });

      return {
        mode: "custom_engine" as const,
        isPreviewOnly: true as const,
        completeness: customResult.pricingCompletenessStatus,
        reason: customResult.statusBannerMessage,
        pricingModel: vp.pricingModel,
        totalPaise:
          customResult.completeIndicativeTotalPaise ??
          customResult.knownSubtotalPaise,
        lineItems: customResult.lineItems,
        pendingCharges: customResult.pendingCharges,
        appliedPricingRuleIds: customResult.appliedSeasonalRuleIds,
        warnings: customResult.pricingWarnings,
      };
    }),
};
