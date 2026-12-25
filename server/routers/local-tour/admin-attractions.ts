import { z } from "zod";
import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import * as schema from "../../../db/schema.js";
import { localToursAdminQuery } from "../../middleware.js";
import { getDb } from "../../queries/connection.js";
import {
  assignAttractionToPackageSchema,
  createAttractionSchema,
  deleteIntercityTravelTimeSchema,
  mergeWithDefaultPlanningPolicy,
  normalizeDestinationKey,
  normalizeZoneKey,
  reorderPackageAttractionsSchema,
  simulateFeasibilityInputSchema,
  updateAttractionSchema,
  updatePackageAttractionSchema,
  updatePackagePlanningConfigSchema,
  upsertIntercityTravelTimeSchema,
  upsertZoneTravelTimeSchema,
} from "../../../contracts/local-tour-customizer.js";
import { evaluateLocalTourFeasibility } from "../../lib/local-tour-scheduler/index.js";
import { resolveDynamicRoutingForEvaluation } from "./public.js";
import type { NormalizedLocation } from "../../../contracts/location-services.js";
import { auditAttractionCoordinates } from "../../lib/location-services/attraction-resolver.js";
import {
  gatherOrsCandidates,
  searchOverpassAttractions,
  searchWikidataAttractions,
} from "../../lib/location-services/multi-source-geocoder.js";
import { OrsGeocodingProvider } from "../../lib/location-services/providers/ors/geocoding.js";
import { OrsRoutingProvider } from "../../lib/location-services/providers/ors/routing.js";
import {
  isGeocodingProviderConfigured,
  isRoutingProviderConfigured,
} from "../../lib/location-services/provider-factory.js";
import {
  classifyLocationDiagnosticCode,
  LocationServiceError,
} from "../../lib/location-services/errors.js";
import {
  getLocalTourRoutingProvider,
  getOrsApiKey,
  getOrsGeocodingBaseUrl,
  getOrsRoutingBaseUrl,
  isLocalTourDynamicRoutingEnabled,
} from "../../lib/env.js";
import { checkPublicRateLimit } from "../../lib/public-rate-limit.js";
import { consumeProviderQuota } from "../../lib/location-services/quota-manager.js";
import { invalidateSharedRouteCache } from "../../lib/location-services/route-cache.js";

function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const candidate = err as { code?: unknown; cause?: { code?: unknown } };
  return candidate.code === "23505" || candidate.cause?.code === "23505";
}

function isForeignKeyConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const candidate = err as { code?: unknown; cause?: { code?: unknown } };
  return candidate.code === "23503" || candidate.cause?.code === "23503";
}

export const adminAttractionProcedures = {
  // =========================================================================
  // DESTINATION-LEVEL ATTRACTION CATALOGUE
  // =========================================================================

  listAttractions: localToursAdminQuery
    .input(
      z
        .object({
          destination: z.string().trim().optional(),
          search: z.string().trim().optional(),
          includeInactive: z.boolean().default(true),
        })
        .optional(),
    )
    .query(async ({ input }) => {
      const db = getDb();
      const conditions = [];

      if (input?.destination) {
        conditions.push(
          eq(
            schema.localTourAttractions.destinationKey,
            normalizeDestinationKey(input.destination),
          ),
        );
      }
      if (input && !input.includeInactive) {
        conditions.push(eq(schema.localTourAttractions.isActive, true));
      }
      if (input?.search && input.search.trim().length > 0) {
        const term = `%${input.search.trim()}%`;
        conditions.push(
          or(
            ilike(schema.localTourAttractions.name, term),
            ilike(schema.localTourAttractions.zone, term),
            ilike(schema.localTourAttractions.destination, term),
          ),
        );
      }

      return db
        .select()
        .from(schema.localTourAttractions)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(
          asc(schema.localTourAttractions.destination),
          asc(schema.localTourAttractions.zone),
          asc(schema.localTourAttractions.name),
        );
    }),

  createAttraction: localToursAdminQuery
    .input(createAttractionSchema)
    .mutation(async ({ input }) => {
      const db = getDb();
      const destinationKey = normalizeDestinationKey(input.destination);
      const zoneKey = normalizeZoneKey(input.zone);

      try {
        const [created] = await db
          .insert(schema.localTourAttractions)
          .values({
            destination: input.destination,
            destinationKey,
            name: input.name,
            shortDescription: input.shortDescription,
            images: input.images,
            zone: input.zone,
            zoneKey,
            latitude:
              input.latitude != null ? input.latitude.toFixed(6) : null,
            longitude:
              input.longitude != null ? input.longitude.toFixed(6) : null,
            estimatedVisitMinutes: input.estimatedVisitMinutes,
            openingHoursMode: input.openingHoursMode,
            openingTime:
              input.openingHoursMode === "fixed_hours"
                ? (input.openingTime ?? null)
                : null,
            closingTime:
              input.openingHoursMode === "fixed_hours"
                ? (input.closingTime ?? null)
                : null,
            weeklyClosureDays: input.weeklyClosureDays,
            indicativeEntryFeePaise: input.indicativeEntryFeePaise ?? null,
            category: input.category,
            accessibilityInfo: input.accessibilityInfo ?? null,
            walkingIntensity: input.walkingIntensity,
            recommendedVisitTime: input.recommendedVisitTime,
            isActive: input.isActive,
          })
          .returning();
        return created!;
      } catch (err) {
        if (isUniqueConstraintError(err)) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `An attraction named "${input.name}" already exists for ${input.destination}.`,
          });
        }
        throw err;
      }
    }),

  getCoordinateCoverageReport: localToursAdminQuery.query(async () => {
    const db = getDb();
    return auditAttractionCoordinates(db);
  }),

  searchAttractionCoordinateCandidates: localToursAdminQuery
    .input(z.object({ attractionId: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const [attr] = await db
        .select()
        .from(schema.localTourAttractions)
        .where(eq(schema.localTourAttractions.id, input.attractionId))
        .limit(1);
      if (!attr) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Attraction not found.",
        });
      }

      const orsPromise = isGeocodingProviderConfigured()
        ? gatherOrsCandidates({
          name: attr.name,
          zone: attr.zone,
          destination: attr.destination,
          geocoder: new OrsGeocodingProvider({ skipQuota: true }),
        })
        : Promise.resolve([]);

      const [orsCands, overpassCands, wikiCands] = await Promise.all([
        orsPromise,
        searchOverpassAttractions({
          name: attr.name,
          destinationKey: attr.destinationKey,
        }),
        searchWikidataAttractions({
          name: attr.name,
          destination: attr.destination,
        }),
      ]);

      return {
        attractionId: attr.id,
        name: attr.name,
        destination: attr.destination,
        candidates: [...wikiCands, ...overpassCands, ...orsCands].slice(0, 12),
      };
    }),

  updateAttractionCoordinates: localToursAdminQuery
    .input(
      z.object({
        attractionId: z.number().int().positive(),
        latitude: z.number().min(-90).max(90).nullable(),
        longitude: z.number().min(-180).max(180).nullable(),
        coordinateSource: z
          .enum([
            "unknown",
            "agency_verified",
            "ors_geocoded",
            "osm_overpass",
            "wikidata",
            "nominatim",
            "manual",
          ])
          .default("manual"),
        coordinateVerificationStatus: z
          .enum(["unverified", "needs_review", "agency_verified"])
          .default("needs_review"),
        roadAccessible: z.boolean().default(true),
        roadAccessLabel: z.string().trim().max(255).nullable().optional(),
        roadAccessLatitude: z.number().min(-90).max(90).nullable().optional(),
        roadAccessLongitude: z
          .number()
          .min(-180)
          .max(180)
          .nullable()
          .optional(),
        sameStopGroupKey: z.string().trim().max(120).nullable().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const [updated] = await db
        .update(schema.localTourAttractions)
        .set({
          latitude:
            input.latitude != null ? input.latitude.toFixed(6) : null,
          longitude:
            input.longitude != null ? input.longitude.toFixed(6) : null,
          coordinateSource: input.coordinateSource,
          coordinateVerificationStatus: input.coordinateVerificationStatus,
          coordinateResolvedAt: new Date(),
          roadAccessible: input.roadAccessible,
          roadAccessLabel: input.roadAccessLabel ?? null,
          roadAccessLatitude:
            input.roadAccessLatitude != null
              ? input.roadAccessLatitude.toFixed(6)
              : null,
          roadAccessLongitude:
            input.roadAccessLongitude != null
              ? input.roadAccessLongitude.toFixed(6)
              : null,
          sameStopGroupKey: input.sameStopGroupKey ?? null,
        })
        .where(eq(schema.localTourAttractions.id, input.attractionId))
        .returning();

      if (!updated) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Attraction not found.",
        });
      }
      await invalidateSharedRouteCache(db);
      return updated;
    }),

  clearAttractionCoordinates: localToursAdminQuery
    .input(z.object({ attractionId: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const [updated] = await db
        .update(schema.localTourAttractions)
        .set({
          latitude: null,
          longitude: null,
          coordinateSource: "unknown",
          coordinateVerificationStatus: "unverified",
          coordinateProviderId: null,
          coordinateResolvedAt: null,
        })
        .where(eq(schema.localTourAttractions.id, input.attractionId))
        .returning();

      if (!updated) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Attraction not found.",
        });
      }
      await invalidateSharedRouteCache(db);
      return updated;
    }),

  updateAttraction: localToursAdminQuery
    .input(updateAttractionSchema)
    .mutation(async ({ input }) => {
      const db = getDb();
      const [existing] = await db
        .select({
          id: schema.localTourAttractions.id,
          destinationKey: schema.localTourAttractions.destinationKey,
        })
        .from(schema.localTourAttractions)
        .where(eq(schema.localTourAttractions.id, input.id))
        .limit(1);

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Attraction not found.",
        });
      }

      const destinationKey = normalizeDestinationKey(input.destination);
      const zoneKey = normalizeZoneKey(input.zone);

      if (destinationKey !== existing.destinationKey) {
        const mappedPackages = await db
          .select({
            id: schema.localTourPackageAttractions.id,
            packageTitle: schema.localTourPackages.title,
            packageDestination: schema.localTourPackages.destination,
            packageDestinationKey: schema.localTourPackages.destinationKey,
          })
          .from(schema.localTourPackageAttractions)
          .innerJoin(
            schema.localTourPackages,
            eq(
              schema.localTourPackageAttractions.packageId,
              schema.localTourPackages.id,
            ),
          )
          .where(eq(schema.localTourPackageAttractions.attractionId, input.id));

        const conflict = mappedPackages.find((row) => {
          const pkgDestKey =
            row.packageDestinationKey ??
            normalizeDestinationKey(row.packageDestination);
          return pkgDestKey !== destinationKey;
        });

        if (conflict) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `Cannot change attraction destination to "${input.destination}" while it is mapped to package "${conflict.packageTitle}" (${conflict.packageDestination}). Unassign it from that package first.`,
          });
        }
      }

      try {
        const [updated] = await db
          .update(schema.localTourAttractions)
          .set({
            destination: input.destination,
            destinationKey,
            name: input.name,
            shortDescription: input.shortDescription,
            images: input.images,
            zone: input.zone,
            zoneKey,
            latitude:
              input.latitude != null ? input.latitude.toFixed(6) : null,
            longitude:
              input.longitude != null ? input.longitude.toFixed(6) : null,
            estimatedVisitMinutes: input.estimatedVisitMinutes,
            openingHoursMode: input.openingHoursMode,
            openingTime:
              input.openingHoursMode === "fixed_hours"
                ? (input.openingTime ?? null)
                : null,
            closingTime:
              input.openingHoursMode === "fixed_hours"
                ? (input.closingTime ?? null)
                : null,
            weeklyClosureDays: input.weeklyClosureDays,
            indicativeEntryFeePaise: input.indicativeEntryFeePaise ?? null,
            category: input.category,
            accessibilityInfo: input.accessibilityInfo ?? null,
            walkingIntensity: input.walkingIntensity,
            recommendedVisitTime: input.recommendedVisitTime,
            isActive: input.isActive,
          })
          .where(eq(schema.localTourAttractions.id, input.id))
          .returning();
        return updated!;
      } catch (err) {
        if (isUniqueConstraintError(err)) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `Another attraction named "${input.name}" already exists for ${input.destination}.`,
          });
        }
        throw err;
      }
    }),

  setAttractionActive: localToursAdminQuery
    .input(z.object({ id: z.number().int().positive(), isActive: z.boolean() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const [updated] = await db
        .update(schema.localTourAttractions)
        .set({ isActive: input.isActive })
        .where(eq(schema.localTourAttractions.id, input.id))
        .returning();

      if (!updated) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Attraction not found.",
        });
      }
      return updated;
    }),

  deleteAttraction: localToursAdminQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const [linked] = await db
        .select({ id: schema.localTourPackageAttractions.id })
        .from(schema.localTourPackageAttractions)
        .where(eq(schema.localTourPackageAttractions.attractionId, input.id))
        .limit(1);

      if (linked) {
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "Attraction is referenced by one or more packages. Deactivate it instead of deleting.",
        });
      }

      try {
        const deleted = await db
          .delete(schema.localTourAttractions)
          .where(eq(schema.localTourAttractions.id, input.id))
          .returning({ id: schema.localTourAttractions.id });
        if (!deleted[0]) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Attraction not found.",
          });
        }
        return { success: true };
      } catch (err) {
        if (isForeignKeyConstraintError(err)) {
          throw new TRPCError({
            code: "CONFLICT",
            message:
              "Attraction is referenced by existing records. Deactivate it instead.",
          });
        }
        throw err;
      }
    }),

  // =========================================================================
  // PACKAGE ATTRACTION MAPPINGS & PLANNING POLICY
  // =========================================================================

  getPackagePlanningConfig: localToursAdminQuery
    .input(z.object({ packageId: z.number().int().positive() }))
    .query(async ({ input }) => {
      const db = getDb();
      const [pkg] = await db
        .select()
        .from(schema.localTourPackages)
        .where(eq(schema.localTourPackages.id, input.packageId))
        .limit(1);

      if (!pkg) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Local tour package not found.",
        });
      }

      const destinationKey =
        pkg.destinationKey || normalizeDestinationKey(pkg.destination);

      const mappings = await db
        .select({
          mapping: schema.localTourPackageAttractions,
          attraction: schema.localTourAttractions,
        })
        .from(schema.localTourPackageAttractions)
        .innerJoin(
          schema.localTourAttractions,
          eq(
            schema.localTourPackageAttractions.attractionId,
            schema.localTourAttractions.id,
          ),
        )
        .where(eq(schema.localTourPackageAttractions.packageId, pkg.id))
        .orderBy(
          asc(schema.localTourPackageAttractions.displayOrder),
          asc(schema.localTourPackageAttractions.id),
        );

      return {
        packageId: pkg.id,
        title: pkg.title,
        destination: pkg.destination,
        destinationKey,
        isCustomizable: pkg.isCustomizable,
        maxDurationDays: pkg.maxDurationDays,
        planningPolicy: mergeWithDefaultPlanningPolicy(pkg.planningPolicy),
        attractions: mappings.map((m) => ({
          ...m.mapping,
          attraction: m.attraction,
        })),
      };
    }),

  updatePackagePlanningConfig: localToursAdminQuery
    .input(updatePackagePlanningConfigSchema)
    .mutation(async ({ input }) => {
      const db = getDb();
      const [pkg] = await db
        .select()
        .from(schema.localTourPackages)
        .where(eq(schema.localTourPackages.id, input.packageId))
        .limit(1);

      if (!pkg) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Local tour package not found.",
        });
      }

      const destinationKey =
        pkg.destinationKey || normalizeDestinationKey(pkg.destination);

      const [updated] = await db
        .update(schema.localTourPackages)
        .set({
          destinationKey,
          isCustomizable: input.isCustomizable,
          maxDurationDays: input.maxDurationDays,
          planningPolicy: input.planningPolicy,
        })
        .where(eq(schema.localTourPackages.id, pkg.id))
        .returning();

      return {
        packageId: updated!.id,
        destinationKey,
        isCustomizable: updated!.isCustomizable,
        maxDurationDays: updated!.maxDurationDays,
        planningPolicy: mergeWithDefaultPlanningPolicy(updated!.planningPolicy),
      };
    }),

  assignAttractionToPackage: localToursAdminQuery
    .input(assignAttractionToPackageSchema)
    .mutation(async ({ input }) => {
      const db = getDb();
      return db.transaction(async (tx) => {
        const [pkg] = await tx
          .select()
          .from(schema.localTourPackages)
          .where(eq(schema.localTourPackages.id, input.packageId))
          .limit(1);

        if (!pkg) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Local tour package not found.",
          });
        }

        const [attraction] = await tx
          .select()
          .from(schema.localTourAttractions)
          .where(eq(schema.localTourAttractions.id, input.attractionId))
          .limit(1);

        if (!attraction) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Attraction not found.",
          });
        }

        const pkgDestKey =
          pkg.destinationKey || normalizeDestinationKey(pkg.destination);
        if (pkgDestKey !== attraction.destinationKey) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Cross-destination mapping rejected: "${attraction.name}" belongs to "${attraction.destination}", while package destination is "${pkg.destination}".`,
          });
        }

        const [duplicate] = await tx
          .select({ id: schema.localTourPackageAttractions.id })
          .from(schema.localTourPackageAttractions)
          .where(
            and(
              eq(schema.localTourPackageAttractions.packageId, pkg.id),
              eq(
                schema.localTourPackageAttractions.attractionId,
                attraction.id,
              ),
            ),
          )
          .limit(1);

        if (duplicate) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `"${attraction.name}" is already assigned to this package.`,
          });
        }

        let displayOrder = input.displayOrder;
        if (displayOrder === undefined) {
          const existing = await tx
            .select({
              displayOrder: schema.localTourPackageAttractions.displayOrder,
            })
            .from(schema.localTourPackageAttractions)
            .where(eq(schema.localTourPackageAttractions.packageId, pkg.id));
          displayOrder =
            existing.reduce((max, row) => Math.max(max, row.displayOrder), -1) +
            1;
        }

        const [created] = await tx
          .insert(schema.localTourPackageAttractions)
          .values({
            packageId: pkg.id,
            attractionId: attraction.id,
            displayOrder,
            isDefaultSelected: input.isDefaultSelected,
            visitDurationOverrideMinutes:
              input.visitDurationOverrideMinutes ?? null,
            selectionRules: input.selectionRules ?? null,
          })
          .returning();

        return created!;
      });
    }),

  updatePackageAttraction: localToursAdminQuery
    .input(updatePackageAttractionSchema)
    .mutation(async ({ input }) => {
      const db = getDb();
      const [existing] = await db
        .select()
        .from(schema.localTourPackageAttractions)
        .where(eq(schema.localTourPackageAttractions.id, input.id))
        .limit(1);

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Package attraction mapping not found.",
        });
      }

      const [updated] = await db
        .update(schema.localTourPackageAttractions)
        .set({
          isDefaultSelected:
            input.isDefaultSelected !== undefined
              ? input.isDefaultSelected
              : existing.isDefaultSelected,
          visitDurationOverrideMinutes:
            input.visitDurationOverrideMinutes !== undefined
              ? input.visitDurationOverrideMinutes
              : existing.visitDurationOverrideMinutes,
          selectionRules:
            input.selectionRules !== undefined
              ? input.selectionRules
              : existing.selectionRules,
        })
        .where(eq(schema.localTourPackageAttractions.id, input.id))
        .returning();

      return updated!;
    }),

  removeAttractionFromPackage: localToursAdminQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const deleted = await db
        .delete(schema.localTourPackageAttractions)
        .where(eq(schema.localTourPackageAttractions.id, input.id))
        .returning({ id: schema.localTourPackageAttractions.id });

      if (!deleted[0]) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Package attraction mapping not found.",
        });
      }
      return { success: true };
    }),

  reorderPackageAttractions: localToursAdminQuery
    .input(reorderPackageAttractionsSchema)
    .mutation(async ({ input }) => {
      const db = getDb();
      return db.transaction(async (tx) => {
        const existing = await tx
          .select({ id: schema.localTourPackageAttractions.id })
          .from(schema.localTourPackageAttractions)
          .where(
            eq(schema.localTourPackageAttractions.packageId, input.packageId),
          );

        const existingIds = new Set(existing.map((r) => r.id));
        const inputSet = new Set(input.mappingIds);
        if (
          inputSet.size !== existingIds.size ||
          input.mappingIds.length !== existingIds.size ||
          input.mappingIds.some((id) => !existingIds.has(id))
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "mappingIds must include every attraction mapped to this package exactly once.",
          });
        }

        for (let i = 0; i < input.mappingIds.length; i++) {
          await tx
            .update(schema.localTourPackageAttractions)
            .set({ displayOrder: i })
            .where(eq(schema.localTourPackageAttractions.id, input.mappingIds[i]!));
        }

        return { success: true };
      });
    }),

  // =========================================================================
  // DIRECTIONAL ZONE-TO-ZONE TRAVEL-TIME MATRIX
  // =========================================================================

  listZoneTravelTimes: localToursAdminQuery
    .input(z.object({ destination: z.string().trim().optional() }).optional())
    .query(async ({ input }) => {
      const db = getDb();
      const whereClause = input?.destination
        ? eq(
          schema.localTourZoneTravelTimes.destinationKey,
          normalizeDestinationKey(input.destination),
        )
        : undefined;

      return db
        .select()
        .from(schema.localTourZoneTravelTimes)
        .where(whereClause)
        .orderBy(
          asc(schema.localTourZoneTravelTimes.destination),
          asc(schema.localTourZoneTravelTimes.fromZone),
          asc(schema.localTourZoneTravelTimes.toZone),
        );
    }),

  upsertZoneTravelTime: localToursAdminQuery
    .input(upsertZoneTravelTimeSchema)
    .mutation(async ({ input }) => {
      const db = getDb();
      const destinationKey = normalizeDestinationKey(input.destination);
      const fromZoneKey = normalizeZoneKey(input.fromZone);
      const toZoneKey = normalizeZoneKey(input.toZone);

      const [saved] = await db
        .insert(schema.localTourZoneTravelTimes)
        .values({
          destination: input.destination,
          destinationKey,
          fromZone: input.fromZone,
          fromZoneKey,
          toZone: input.toZone,
          toZoneKey,
          estimatedMinutes: input.estimatedMinutes,
          estimatedDistanceKm:
            input.estimatedDistanceKm != null
              ? input.estimatedDistanceKm.toFixed(2)
              : null,
          estimateSource: input.estimateSource,
          verificationStatus: input.verificationStatus,
          lastVerifiedAt: input.lastVerifiedAt ?? null,
          notes: input.notes ?? null,
        })
        .onConflictDoUpdate({
          target: [
            schema.localTourZoneTravelTimes.destinationKey,
            schema.localTourZoneTravelTimes.fromZoneKey,
            schema.localTourZoneTravelTimes.toZoneKey,
          ],
          set: {
            destination: input.destination,
            fromZone: input.fromZone,
            toZone: input.toZone,
            estimatedMinutes: input.estimatedMinutes,
            estimatedDistanceKm:
              input.estimatedDistanceKm != null
                ? input.estimatedDistanceKm.toFixed(2)
                : null,
            estimateSource: input.estimateSource,
            verificationStatus: input.verificationStatus,
            lastVerifiedAt: input.lastVerifiedAt ?? null,
            notes: input.notes ?? null,
          },
        })
        .returning();

      return saved!;
    }),

  deleteZoneTravelTime: localToursAdminQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const deleted = await db
        .delete(schema.localTourZoneTravelTimes)
        .where(eq(schema.localTourZoneTravelTimes.id, input.id))
        .returning({ id: schema.localTourZoneTravelTimes.id });
      if (!deleted[0]) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Travel-time record not found.",
        });
      }
      return { success: true };
    }),

  // =========================================================================
  // INTERCITY CORRIDOR TRAVEL TIMES (E.G. PUNE -> MUMBAI)
  // =========================================================================

  listIntercityTravelTimes: localToursAdminQuery
    .input(
      z
        .object({
          originCity: z.string().trim().optional(),
          destination: z.string().trim().optional(),
        })
        .optional(),
    )
    .query(async ({ input }) => {
      const db = getDb();
      const conditions = [];
      if (input?.originCity) {
        conditions.push(
          eq(
            schema.localTourIntercityTravelTimes.originCityKey,
            normalizeDestinationKey(input.originCity),
          ),
        );
      }
      if (input?.destination) {
        conditions.push(
          eq(
            schema.localTourIntercityTravelTimes.destinationKey,
            normalizeDestinationKey(input.destination),
          ),
        );
      }
      return db
        .select()
        .from(schema.localTourIntercityTravelTimes)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(
          asc(schema.localTourIntercityTravelTimes.originCity),
          asc(schema.localTourIntercityTravelTimes.destination),
          asc(schema.localTourIntercityTravelTimes.destinationEntryZoneKey),
        );
    }),

  upsertIntercityTravelTime: localToursAdminQuery
    .input(upsertIntercityTravelTimeSchema)
    .mutation(async ({ input }) => {
      const db = getDb();
      const originCityKey = normalizeDestinationKey(input.originCity);
      const destinationKey = normalizeDestinationKey(input.destination);
      const cleanEntryZone = input.destinationEntryZone?.trim() || null;
      const destinationEntryZoneKey = cleanEntryZone
        ? normalizeZoneKey(cleanEntryZone)
        : "";

      const [saved] = await db
        .insert(schema.localTourIntercityTravelTimes)
        .values({
          originCity: input.originCity,
          originCityKey,
          destination: input.destination,
          destinationKey,
          destinationEntryZone: cleanEntryZone,
          destinationEntryZoneKey,
          estimatedMinutes: input.estimatedMinutes,
          estimatedDistanceKm:
            input.estimatedDistanceKm != null
              ? input.estimatedDistanceKm.toFixed(2)
              : null,
          estimateSource: input.estimateSource,
          verificationStatus: input.verificationStatus,
          lastVerifiedAt: input.lastVerifiedAt ?? null,
          notes: input.notes ?? null,
        })
        .onConflictDoUpdate({
          target: [
            schema.localTourIntercityTravelTimes.originCityKey,
            schema.localTourIntercityTravelTimes.destinationKey,
            schema.localTourIntercityTravelTimes.destinationEntryZoneKey,
          ],
          set: {
            originCity: input.originCity,
            destination: input.destination,
            destinationEntryZone: cleanEntryZone,
            estimatedMinutes: input.estimatedMinutes,
            estimatedDistanceKm:
              input.estimatedDistanceKm != null
                ? input.estimatedDistanceKm.toFixed(2)
                : null,
            estimateSource: input.estimateSource,
            verificationStatus: input.verificationStatus,
            lastVerifiedAt: input.lastVerifiedAt ?? null,
            notes: input.notes ?? null,
          },
        })
        .returning();

      return saved!;
    }),

  deleteIntercityTravelTime: localToursAdminQuery
    .input(deleteIntercityTravelTimeSchema)
    .mutation(async ({ input }) => {
      const db = getDb();
      const deleted = await db
        .delete(schema.localTourIntercityTravelTimes)
        .where(eq(schema.localTourIntercityTravelTimes.id, input.id))
        .returning({ id: schema.localTourIntercityTravelTimes.id });
      if (!deleted[0]) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Intercity travel-time record not found.",
        });
      }
      return { success: true };
    }),

  // =========================================================================
  // PHASE LT-C2: DETERMINISTIC FEASIBILITY SIMULATOR
  // =========================================================================

  simulateFeasibility: localToursAdminQuery
    .input(simulateFeasibilityInputSchema)
    .mutation(async ({ input }) => {
      const db = getDb();
      const [pkg] = await db
        .select()
        .from(schema.localTourPackages)
        .where(eq(schema.localTourPackages.id, input.packageId))
        .limit(1);

      if (!pkg) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Local tour package not found.",
        });
      }

      const destinationKey =
        pkg.destinationKey ?? normalizeDestinationKey(pkg.destination);

      const mappings = await db
        .select({
          mapping: schema.localTourPackageAttractions,
          attraction: schema.localTourAttractions,
        })
        .from(schema.localTourPackageAttractions)
        .innerJoin(
          schema.localTourAttractions,
          eq(
            schema.localTourPackageAttractions.attractionId,
            schema.localTourAttractions.id,
          ),
        )
        .where(eq(schema.localTourPackageAttractions.packageId, pkg.id))
        .orderBy(asc(schema.localTourPackageAttractions.displayOrder));

      const zoneTravelRows = await db
        .select()
        .from(schema.localTourZoneTravelTimes)
        .where(eq(schema.localTourZoneTravelTimes.destinationKey, destinationKey));

      const intercityRows = await db
        .select()
        .from(schema.localTourIntercityTravelTimes)
        .where(
          eq(schema.localTourIntercityTravelTimes.destinationKey, destinationKey),
        );

      const [hotelRow] = await db
        .select({
          name: schema.localTourHotels.name,
          location: schema.localTourHotels.location,
          latitude: schema.localTourHotels.latitude,
          longitude: schema.localTourHotels.longitude,
        })
        .from(schema.localTourPackageHotels)
        .innerJoin(
          schema.localTourHotels,
          eq(schema.localTourPackageHotels.hotelId, schema.localTourHotels.id),
        )
        .where(eq(schema.localTourPackageHotels.packageId, pkg.id))
        .limit(1);

      const hotelZone = hotelRow?.location?.trim() || null;
      const resolvedPolicy = mergeWithDefaultPlanningPolicy(pkg.planningPolicy);
      const attractionById = new Map(
        mappings.map(({ attraction }) => [attraction.id, attraction]),
      );

      const { dynamicEndpointRoutes, dynamicAttractionRoutes } =
        await resolveDynamicRoutingForEvaluation({
          db,
          resolvedPolicy,
          selectedAttractionIds: input.selectedAttractionIds,
          getAttractionById: (id) => attractionById.get(id),
          pickupLocation: input.pickupLocation,
          pickupResolvedLocation:
            (input.pickupResolvedLocation as NormalizedLocation | null | undefined) ??
            null,
          dropLocation: input.dropLocation,
          dropResolvedLocation:
            (input.dropResolvedLocation as NormalizedLocation | null | undefined) ??
            null,
          hotel: hotelRow
            ? {
                name: hotelRow.name,
                latitude: hotelRow.latitude,
                longitude: hotelRow.longitude,
              }
            : null,
        });

      const pickupLoc: NormalizedLocation | null = input.pickupResolvedLocation
        ? {
            enteredAddress:
              input.pickupResolvedLocation.formattedAddress ||
              input.pickupLocation,
            formattedAddress:
              input.pickupResolvedLocation.formattedAddress ||
              input.pickupLocation,
            latitude: input.pickupResolvedLocation.latitude,
            longitude: input.pickupResolvedLocation.longitude,
            providerName: input.pickupResolvedLocation.provider ?? "ors",
            providerLocationId: null,
            source: "agency_confirmed",
            precision: input.pickupResolvedLocation.precision ?? "locality",
            confidence: "high",
            customerConfirmed: true,
            resolvedAt: new Date().toISOString(),
            city: input.pickupResolvedLocation.city ?? input.pickupCity,
          }
        : null;
      const dropLoc: NormalizedLocation | null = input.dropResolvedLocation
        ? {
            enteredAddress:
              input.dropResolvedLocation.formattedAddress || input.dropLocation,
            formattedAddress:
              input.dropResolvedLocation.formattedAddress || input.dropLocation,
            latitude: input.dropResolvedLocation.latitude,
            longitude: input.dropResolvedLocation.longitude,
            providerName: input.dropResolvedLocation.provider ?? "ors",
            providerLocationId: null,
            source: "agency_confirmed",
            precision: input.dropResolvedLocation.precision ?? "locality",
            confidence: "high",
            customerConfirmed: true,
            resolvedAt: new Date().toISOString(),
            city: input.dropResolvedLocation.city ?? input.dropCity,
          }
        : null;

      return evaluateLocalTourFeasibility({
        packageId: pkg.id,
        destination: pkg.destination,
        destinationKey,
        destinationTimezone: "Asia/Kolkata",
        maxDurationDays: pkg.maxDurationDays,
        selectedAttractionIds: input.selectedAttractionIds,
        mustVisitAttractionIds: input.mustVisitAttractionIds,
        attractions: mappings.map(({ mapping, attraction }) => ({
          attractionId: attraction.id,
          name: attraction.name,
          destination: attraction.destination,
          destinationKey: attraction.destinationKey,
          zone: attraction.zone,
          zoneKey: attraction.zoneKey,
          latitude:
            attraction.latitude != null ? Number(attraction.latitude) : null,
          longitude:
            attraction.longitude != null ? Number(attraction.longitude) : null,
          roadAccessible: attraction.roadAccessible,
          roadAccessLabel: attraction.roadAccessLabel ?? null,
          roadAccessLatitude:
            attraction.roadAccessLatitude != null
              ? Number(attraction.roadAccessLatitude)
              : null,
          roadAccessLongitude:
            attraction.roadAccessLongitude != null
              ? Number(attraction.roadAccessLongitude)
              : null,
          sameStopGroupKey: attraction.sameStopGroupKey ?? null,
          estimatedVisitMinutes: attraction.estimatedVisitMinutes,
          visitDurationOverrideMinutes:
            mapping.visitDurationOverrideMinutes ?? null,
          displayOrder: mapping.displayOrder,
          openingHoursMode: attraction.openingHoursMode as
            | "fixed_hours"
            | "open_24_hours"
            | "unknown",
          openingTime: attraction.openingTime ?? null,
          closingTime: attraction.closingTime ?? null,
          weeklyClosureDays: (attraction.weeklyClosureDays ?? []) as Array<
            | "monday"
            | "tuesday"
            | "wednesday"
            | "thursday"
            | "friday"
            | "saturday"
            | "sunday"
          >,
          recommendedVisitTime: attraction.recommendedVisitTime as
            | "morning"
            | "afternoon"
            | "evening"
            | "anytime",
          walkingIntensity: attraction.walkingIntensity as
            | "low"
            | "moderate"
            | "high",
          indicativeEntryFeePaise: attraction.indicativeEntryFeePaise ?? null,
          transportMode:
            (attraction.transportMode as "road" | "ferry_or_non_road") ??
            "road",
          isActive: attraction.isActive,
          revisionToken: attraction.updatedAt.toISOString(),
        })),
        travelDate: input.travelDate,
        preferredPickupTime: input.preferredPickupTime,
        pickupCity: input.pickupCity,
        pickupLocation: input.pickupLocation,
        pickupResolvedLocation: pickupLoc,
        dropCity: input.dropCity,
        dropLocation: input.dropLocation,
        dropResolvedLocation: dropLoc,
        resolvedEndpointRoutes: dynamicEndpointRoutes,
        dynamicAttractionRoutes,
        adults: input.adults,
        children: input.children,
        childAges: input.childAges,
        seniorCitizens: input.seniorCitizens,
        travelPace: input.travelPace,
        tourMode: input.tourMode,
        planningPolicy: resolvedPolicy,
        zoneTravelTimes: zoneTravelRows.map((z) => ({
          fromZoneKey: z.fromZoneKey,
          toZoneKey: z.toZoneKey,
          estimatedMinutes: z.estimatedMinutes,
          estimatedDistanceKm:
            z.estimatedDistanceKm != null
              ? Number(z.estimatedDistanceKm)
              : null,
          estimateSource: z.estimateSource as
            | "admin_configured"
            | "cached_route"
            | "coordinate_estimate"
            | "manual_survey",
          verificationStatus: z.verificationStatus as
            | "unverified"
            | "agency_verified"
            | "approximate",
        })),
        attractionTravelTimes: [],
        intercityTravelTimes: intercityRows.map((ic) => ({
          originCityKey: ic.originCityKey,
          destinationKey: ic.destinationKey,
          destinationEntryZoneKey: ic.destinationEntryZoneKey,
          estimatedMinutes: ic.estimatedMinutes,
          estimatedDistanceKm:
            ic.estimatedDistanceKm != null
              ? Number(ic.estimatedDistanceKm)
              : null,
          estimateSource: ic.estimateSource as
            | "admin_configured"
            | "cached_route"
            | "coordinate_estimate"
            | "manual_survey",
          verificationStatus: ic.verificationStatus as
            | "unverified"
            | "agency_verified"
            | "approximate",
        })),
        hotelLocation: hotelZone
          ? {
            name: hotelRow?.name ?? null,
            zone: hotelZone,
            zoneKey: normalizeZoneKey(hotelZone),
            latitude:
              hotelRow?.latitude != null ? Number(hotelRow.latitude) : null,
            longitude:
              hotelRow?.longitude != null ? Number(hotelRow.longitude) : null,
          }
          : null,
      });
    }),

  getLocationDiagnostics: localToursAdminQuery.query(async () => {
    return {
      provider: getLocalTourRoutingProvider(),
      orsApiKeyConfigured: Boolean(getOrsApiKey()),
      dynamicRoutingEnabled: isLocalTourDynamicRoutingEnabled(),
      geocodingConfigured: isGeocodingProviderConfigured(),
      routingConfigured: isRoutingProviderConfigured(),
      geocodingBaseUrl: getOrsGeocodingBaseUrl(),
      routingBaseUrl: getOrsRoutingBaseUrl(),
      rateLimitSecretConfigured: Boolean(
        process.env.RATE_LIMIT_HMAC_SECRET?.trim() ||
        process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
      ),
    };
  }),

  runLocationDiagnostics: localToursAdminQuery.mutation(async ({ ctx }) => {
    const adminKey = `admin_diag:${ctx.user?.id ?? "unknown"}`;
    const rl = await checkPublicRateLimit({
      namespace: "loc_geocode",
      overrideKey: adminKey,
      limit: 6,
      windowMs: 60_000,
    });
    if (!rl.allowed && rl.reason !== "rate_limiter_misconfigured") {
      throw new TRPCError({
        code: "TOO_MANY_REQUESTS",
        message: `Please wait ${rl.retryAfterSeconds}s before running location diagnostics again.`,
      });
    }

    const geocoder = new OrsGeocodingProvider();
    const router = new OrsRoutingProvider();

    const runCheck = async (
      check: string,
      fn: () => Promise<string>,
    ): Promise<{
      check: string;
      ok: boolean;
      latencyMs: number;
      diagnosticCode: string | null;
      httpStatus: number | null;
      detail: string;
    }> => {
      const start = Date.now();
      try {
        const detail = await fn();
        return {
          check,
          ok: true,
          latencyMs: Date.now() - start,
          diagnosticCode: null,
          httpStatus: 200,
          detail,
        };
      } catch (err) {
        if (err instanceof LocationServiceError) {
          return {
            check,
            ok: false,
            latencyMs: Date.now() - start,
            diagnosticCode: classifyLocationDiagnosticCode(err),
            httpStatus: err.httpStatus ?? null,
            detail: err.message,
          };
        }
        return {
          check,
          ok: false,
          latencyMs: Date.now() - start,
          diagnosticCode: "PROVIDER_UNAVAILABLE",
          httpStatus: null,
          detail: err instanceof Error ? err.message : "Unknown error",
        };
      }
    };

    const p1 = { label: "Wakad, Pune", latitude: 18.5913, longitude: 73.7389 };
    const p2 = { label: "Shaniwar Wada, Pune", latitude: 18.5196, longitude: 73.8553 };

    const checks = await Promise.all([
      runCheck("database", async () => {
        const db = getDb();
        await db.execute(sql`SELECT 1`);
        return "PostgreSQL connected";
      }),
      runCheck("rateLimit", async () => {
        return rl.allowed
          ? `Allowed (remaining=${rl.remaining})`
          : `Blocked (${rl.reason ?? "limit_exceeded"})`;
      }),
      runCheck("providerQuota", async () => {
        await consumeProviderQuota("ors");
        return "Quota table atomic increment OK";
      }),
      runCheck("autocomplete", async () => {
        const res = await geocoder.autocomplete({
          query: "Wakad",
          pickupCity: "Pune",
          countryCode: "IN",
          limit: 2,
        });
        return `${res.length} suggestion(s)`;
      }),
      runCheck("geocode", async () => {
        const res = await geocoder.geocode({
          address: "Wakad, Pune",
          pickupCity: "Pune",
          countryCode: "IN",
          limit: 2,
        });
        return `${res.length} candidate(s)`;
      }),
      runCheck("reverseGeocode", async () => {
        const res = await geocoder.reverseGeocode({
          latitude: 18.5913,
          longitude: 73.7389,
          limit: 2,
        });
        return `${res.length} candidate(s)`;
      }),
      runCheck("directions", async () => {
        const res = await router.getRoute({ origin: p1, destination: p2 });
        return `status=${res.status}, duration=${res.durationSeconds ?? "?"}s`;
      }),
      runCheck("matrix", async () => {
        const res = await router.getMatrix({
          origins: [p1],
          destinations: [p2],
        });
        const entry = res.entries[0]?.[0];
        return `status=${entry?.status ?? "unknown"}, duration=${entry?.durationSeconds ?? "?"}s`;
      }),
    ]);

    return {
      testedAt: new Date().toISOString(),
      checks,
    };
  }),
};
