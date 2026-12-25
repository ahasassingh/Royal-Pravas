import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import * as schema from "../../../db/schema.js";
import { normalizeDestinationKey } from "../../../contracts/local-tour-customizer.js";
import { localToursAdminQuery } from "../../middleware.js";
import { getDb } from "../../queries/connection.js";
import {
  escapeIlikePattern,
  handleLocalTourDbError,
  requirePackageExists,
  type DbClient,
} from "./errors.js";
import {
  createPackageInput,
  duplicatePackageInput,
  idInput,
  listAdminPackagesInput,
  setActiveInput,
  updatePackageInput,
} from "./schemas.js";

async function generateUniqueSlug(
  db: DbClient,
  baseSlug: string,
  requestedSlug?: string,
): Promise<string> {
  if (requestedSlug) {
    const existing = await db
      .select({ id: schema.localTourPackages.id })
      .from(schema.localTourPackages)
      .where(eq(schema.localTourPackages.slug, requestedSlug))
      .limit(1);
    if (existing[0]) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `Slug "${requestedSlug}" is already in use.`,
      });
    }
    return requestedSlug;
  }

  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const candidate =
      attempt === 1 ? `${baseSlug}-copy` : `${baseSlug}-copy-${attempt}`;
    const existing = await db
      .select({ id: schema.localTourPackages.id })
      .from(schema.localTourPackages)
      .where(eq(schema.localTourPackages.slug, candidate))
      .limit(1);
    if (!existing[0]) {
      return candidate;
    }
  }

  return `${baseSlug}-copy-${Date.now()}`;
}

export const adminPackageProcedures = {
  listPackages: localToursAdminQuery
    .input(listAdminPackagesInput)
    .query(async ({ input }) => {
      const db = getDb();
      const conditions = [];

      if (input?.departureCity) {
        conditions.push(
          ilike(
            schema.localTourPackages.departureCity,
            escapeIlikePattern(input.departureCity),
          ),
        );
      }

      if (input?.isActive !== undefined) {
        conditions.push(eq(schema.localTourPackages.isActive, input.isActive));
      }

      if (input?.search) {
        const pattern = `%${escapeIlikePattern(input.search)}%`;
        const searchCond = or(
          ilike(schema.localTourPackages.title, pattern),
          ilike(schema.localTourPackages.destination, pattern),
          ilike(schema.localTourPackages.slug, pattern),
        );
        if (searchCond) {
          conditions.push(searchCond);
        }
      }

      return db
        .select()
        .from(schema.localTourPackages)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(
          desc(schema.localTourPackages.createdAt),
          desc(schema.localTourPackages.id),
        );
    }),

  listDestinationSummaries: localToursAdminQuery.query(async () => {
    const db = getDb();
    const [
      packages,
      pkgAttrCounts,
      destAttrStats,
      vehicleRateCounts,
      hotelCounts,
      zoneTravelCounts,
      intercityTravelCounts,
    ] = await Promise.all([
      db
        .select()
        .from(schema.localTourPackages)
        .orderBy(
          desc(schema.localTourPackages.createdAt),
          desc(schema.localTourPackages.id),
        ),
      db
        .select({
          packageId: schema.localTourPackageAttractions.packageId,
          totalCount: sql<number>`count(*)::int`,
          activeCount: sql<number>`coalesce(sum(case when ${schema.localTourAttractions.isActive} = true then 1 else 0 end), 0)::int`,
          verifiedCount: sql<number>`coalesce(sum(case when ${schema.localTourAttractions.coordinateVerificationStatus} = 'agency_verified' then 1 else 0 end), 0)::int`,
          missingCoordsCount: sql<number>`coalesce(sum(case when ${schema.localTourAttractions.latitude} is null or ${schema.localTourAttractions.longitude} is null then 1 else 0 end), 0)::int`,
          needsReviewCount: sql<number>`coalesce(sum(case when ${schema.localTourAttractions.latitude} is not null and ${schema.localTourAttractions.longitude} is not null and ${schema.localTourAttractions.coordinateVerificationStatus} <> 'agency_verified' then 1 else 0 end), 0)::int`,
          roadAccessReviewCount: sql<number>`coalesce(sum(case when ${schema.localTourAttractions.roadAccessible} = false and (${schema.localTourAttractions.roadAccessLatitude} is null or ${schema.localTourAttractions.roadAccessLongitude} is null) then 1 else 0 end), 0)::int`,
          missingPhotosCount: sql<number>`coalesce(sum(case when jsonb_array_length(coalesce(${schema.localTourAttractions.images}, '[]'::jsonb)) = 0 then 1 else 0 end), 0)::int`,
        })
        .from(schema.localTourPackageAttractions)
        .innerJoin(
          schema.localTourAttractions,
          eq(
            schema.localTourPackageAttractions.attractionId,
            schema.localTourAttractions.id,
          ),
        )
        .groupBy(schema.localTourPackageAttractions.packageId),
      db
        .select({
          destinationKey: schema.localTourAttractions.destinationKey,
          catalogueCount: sql<number>`count(*)::int`,
        })
        .from(schema.localTourAttractions)
        .groupBy(schema.localTourAttractions.destinationKey),
      db
        .select({
          packageId: schema.localTourVehiclePricing.packageId,
          count: sql<number>`count(*)::int`,
        })
        .from(schema.localTourVehiclePricing)
        .groupBy(schema.localTourVehiclePricing.packageId),
      db
        .select({
          packageId: schema.localTourPackageHotels.packageId,
          count: sql<number>`count(*)::int`,
        })
        .from(schema.localTourPackageHotels)
        .groupBy(schema.localTourPackageHotels.packageId),
      db
        .select({
          destinationKey: schema.localTourZoneTravelTimes.destinationKey,
          count: sql<number>`count(*)::int`,
        })
        .from(schema.localTourZoneTravelTimes)
        .groupBy(schema.localTourZoneTravelTimes.destinationKey),
      db
        .select({
          destinationKey: schema.localTourIntercityTravelTimes.destinationKey,
          count: sql<number>`count(*)::int`,
        })
        .from(schema.localTourIntercityTravelTimes)
        .groupBy(schema.localTourIntercityTravelTimes.destinationKey),
    ]);

    const attrByPkg = new Map(pkgAttrCounts.map((r) => [r.packageId, r]));
    const catalogueByDest = new Map(
      destAttrStats.map((r) => [r.destinationKey, r.catalogueCount]),
    );
    const vehByPkg = new Map(vehicleRateCounts.map((r) => [r.packageId, r.count]));
    const hotelByPkg = new Map(hotelCounts.map((r) => [r.packageId, r.count]));
    const zoneByDest = new Map(
      zoneTravelCounts.map((r) => [r.destinationKey, r.count]),
    );
    const intercityByDest = new Map(
      intercityTravelCounts.map((r) => [r.destinationKey, r.count]),
    );

    return packages.map((pkg) => {
      const destKey =
        pkg.destinationKey ?? normalizeDestinationKey(pkg.destination);
      const a = attrByPkg.get(pkg.id);
      return {
        id: pkg.id,
        title: pkg.title,
        slug: pkg.slug,
        departureCity: pkg.departureCity,
        destination: pkg.destination,
        destinationKey: destKey,
        shortDescription: pkg.shortDescription,
        durationDays: pkg.durationDays,
        nights: pkg.durationNights,
        totalDistanceKm: pkg.totalDistanceKm,
        heroImage: pkg.heroImage,
        isActive: pkg.isActive,
        isCustomizable: pkg.isCustomizable,
        isFeatured: false,
        oneDaySupported:
          pkg.planningPolicy?.oneDaySupported ?? pkg.durationDays <= 1,
        maxDurationDays: pkg.maxDurationDays,
        dynamicRoutingEnabled:
          pkg.planningPolicy?.dynamicRoutingEnabled ?? false,
        attractionCount: a?.totalCount ?? 0,
        activeAttractionCount: a?.activeCount ?? 0,
        verifiedAttractionCount: a?.verifiedCount ?? 0,
        missingCoordsCount: a?.missingCoordsCount ?? 0,
        needsReviewCount: a?.needsReviewCount ?? 0,
        roadAccessReviewCount: a?.roadAccessReviewCount ?? 0,
        missingPhotosCount: a?.missingPhotosCount ?? 0,
        catalogueAttractionCount: catalogueByDest.get(destKey) ?? 0,
        vehicleRatesCount: vehByPkg.get(pkg.id) ?? 0,
        hotelAssignmentsCount: hotelByPkg.get(pkg.id) ?? 0,
        zoneTravelCount: zoneByDest.get(destKey) ?? 0,
        intercityTravelCount: intercityByDest.get(destKey) ?? 0,
      };
    });
  }),

  getPackage: localToursAdminQuery
    .input(idInput)
    .query(async ({ input }) => {
      const db = getDb();
      const pkg = await requirePackageExists(db, input.id);

      const [days, vehiclePricing, packageHotels, addons, pricingRules] =
        await Promise.all([
          db
            .select()
            .from(schema.localTourItineraryDays)
            .where(eq(schema.localTourItineraryDays.packageId, pkg.id))
            .orderBy(
              asc(schema.localTourItineraryDays.dayNumber),
              asc(schema.localTourItineraryDays.id),
            ),
          db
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
            .where(eq(schema.localTourVehiclePricing.packageId, pkg.id))
            .orderBy(asc(schema.localTourVehiclePricing.basePricePaise)),
          db
            .select({
              id: schema.localTourPackageHotels.id,
              packageId: schema.localTourPackageHotels.packageId,
              hotelId: schema.localTourPackageHotels.hotelId,
              itineraryDayId: schema.localTourPackageHotels.itineraryDayId,
              checkInTime: schema.localTourPackageHotels.checkInTime,
              checkOutTime: schema.localTourPackageHotels.checkOutTime,
              roomInformation: schema.localTourPackageHotels.roomInformation,
              notes: schema.localTourPackageHotels.notes,
              displayOrder: schema.localTourPackageHotels.displayOrder,
              createdAt: schema.localTourPackageHotels.createdAt,
              updatedAt: schema.localTourPackageHotels.updatedAt,
              hotel: schema.localTourHotels,
            })
            .from(schema.localTourPackageHotels)
            .innerJoin(
              schema.localTourHotels,
              eq(schema.localTourPackageHotels.hotelId, schema.localTourHotels.id),
            )
            .where(eq(schema.localTourPackageHotels.packageId, pkg.id))
            .orderBy(
              asc(schema.localTourPackageHotels.displayOrder),
              asc(schema.localTourPackageHotels.id),
            ),
          db
            .select()
            .from(schema.localTourAddons)
            .where(eq(schema.localTourAddons.packageId, pkg.id))
            .orderBy(asc(schema.localTourAddons.id)),
          db
            .select()
            .from(schema.localTourSeasonalPricing)
            .where(eq(schema.localTourSeasonalPricing.packageId, pkg.id))
            .orderBy(
              desc(schema.localTourSeasonalPricing.priority),
              asc(schema.localTourSeasonalPricing.startDate),
            ),
        ]);

      const dayIds = days.map((d) => d.id);
      const itemsByDay = new Map<number, schema.LocalTourItineraryItem[]>();
      if (dayIds.length > 0) {
        const items = await db
          .select()
          .from(schema.localTourItineraryItems)
          .where(inArray(schema.localTourItineraryItems.itineraryDayId, dayIds))
          .orderBy(
            asc(schema.localTourItineraryItems.displayOrder),
            asc(schema.localTourItineraryItems.id),
          );
        for (const item of items) {
          const list = itemsByDay.get(item.itineraryDayId) ?? [];
          list.push(item);
          itemsByDay.set(item.itineraryDayId, list);
        }
      }

      return {
        ...pkg,
        itineraryDays: days.map((day) => ({
          ...day,
          items: itemsByDay.get(day.id) ?? [],
        })),
        vehiclePricing,
        packageHotels,
        addons,
        pricingRules,
      };
    }),

  createPackage: localToursAdminQuery
    .input(createPackageInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      try {
        const existing = await db
          .select({ id: schema.localTourPackages.id })
          .from(schema.localTourPackages)
          .where(eq(schema.localTourPackages.slug, input.slug))
          .limit(1);
        if (existing[0]) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `A package with slug "${input.slug}" already exists.`,
          });
        }

        const inserted = await db
          .insert(schema.localTourPackages)
          .values({
            title: input.title,
            slug: input.slug,
            departureCity: input.departureCity,
            destination: input.destination,
            destinationKey: normalizeDestinationKey(input.destination),
            shortDescription: input.shortDescription ?? null,
            description: input.description ?? null,
            durationDays: input.durationDays,
            durationNights: input.durationNights,
            totalDistanceKm: input.totalDistanceKm ?? null,
            heroImage: input.heroImage ?? null,
            galleryImages: input.galleryImages,
            inclusions: input.inclusions,
            exclusions: input.exclusions,
            importantInformation: input.importantInformation ?? null,
            cancellationPolicy: input.cancellationPolicy ?? null,
            isActive: input.isActive,
          })
          .returning();

        return inserted[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to create local tour package.");
      }
    }),

  updatePackage: localToursAdminQuery
    .input(updatePackageInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, ...fields } = input;
      await requirePackageExists(db, id);

      if (Object.keys(fields).length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No fields provided to update.",
        });
      }

      try {
        if (fields.slug !== undefined) {
          const duplicate = await db
            .select({ id: schema.localTourPackages.id })
            .from(schema.localTourPackages)
            .where(
              and(
                eq(schema.localTourPackages.slug, fields.slug),
                ne(schema.localTourPackages.id, id),
              ),
            )
            .limit(1);
          if (duplicate[0]) {
            throw new TRPCError({
              code: "CONFLICT",
              message: `A package with slug "${fields.slug}" already exists.`,
            });
          }
        }

        let nextDestinationKey: string | undefined;
        if (fields.destination !== undefined) {
          nextDestinationKey = normalizeDestinationKey(fields.destination);
          const conflictingMappings = await db
            .select({
              id: schema.localTourPackageAttractions.id,
              attractionName: schema.localTourAttractions.name,
              attractionDestination: schema.localTourAttractions.destination,
            })
            .from(schema.localTourPackageAttractions)
            .innerJoin(
              schema.localTourAttractions,
              eq(
                schema.localTourPackageAttractions.attractionId,
                schema.localTourAttractions.id,
              ),
            )
            .where(
              and(
                eq(schema.localTourPackageAttractions.packageId, id),
                ne(
                  schema.localTourAttractions.destinationKey,
                  nextDestinationKey,
                ),
              ),
            )
            .limit(1);

          if (conflictingMappings[0]) {
            throw new TRPCError({
              code: "CONFLICT",
              message: `Cannot change package destination to "${fields.destination}" while attraction "${conflictingMappings[0].attractionName}" (${conflictingMappings[0].attractionDestination}) is mapped to this package. Remove mismatched attraction mappings first.`,
            });
          }
        }

        const updated = await db
          .update(schema.localTourPackages)
          .set({
            ...fields,
            ...(nextDestinationKey !== undefined
              ? { destinationKey: nextDestinationKey }
              : {}),
          })
          .where(eq(schema.localTourPackages.id, id))
          .returning();

        return updated[0];
      } catch (err) {
        handleLocalTourDbError(err, "Failed to update local tour package.");
      }
    }),

  setPackageActive: localToursAdminQuery
    .input(setActiveInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      await requirePackageExists(db, input.id);

      const updated = await db
        .update(schema.localTourPackages)
        .set({ isActive: input.isActive })
        .where(eq(schema.localTourPackages.id, input.id))
        .returning();

      return updated[0];
    }),

  duplicatePackage: localToursAdminQuery
    .input(duplicatePackageInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      try {
        return await db.transaction(async (tx) => {
          const source = await requirePackageExists(tx, input.id);
          const newSlug = await generateUniqueSlug(
            tx,
            source.slug,
            input.newSlug,
          );
          const newTitle = input.newTitle ?? `${source.title} (Copy)`;

          const [createdPkg] = await tx
            .insert(schema.localTourPackages)
            .values({
              title: newTitle,
              slug: newSlug,
              departureCity: source.departureCity,
              destination: source.destination,
              shortDescription: source.shortDescription,
              description: source.description,
              durationDays: source.durationDays,
              durationNights: source.durationNights,
              totalDistanceKm: source.totalDistanceKm,
              heroImage: source.heroImage,
              galleryImages: source.galleryImages,
              inclusions: source.inclusions,
              exclusions: source.exclusions,
              importantInformation: source.importantInformation,
              cancellationPolicy: source.cancellationPolicy,
              isActive: false,
            })
            .returning();

          const sourceDays = await tx
            .select()
            .from(schema.localTourItineraryDays)
            .where(eq(schema.localTourItineraryDays.packageId, source.id))
            .orderBy(asc(schema.localTourItineraryDays.dayNumber));

          const dayIdMap = new Map<number, number>();
          for (const day of sourceDays) {
            const [createdDay] = await tx
              .insert(schema.localTourItineraryDays)
              .values({
                packageId: createdPkg.id,
                dayNumber: day.dayNumber,
                title: day.title,
                description: day.description,
              })
              .returning();
            dayIdMap.set(day.id, createdDay.id);
          }

          if (sourceDays.length > 0) {
            const sourceDayIds = sourceDays.map((d) => d.id);
            const sourceItems = await tx
              .select()
              .from(schema.localTourItineraryItems)
              .where(
                inArray(
                  schema.localTourItineraryItems.itineraryDayId,
                  sourceDayIds,
                ),
              )
              .orderBy(
                asc(schema.localTourItineraryItems.displayOrder),
                asc(schema.localTourItineraryItems.id),
              );

            if (sourceItems.length > 0) {
              await tx.insert(schema.localTourItineraryItems).values(
                sourceItems.map((item) => {
                  const mappedDayId = dayIdMap.get(item.itineraryDayId);
                  if (!mappedDayId) {
                    throw new TRPCError({
                      code: "INTERNAL_SERVER_ERROR",
                      message: "Failed to map itinerary day during duplication.",
                    });
                  }
                  return {
                    itineraryDayId: mappedDayId,
                    title: item.title,
                    description: item.description,
                    location: item.location,
                    arrivalTime: item.arrivalTime,
                    departureTime: item.departureTime,
                    activityType: item.activityType,
                    displayOrder: item.displayOrder,
                  };
                }),
              );
            }
          }

          const sourceHotels = await tx
            .select()
            .from(schema.localTourPackageHotels)
            .where(eq(schema.localTourPackageHotels.packageId, source.id))
            .orderBy(asc(schema.localTourPackageHotels.displayOrder));

          if (sourceHotels.length > 0) {
            await tx.insert(schema.localTourPackageHotels).values(
              sourceHotels.map((ph) => ({
                packageId: createdPkg.id,
                hotelId: ph.hotelId,
                itineraryDayId: ph.itineraryDayId
                  ? (dayIdMap.get(ph.itineraryDayId) ?? null)
                  : null,
                checkInTime: ph.checkInTime,
                checkOutTime: ph.checkOutTime,
                roomInformation: ph.roomInformation,
                notes: ph.notes,
                displayOrder: ph.displayOrder,
              })),
            );
          }

          const sourceAddons = await tx
            .select()
            .from(schema.localTourAddons)
            .where(eq(schema.localTourAddons.packageId, source.id))
            .orderBy(asc(schema.localTourAddons.id));

          if (sourceAddons.length > 0) {
            await tx.insert(schema.localTourAddons).values(
              sourceAddons.map((addon) => ({
                packageId: createdPkg.id,
                name: addon.name,
                description: addon.description,
                pricePaise: addon.pricePaise,
                pricingType: addon.pricingType,
                isOptional: addon.isOptional,
                isActive: addon.isActive,
              })),
            );
          }

          const sourcePricing = await tx
            .select()
            .from(schema.localTourVehiclePricing)
            .where(eq(schema.localTourVehiclePricing.packageId, source.id))
            .orderBy(asc(schema.localTourVehiclePricing.id));

          if (sourcePricing.length > 0) {
            await tx.insert(schema.localTourVehiclePricing).values(
              sourcePricing.map((vp) => ({
                packageId: createdPkg.id,
                vehicleId: vp.vehicleId,
                basePricePaise: vp.basePricePaise,
                includedKm: vp.includedKm,
                extraKmRatePaise: vp.extraKmRatePaise,
                driverAllowancePaise: vp.driverAllowancePaise,
                additionalChargesPaise: vp.additionalChargesPaise,
                pricingNotes: vp.pricingNotes,
                isActive: vp.isActive,
              })),
            );
          }

          return createdPkg;
        });
      } catch (err) {
        handleLocalTourDbError(err, "Failed to duplicate local tour package.");
      }
    }),
};
