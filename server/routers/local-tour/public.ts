import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import * as schema from "../../../db/schema.js";
import { publicQuery } from "../../middleware.js";
import { getDb } from "../../queries/connection.js";
import {
  isLocalTourCustomerPricingEnabled,
  isLocalTourDynamicRoutingEnabled,
} from "../../lib/env.js";
import {
  hasConfirmedCoordinates,
  type NormalizedLocation,
} from "../../../contracts/location-services.js";
import {
  createRoutingProvider,
  isRoutingProviderConfigured,
} from "../../lib/location-services/provider-factory.js";
import {
  buildRouteCacheKey,
  getSharedAttractionRouteCache,
  setSharedAttractionRouteCache,
} from "../../lib/location-services/route-cache.js";
import {
  buildLocalTourWhatsAppUrl,
  notifier,
} from "../../lib/notifier.js";
import { checkPublicRateLimit } from "../../lib/public-rate-limit.js";
import { evaluateLocalTourFeasibility } from "../../lib/local-tour-scheduler/index.js";
import {
  calculateCustomPriceInputSchema,
  evaluateCustomItineraryInputSchema,
  mergeWithDefaultPlanningPolicy,
  normalizeDestinationKey,
  normalizeZoneKey,
  submitCustomEnquiryInputSchema,
  type CalculateCustomPriceInput,
  type CustomPricingResult,
  type FeasibilityAttractionTravelInput,
  type PublicFeasibilityResult,
  type PublicPackageAttractionItem,
  type PublicPackageHotelOption,
  type PublicRemovalSuggestion,
  type ResolvedEndpointRouteInput,
  type VehiclePricingModel,
} from "../../../contracts/local-tour-customizer.js";
import { computeCustomItineraryPricing } from "./custom-pricing-engine.js";
import { escapeIlikePattern, handleLocalTourDbError } from "./errors.js";
import {
  buildPackageItinerarySnapshot,
  computeAuthoritativePackageQuote,
} from "./pricing-engine.js";
import {
  calculatePriceInput,
  getBySlugInput,
  listPublicPackagesInput,
  packageIdInput,
  submitEnquiryInput,
} from "./schemas.js";

export const ENQUIRY_CONFIRMATION_MESSAGE =
  "Your enquiry has been received. Our team will confirm vehicle and hotel availability and share the final quotation.";

async function fetchActivePackageVehicles(
  db: ReturnType<typeof getDb>,
  packageId: number,
  includeFleetFallback = false,
) {
  const configured = await db
    .select({
      pricingId: schema.localTourVehiclePricing.id,
      vehicleId: schema.localTourVehicles.id,
      name: schema.localTourVehicles.name,
      category: schema.localTourVehicles.category,
      description: schema.localTourVehicles.description,
      image: schema.localTourVehicles.image,
      passengerCapacity: schema.localTourVehicles.passengerCapacity,
      luggageCapacity: schema.localTourVehicles.luggageCapacity,
      features: schema.localTourVehicles.vehicleFeatures,
      basePricePaise: schema.localTourVehiclePricing.basePricePaise,
      includedKm: schema.localTourVehiclePricing.includedKm,
      extraKmRatePaise: schema.localTourVehiclePricing.extraKmRatePaise,
      driverAllowancePaise:
        schema.localTourVehiclePricing.driverAllowancePaise,
      additionalChargesPaise:
        schema.localTourVehiclePricing.additionalChargesPaise,
      pricingModel: schema.localTourVehiclePricing.pricingModel,
      fixedDurationRates: schema.localTourVehiclePricing.fixedDurationRates,
      overnightVehicleChargePaise:
        schema.localTourVehiclePricing.overnightVehicleChargePaise,
      driverOvernightAllowancePaise:
        schema.localTourVehiclePricing.driverOvernightAllowancePaise,
      minimumChargePaise: schema.localTourVehiclePricing.minimumChargePaise,
      parkingChargesPaise: schema.localTourVehiclePricing.parkingChargesPaise,
      tollChargesPaise: schema.localTourVehiclePricing.tollChargesPaise,
      includedChargeLabels: schema.localTourVehiclePricing.includedChargeLabels,
      excludedChargeLabels: schema.localTourVehiclePricing.excludedChargeLabels,
      seasonalPricingApplicable:
        schema.localTourVehiclePricing.seasonalPricingApplicable,
    })
    .from(schema.localTourVehiclePricing)
    .innerJoin(
      schema.localTourVehicles,
      eq(schema.localTourVehiclePricing.vehicleId, schema.localTourVehicles.id),
    )
    .where(
      and(
        eq(schema.localTourVehiclePricing.packageId, packageId),
        eq(schema.localTourVehiclePricing.isActive, true),
        eq(schema.localTourVehicles.isActive, true),
      ),
    )
    .orderBy(
      asc(schema.localTourVehiclePricing.basePricePaise),
      asc(schema.localTourVehicles.id),
    );

  if (configured.length > 0 || !includeFleetFallback) {
    return configured;
  }

  const fleet = await db
    .select()
    .from(schema.localTourVehicles)
    .where(eq(schema.localTourVehicles.isActive, true))
    .orderBy(
      asc(schema.localTourVehicles.passengerCapacity),
      asc(schema.localTourVehicles.id),
    );

  return fleet
    .filter((v) => !/\b(test|mode|closeout|e2e)\b|testwagonr/i.test(v.name))
    .map((v) => ({
      pricingId: 0,
      vehicleId: v.id,
      name: v.name,
      category: v.category,
      description: v.description,
      image: v.image,
      passengerCapacity: v.passengerCapacity,
      luggageCapacity: v.luggageCapacity,
      features: v.vehicleFeatures,
      basePricePaise: 0,
      includedKm: 0,
      extraKmRatePaise: 0,
      driverAllowancePaise: 0,
      additionalChargesPaise: 0,
      pricingModel: "per_day",
      fixedDurationRates: null,
      overnightVehicleChargePaise: 0,
      driverOvernightAllowancePaise: 0,
      minimumChargePaise: 0,
      parkingChargesPaise: 0,
      tollChargesPaise: 0,
      includedChargeLabels: [] as string[],
      excludedChargeLabels: [] as string[],
      seasonalPricingApplicable: false,
    }));
}

async function fetchActivePackageAddons(
  db: ReturnType<typeof getDb>,
  packageId: number,
) {
  return db
    .select({
      id: schema.localTourAddons.id,
      packageId: schema.localTourAddons.packageId,
      name: schema.localTourAddons.name,
      description: schema.localTourAddons.description,
      pricePaise: schema.localTourAddons.pricePaise,
      pricingType: schema.localTourAddons.pricingType,
      isOptional: schema.localTourAddons.isOptional,
    })
    .from(schema.localTourAddons)
    .where(
      and(
        eq(schema.localTourAddons.packageId, packageId),
        eq(schema.localTourAddons.isActive, true),
      ),
    )
    .orderBy(asc(schema.localTourAddons.id));
}

async function requireActivePackage(
  db: ReturnType<typeof getDb>,
  packageId: number,
) {
  const rows = await db
    .select({
      id: schema.localTourPackages.id,
      isCustomizable: schema.localTourPackages.isCustomizable,
    })
    .from(schema.localTourPackages)
    .where(
      and(
        eq(schema.localTourPackages.id, packageId),
        eq(schema.localTourPackages.isActive, true),
      ),
    )
    .limit(1);
  if (!rows[0]) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Local tour package not found.",
    });
  }
  return rows[0];
}

function assertCustomizerEnabled() {
  if (process.env.LOCAL_TOUR_CUSTOMIZER_DISABLED === "true") {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "Customized local tour planning is temporarily unavailable. Please enquire using our standard fixed packages.",
    });
  }
}

type DynamicAttractionRow = {
  id: number;
  name: string;
  latitude: string | null;
  longitude: string | null;
  roadAccessLatitude: string | null;
  roadAccessLongitude: string | null;
  roadAccessLabel: string | null;
  sameStopGroupKey: string | null;
  updatedAt: Date;
};

export async function resolveDynamicRoutingForEvaluation(params: {
  db: ReturnType<typeof getDb>;
  resolvedPolicy: ReturnType<typeof mergeWithDefaultPlanningPolicy>;
  selectedAttractionIds: number[];
  getAttractionById: (id: number) => DynamicAttractionRow | undefined;
  pickupLocation: string;
  pickupResolvedLocation: NormalizedLocation | null;
  dropLocation: string;
  dropResolvedLocation: NormalizedLocation | null;
  hotel: {
    name: string;
    latitude: string | null;
    longitude: string | null;
  } | null;
}): Promise<{
  dynamicEndpointRoutes: ResolvedEndpointRouteInput[];
  dynamicAttractionRoutes: FeasibilityAttractionTravelInput[];
}> {
  const dynamicEndpointRoutes: ResolvedEndpointRouteInput[] = [];
  const dynamicAttractionRoutes: FeasibilityAttractionTravelInput[] = [];

  if (
    !isLocalTourDynamicRoutingEnabled() ||
    !params.resolvedPolicy.dynamicRoutingEnabled ||
    !isRoutingProviderConfigured()
  ) {
    return { dynamicEndpointRoutes, dynamicAttractionRoutes };
  }

  try {
    const routingProvider = createRoutingProvider();
    const selectedWithCoords = params.selectedAttractionIds
      .map((id) => params.getAttractionById(id))
      .filter((a): a is DynamicAttractionRow => {
        if (!a) return false;
        const lat = a.roadAccessLatitude ?? a.latitude;
        const lon = a.roadAccessLongitude ?? a.longitude;
        return lat != null && lon != null;
      });

    if (selectedWithCoords.length === 0) {
      return { dynamicEndpointRoutes, dynamicAttractionRoutes };
    }

    const attrEndpoints = selectedWithCoords.map((a) => ({
      attr: a,
      point: {
        label: a.roadAccessLabel ?? a.name,
        latitude: Number(a.roadAccessLatitude ?? a.latitude),
        longitude: Number(a.roadAccessLongitude ?? a.longitude),
        stopGroupKey: a.sameStopGroupKey ?? null,
      },
    }));

    const hasHotel =
      params.hotel?.latitude != null && params.hotel?.longitude != null;

    const matrixNodes: Array<{
      kind: "pickup" | "drop" | "hotel" | "attraction";
      attractionId?: number;
      point: {
        label: string;
        latitude: number;
        longitude: number;
        stopGroupKey?: string | null;
      };
    }> = [];

    if (hasConfirmedCoordinates(params.pickupResolvedLocation)) {
      matrixNodes.push({
        kind: "pickup",
        point: {
          label: params.pickupLocation,
          latitude: params.pickupResolvedLocation.latitude,
          longitude: params.pickupResolvedLocation.longitude,
        },
      });
    }
    if (hasConfirmedCoordinates(params.dropResolvedLocation)) {
      matrixNodes.push({
        kind: "drop",
        point: {
          label: params.dropLocation,
          latitude: params.dropResolvedLocation.latitude,
          longitude: params.dropResolvedLocation.longitude,
        },
      });
    }
    if (hasHotel && params.hotel) {
      matrixNodes.push({
        kind: "hotel",
        point: {
          label: params.hotel.name,
          latitude: Number(params.hotel.latitude),
          longitude: Number(params.hotel.longitude),
        },
      });
    }
    for (const item of attrEndpoints) {
      matrixNodes.push({
        kind: "attraction",
        attractionId: item.attr.id,
        point: item.point,
      });
    }

    const attrPairKeyMap = new Map<
      string,
      {
        fromId: number;
        toId: number;
        fromPt: (typeof attrEndpoints)[number]["point"];
        toPt: (typeof attrEndpoints)[number]["point"];
      }
    >();
    for (const fromItem of attrEndpoints) {
      for (const toItem of attrEndpoints) {
        if (fromItem.attr.id === toItem.attr.id) continue;
        const coordVer = `${fromItem.attr.updatedAt.getTime()}_${toItem.attr.updatedAt.getTime()}`;
        const ck = buildRouteCacheKey({
          provider: "ors",
          profile: "driving-car",
          origin: fromItem.point,
          destination: toItem.point,
          coordinateVersion: coordVer,
        });
        attrPairKeyMap.set(ck, {
          fromId: fromItem.attr.id,
          toId: toItem.attr.id,
          fromPt: fromItem.point,
          toPt: toItem.point,
        });
      }
    }

    const sharedHits = await getSharedAttractionRouteCache(params.db, [
      ...attrPairKeyMap.keys(),
    ]);
    const uncachedAttrIds = new Set<number>();
    for (const [ck, pair] of attrPairKeyMap.entries()) {
      const hit = sharedHits.get(ck);
      if (hit && hit.status === "ok" && hit.durationSeconds != null) {
        dynamicAttractionRoutes.push({
          fromAttractionId: pair.fromId,
          toAttractionId: pair.toId,
          estimatedMinutes: Math.max(1, Math.round(hit.durationSeconds / 60)),
          estimatedDistanceKm:
            hit.distanceMetres != null
              ? Math.round((hit.distanceMetres / 1000) * 10) / 10
              : null,
          estimateSource: "cached_route",
          verificationStatus: "approximate",
        });
      } else {
        uncachedAttrIds.add(pair.fromId);
        uncachedAttrIds.add(pair.toId);
      }
    }

    const needsCustomerEndpoints =
      hasConfirmedCoordinates(params.pickupResolvedLocation) ||
      hasConfirmedCoordinates(params.dropResolvedLocation) ||
      hasHotel;

    if (needsCustomerEndpoints || uncachedAttrIds.size > 0) {
      const matrix = await routingProvider.getMatrix({
        origins: matrixNodes.map((n) => n.point),
        destinations: matrixNodes.map((n) => n.point),
        profile: "driving-car",
      });

      const toMins = (durSec: number | null, status: string) =>
        status === "same_location"
          ? 0
          : durSec != null
            ? Math.max(1, Math.round(durSec / 60))
            : null;
      const toKm = (distM: number | null) =>
        distM != null ? Math.round((distM / 1000) * 10) / 10 : null;

      const newSharedEntries: Array<{
        cacheKey: string;
        provider: string;
        profile: string;
        distanceMetres: number | null;
        durationSeconds: number | null;
        status: string;
      }> = [];

      for (let r = 0; r < matrixNodes.length; r++) {
        const fromNode = matrixNodes[r]!;
        for (let c = 0; c < matrixNodes.length; c++) {
          if (r === c) continue;
          const toNode = matrixNodes[c]!;
          const cell = matrix.entries[r]?.[c];
          if (
            !cell ||
            cell.status === "unreachable" ||
            cell.status === "unavailable"
          ) {
            continue;
          }
          const mins = toMins(cell.durationSeconds, cell.status);
          const distKm = toKm(cell.distanceMetres);

          if (
            fromNode.kind === "pickup" &&
            toNode.kind === "attraction" &&
            toNode.attractionId
          ) {
            dynamicEndpointRoutes.push({
              direction: "pickup_to_attraction",
              attractionId: toNode.attractionId,
              durationMinutes: mins,
              distanceKm: distKm,
              estimateSource: "provider_routing",
              status: cell.status,
              verificationRequired: cell.verificationRequired,
              notes: cell.notes ?? null,
            });
          } else if (
            fromNode.kind === "attraction" &&
            fromNode.attractionId &&
            toNode.kind === "drop"
          ) {
            dynamicEndpointRoutes.push({
              direction: "attraction_to_drop",
              attractionId: fromNode.attractionId,
              durationMinutes: mins,
              distanceKm: distKm,
              estimateSource: "provider_routing",
              status: cell.status,
              verificationRequired: cell.verificationRequired,
              notes: cell.notes ?? null,
            });
          } else if (
            fromNode.kind === "hotel" &&
            toNode.kind === "attraction" &&
            toNode.attractionId
          ) {
            dynamicEndpointRoutes.push({
              direction: "hotel_to_attraction",
              attractionId: toNode.attractionId,
              durationMinutes: mins,
              distanceKm: distKm,
              estimateSource: "provider_routing",
              status: cell.status,
              verificationRequired: cell.verificationRequired,
              notes: cell.notes ?? null,
            });
          } else if (
            fromNode.kind === "attraction" &&
            fromNode.attractionId &&
            toNode.kind === "hotel"
          ) {
            dynamicEndpointRoutes.push({
              direction: "attraction_to_hotel",
              attractionId: fromNode.attractionId,
              durationMinutes: mins,
              distanceKm: distKm,
              estimateSource: "provider_routing",
              status: cell.status,
              verificationRequired: cell.verificationRequired,
              notes: cell.notes ?? null,
            });
          } else if (
            fromNode.kind === "attraction" &&
            toNode.kind === "attraction" &&
            fromNode.attractionId &&
            toNode.attractionId &&
            mins !== null &&
            (uncachedAttrIds.has(fromNode.attractionId) ||
              uncachedAttrIds.has(toNode.attractionId))
          ) {
            dynamicAttractionRoutes.push({
              fromAttractionId: fromNode.attractionId,
              toAttractionId: toNode.attractionId,
              estimatedMinutes: mins,
              estimatedDistanceKm: distKm,
              estimateSource: "cached_route",
              verificationStatus: "approximate",
            });
            const fromAttrObj = params.getAttractionById(fromNode.attractionId);
            const toAttrObj = params.getAttractionById(toNode.attractionId);
            if (fromAttrObj && toAttrObj) {
              newSharedEntries.push({
                cacheKey: buildRouteCacheKey({
                  provider: "ors",
                  profile: "driving-car",
                  origin: fromNode.point,
                  destination: toNode.point,
                  coordinateVersion: `${fromAttrObj.updatedAt.getTime()}_${toAttrObj.updatedAt.getTime()}`,
                }),
                provider: "ors",
                profile: "driving-car",
                distanceMetres: cell.distanceMetres,
                durationSeconds: cell.durationSeconds,
                status: cell.status,
              });
            }
          }
        }
      }

      if (newSharedEntries.length > 0) {
        await setSharedAttractionRouteCache(params.db, newSharedEntries);
      }
    }
  } catch (err) {
    console.warn(
      "[LOCAL_TOUR_ROUTING_FALLBACK]",
      err instanceof Error ? err.message : "Dynamic matrix lookup failed",
    );
  }

  return { dynamicEndpointRoutes, dynamicAttractionRoutes };
}

export const localTourPublicProcedures = {
  list: publicQuery
    .input(listPublicPackagesInput)
    .query(async ({ input }) => {
      const db = getDb();
      const conditions = [eq(schema.localTourPackages.isActive, true)];

      if (input.departureCity) {
        conditions.push(
          ilike(
            schema.localTourPackages.departureCity,
            escapeIlikePattern(input.departureCity),
          ),
        );
      }

      if (input.packageType === "fixed") {
        conditions.push(eq(schema.localTourPackages.isCustomizable, false));
      } else if (input.packageType === "customizable") {
        conditions.push(eq(schema.localTourPackages.isCustomizable, true));
      }

      if (input.search) {
        const pattern = `%${escapeIlikePattern(input.search)}%`;
        const searchCond = or(
          ilike(schema.localTourPackages.title, pattern),
          ilike(schema.localTourPackages.destination, pattern),
          ilike(schema.localTourPackages.shortDescription, pattern),
        );
        if (searchCond) {
          conditions.push(searchCond);
        }
      }

      const whereClause = and(...conditions);
      const offset = (input.page - 1) * input.limit;

      const [items, countRows] = await Promise.all([
        db
          .select({
            id: schema.localTourPackages.id,
            title: schema.localTourPackages.title,
            slug: schema.localTourPackages.slug,
            departureCity: schema.localTourPackages.departureCity,
            destination: schema.localTourPackages.destination,
            shortDescription: schema.localTourPackages.shortDescription,
            durationDays: schema.localTourPackages.durationDays,
            durationNights: schema.localTourPackages.durationNights,
            totalDistanceKm: schema.localTourPackages.totalDistanceKm,
            heroImage: schema.localTourPackages.heroImage,
            isCustomizable: schema.localTourPackages.isCustomizable,
            maxDurationDays: schema.localTourPackages.maxDurationDays,
            planningPolicy: schema.localTourPackages.planningPolicy,
            createdAt: schema.localTourPackages.createdAt,
          })
          .from(schema.localTourPackages)
          .where(whereClause)
          .orderBy(
            desc(schema.localTourPackages.createdAt),
            asc(schema.localTourPackages.id),
          )
          .limit(input.limit)
          .offset(offset),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.localTourPackages)
          .where(whereClause),
      ]);

      const total = countRows[0]?.count ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / input.limit));

      const customIds = items.filter((p) => p.isCustomizable).map((p) => p.id);
      const attrCountByPkg = new Map<number, number>();
      if (customIds.length > 0) {
        const attrCounts = await db
          .select({
            packageId: schema.localTourPackageAttractions.packageId,
            count: sql<number>`count(*)::int`,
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
              inArray(schema.localTourPackageAttractions.packageId, customIds),
              eq(schema.localTourAttractions.isActive, true),
            ),
          )
          .groupBy(schema.localTourPackageAttractions.packageId);
        for (const row of attrCounts) {
          attrCountByPkg.set(row.packageId, row.count);
        }
      }

      const enrichedItems = items.map((p) => {
        const parsed = mergeWithDefaultPlanningPolicy(p.planningPolicy);
        const rest = { ...p };
        delete (rest as { planningPolicy?: unknown }).planningPolicy;
        return {
          ...rest,
          attractionCount: attrCountByPkg.get(p.id) ?? 0,
          oneDaySupported: parsed.oneDaySupported,
        };
      });

      return {
        items: enrichedItems,
        total,
        page: input.page,
        limit: input.limit,
        totalPages,
      };
    }),

  getBySlug: publicQuery
    .input(getBySlugInput)
    .query(async ({ input }) => {
      const db = getDb();
      const pkgRows = await db
        .select({
          id: schema.localTourPackages.id,
          title: schema.localTourPackages.title,
          slug: schema.localTourPackages.slug,
          departureCity: schema.localTourPackages.departureCity,
          destination: schema.localTourPackages.destination,
          shortDescription: schema.localTourPackages.shortDescription,
          description: schema.localTourPackages.description,
          durationDays: schema.localTourPackages.durationDays,
          durationNights: schema.localTourPackages.durationNights,
          totalDistanceKm: schema.localTourPackages.totalDistanceKm,
          heroImage: schema.localTourPackages.heroImage,
          galleryImages: schema.localTourPackages.galleryImages,
          inclusions: schema.localTourPackages.inclusions,
          exclusions: schema.localTourPackages.exclusions,
          importantInformation: schema.localTourPackages.importantInformation,
          cancellationPolicy: schema.localTourPackages.cancellationPolicy,
          isCustomizable: schema.localTourPackages.isCustomizable,
          maxDurationDays: schema.localTourPackages.maxDurationDays,
          planningPolicy: schema.localTourPackages.planningPolicy,
        })
        .from(schema.localTourPackages)
        .where(
          and(
            eq(schema.localTourPackages.slug, input.slug),
            eq(schema.localTourPackages.isActive, true),
          ),
        )
        .limit(1);

      const pkg = pkgRows[0];
      if (!pkg) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Local tour package not found.",
        });
      }

      const [days, packageHotels, addons, vehicles] = await Promise.all([
        db
          .select({
            id: schema.localTourItineraryDays.id,
            dayNumber: schema.localTourItineraryDays.dayNumber,
            title: schema.localTourItineraryDays.title,
            description: schema.localTourItineraryDays.description,
          })
          .from(schema.localTourItineraryDays)
          .where(eq(schema.localTourItineraryDays.packageId, pkg.id))
          .orderBy(
            asc(schema.localTourItineraryDays.dayNumber),
            asc(schema.localTourItineraryDays.id),
          ),
        db
          .select({
            id: schema.localTourPackageHotels.id,
            hotelId: schema.localTourHotels.id,
            itineraryDayId: schema.localTourPackageHotels.itineraryDayId,
            name: schema.localTourHotels.name,
            location: schema.localTourHotels.location,
            address: schema.localTourHotels.address,
            description: schema.localTourHotels.description,
            image: schema.localTourHotels.image,
            hotelCategory: schema.localTourHotels.hotelCategory,
            contactInformation: schema.localTourHotels.contactInformation,
            amenities: schema.localTourHotels.amenities,
            checkInTime: schema.localTourPackageHotels.checkInTime,
            checkOutTime: schema.localTourPackageHotels.checkOutTime,
            roomInformation: schema.localTourPackageHotels.roomInformation,
            notes: schema.localTourPackageHotels.notes,
            displayOrder: schema.localTourPackageHotels.displayOrder,
          })
          .from(schema.localTourPackageHotels)
          .innerJoin(
            schema.localTourHotels,
            eq(schema.localTourPackageHotels.hotelId, schema.localTourHotels.id),
          )
          .where(
            and(
              eq(schema.localTourPackageHotels.packageId, pkg.id),
              eq(schema.localTourHotels.isActive, true),
            ),
          )
          .orderBy(
            asc(schema.localTourPackageHotels.displayOrder),
            asc(schema.localTourPackageHotels.id),
          ),
        fetchActivePackageAddons(db, pkg.id),
        fetchActivePackageVehicles(db, pkg.id, pkg.isCustomizable),
      ]);

      const dayIds = days.map((d) => d.id);
      const itemsByDay = new Map<
        number,
        Array<{
          id: number;
          title: string;
          description: string | null;
          location: string | null;
          arrivalTime: string | null;
          departureTime: string | null;
          activityType: string;
          displayOrder: number;
        }>
      >();

      if (dayIds.length > 0) {
        const items = await db
          .select({
            id: schema.localTourItineraryItems.id,
            itineraryDayId: schema.localTourItineraryItems.itineraryDayId,
            title: schema.localTourItineraryItems.title,
            description: schema.localTourItineraryItems.description,
            location: schema.localTourItineraryItems.location,
            arrivalTime: schema.localTourItineraryItems.arrivalTime,
            departureTime: schema.localTourItineraryItems.departureTime,
            activityType: schema.localTourItineraryItems.activityType,
            displayOrder: schema.localTourItineraryItems.displayOrder,
          })
          .from(schema.localTourItineraryItems)
          .where(inArray(schema.localTourItineraryItems.itineraryDayId, dayIds))
          .orderBy(
            asc(schema.localTourItineraryItems.displayOrder),
            asc(schema.localTourItineraryItems.id),
          );

        for (const item of items) {
          const list = itemsByDay.get(item.itineraryDayId) ?? [];
          list.push({
            id: item.id,
            title: item.title,
            description: item.description,
            location: item.location,
            arrivalTime: item.arrivalTime,
            departureTime: item.departureTime,
            activityType: item.activityType,
            displayOrder: item.displayOrder,
          });
          itemsByDay.set(item.itineraryDayId, list);
        }
      }

      let customizableAttractions: PublicPackageAttractionItem[] = [];
      let customizableHotels: PublicPackageHotelOption[] = [];
      if (pkg.isCustomizable) {
        const attrRows = await db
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
          .where(
            and(
              eq(schema.localTourPackageAttractions.packageId, pkg.id),
              eq(schema.localTourAttractions.isActive, true),
            ),
          )
          .orderBy(
            asc(schema.localTourPackageAttractions.displayOrder),
            asc(schema.localTourAttractions.id),
          );

        customizableAttractions = attrRows.map(({ mapping, attraction }) => ({
          attractionId: attraction.id,
          name: attraction.name,
          shortDescription: attraction.shortDescription,
          images: attraction.images ?? [],
          destination: attraction.destination,
          zone: attraction.zone,
          estimatedVisitMinutes:
            mapping.visitDurationOverrideMinutes ??
            attraction.estimatedVisitMinutes,
          openingHoursMode:
            attraction.openingHoursMode as PublicPackageAttractionItem["openingHoursMode"],
          openingTime: attraction.openingTime ?? null,
          closingTime: attraction.closingTime ?? null,
          weeklyClosureDays: (attraction.weeklyClosureDays ??
            []) as PublicPackageAttractionItem["weeklyClosureDays"],
          indicativeEntryFeePaise: attraction.indicativeEntryFeePaise ?? null,
          category:
            attraction.category as PublicPackageAttractionItem["category"],
          accessibilityInfo: attraction.accessibilityInfo ?? null,
          walkingIntensity:
            attraction.walkingIntensity as PublicPackageAttractionItem["walkingIntensity"],
          recommendedVisitTime:
            attraction.recommendedVisitTime as PublicPackageAttractionItem["recommendedVisitTime"],
          displayOrder: mapping.displayOrder,
          isDefaultSelected: mapping.isDefaultSelected,
          selectionRules: mapping.selectionRules ?? null,
        }));

        const customHotelRows = await db
          .select({
            packageHotelId: schema.localTourPackageHotels.id,
            hotelId: schema.localTourHotels.id,
            name: schema.localTourHotels.name,
            location: schema.localTourHotels.location,
            hotelCategory: schema.localTourHotels.hotelCategory,
            roomInformation: schema.localTourPackageHotels.roomInformation,
            roomCategory: schema.localTourPackageHotels.roomCategory,
            perRoomPerNightPaise:
              schema.localTourPackageHotels.perRoomPerNightPaise,
            maxOccupancyPerRoom:
              schema.localTourPackageHotels.maxOccupancyPerRoom,
            extraBedChargePaise:
              schema.localTourPackageHotels.extraBedChargePaise,
            mealPlan: schema.localTourPackageHotels.mealPlan,
            mealPlanChargePerPersonPaise:
              schema.localTourPackageHotels.mealPlanChargePerPersonPaise,
            pricingAvailabilityStatus:
              schema.localTourPackageHotels.pricingAvailabilityStatus,
          })
          .from(schema.localTourPackageHotels)
          .innerJoin(
            schema.localTourHotels,
            eq(schema.localTourPackageHotels.hotelId, schema.localTourHotels.id),
          )
          .where(
            and(
              eq(schema.localTourPackageHotels.packageId, pkg.id),
              eq(schema.localTourHotels.isActive, true),
            ),
          )
          .orderBy(asc(schema.localTourPackageHotels.displayOrder));

        customizableHotels = customHotelRows.map((h) => ({
          ...h,
          pricingAvailabilityStatus:
            h.pricingAvailabilityStatus as PublicPackageHotelOption["pricingAvailabilityStatus"],
        }));
      }

      const customerPricingEnabled = isLocalTourCustomerPricingEnabled();
      const hideCustomPricing = pkg.isCustomizable && !customerPricingEnabled;
      const parsedPolicy = mergeWithDefaultPlanningPolicy(pkg.planningPolicy);
      const publicPkg = { ...pkg };
      delete (publicPkg as { planningPolicy?: unknown }).planningPolicy;

      return {
        ...publicPkg,
        oneDaySupported: parsedPolicy.oneDaySupported,
        oneDayDisabledReason: parsedPolicy.oneDayDisabledReason ?? null,
        customerPricingEnabled,
        itineraryDays: days.map((day) => ({
          ...day,
          items: itemsByDay.get(day.id) ?? [],
        })),
        hotels: packageHotels,
        addons: hideCustomPricing
          ? addons.map((a) => ({ ...a, pricePaise: 0 }))
          : addons,
        vehicles: hideCustomPricing
          ? vehicles.map((v) => ({
            ...v,
            basePricePaise: 0,
            extraKmRatePaise: 0,
            driverAllowancePaise: 0,
            driverOvernightAllowancePaise: 0,
            overnightVehicleChargePaise: 0,
            additionalChargesPaise: 0,
            minimumChargePaise: 0,
            parkingChargesPaise: 0,
            tollChargesPaise: 0,
          }))
          : vehicles,
        customizableAttractions: hideCustomPricing
          ? customizableAttractions.map((a) => ({
            ...a,
            indicativeEntryFeePaise: null,
          }))
          : customizableAttractions,
        customizableHotels: hideCustomPricing
          ? customizableHotels.map((h) => ({
            ...h,
            perRoomPerNightPaise: null,
            extraBedChargePaise: null,
            mealPlanChargePerPersonPaise: null,
          }))
          : customizableHotels,
      };
    }),

  listDepartureCities: publicQuery.query(async () => {
    const db = getDb();
    const rows = await db
      .selectDistinct({
        departureCity: schema.localTourPackages.departureCity,
      })
      .from(schema.localTourPackages)
      .where(eq(schema.localTourPackages.isActive, true))
      .orderBy(asc(schema.localTourPackages.departureCity));

    return rows.map((row) => row.departureCity);
  }),

  getPackageVehicles: publicQuery
    .input(packageIdInput)
    .query(async ({ input }) => {
      const db = getDb();
      const pkg = await requireActivePackage(db, input.packageId);
      const rows = await fetchActivePackageVehicles(
        db,
        input.packageId,
        pkg.isCustomizable,
      );
      if (pkg.isCustomizable && !isLocalTourCustomerPricingEnabled()) {
        return rows.map((v) => ({
          ...v,
          basePricePaise: 0,
          extraKmRatePaise: 0,
          driverAllowancePaise: 0,
          driverOvernightAllowancePaise: 0,
          overnightVehicleChargePaise: 0,
          additionalChargesPaise: 0,
          minimumChargePaise: 0,
          parkingChargesPaise: 0,
          tollChargesPaise: 0,
        }));
      }
      return rows;
    }),

  getPackageAddons: publicQuery
    .input(packageIdInput)
    .query(async ({ input }) => {
      const db = getDb();
      await requireActivePackage(db, input.packageId);
      return fetchActivePackageAddons(db, input.packageId);
    }),

  calculatePrice: publicQuery
    .input(calculatePriceInput)
    .query(async ({ input }) => {
      const db = getDb();
      const [pkgCheck] = await db
        .select({ isCustomizable: schema.localTourPackages.isCustomizable })
        .from(schema.localTourPackages)
        .where(eq(schema.localTourPackages.id, input.packageId))
        .limit(1);
      if (pkgCheck?.isCustomizable) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Customized local tour packages cannot use fixed-package pricing.",
        });
      }
      const { calculation, returnDate } =
        await computeAuthoritativePackageQuote(db, {
          packageId: input.packageId,
          vehicleId: input.vehicleId,
          travelDate: input.travelDate,
          returnDate: input.returnDate ?? null,
          adults: input.adults,
          children: input.children,
          pickupLocation: input.pickupLocation ?? null,
          selectedAddons: input.selectedAddons,
        });

      return {
        packageId: calculation.pricingSnapshot.packageId,
        vehicleId: calculation.pricingSnapshot.vehicleId,
        travelDate: input.travelDate,
        returnDate,
        tripDays: calculation.tripDays,
        passengerCount: calculation.passengerCount,
        basePricePaise: calculation.basePricePaise,
        overridePricePaise: calculation.overridePricePaise,
        seasonalAdjustmentPaise: calculation.seasonalAdjustmentPaise,
        surchargePaise: calculation.surchargePaise,
        discountPaise: calculation.discountPaise,
        adjustedVehiclePaise: calculation.adjustedVehiclePaise,
        driverAllowancePaise: calculation.driverAllowancePaise,
        additionalChargesPaise: calculation.additionalChargesPaise,
        addons: calculation.addons,
        addonsTotalPaise: calculation.addonsTotalPaise,
        totalQuotedPaise: calculation.totalQuotedPaise,
        appliedPricingRuleIds: calculation.appliedPricingRuleIds,
        currency: calculation.currency,
        multiDayPolicy: calculation.multiDayPolicy,
      };
    }),

  submitEnquiry: publicQuery
    .input(submitEnquiryInput)
    .mutation(async ({ input }) => {
      const db = getDb();
      const [pkgCheck] = await db
        .select({ isCustomizable: schema.localTourPackages.isCustomizable })
        .from(schema.localTourPackages)
        .where(eq(schema.localTourPackages.id, input.packageId))
        .limit(1);
      if (pkgCheck?.isCustomizable) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Customized local tour packages cannot be submitted through the legacy fixed-package enquiry flow.",
        });
      }
      const cleanName = input.customerName.trim();
      const cleanPhone = input.phone.trim();
      const cleanEmail = input.email?.trim() ? input.email.trim() : null;
      const cleanPickup = input.pickupLocation.trim();
      const cleanMessage = input.message?.trim() ? input.message.trim() : null;
      const idempotencyKey = input.idempotencyKey?.trim() || null;

      if (idempotencyKey) {
        const existingRows = await db
          .select()
          .from(schema.localTourEnquiries)
          .where(eq(schema.localTourEnquiries.idempotencyKey, idempotencyKey))
          .limit(1);
        const existing = existingRows[0];
        if (existing) {
          const pkgRows = await db
            .select({ title: schema.localTourPackages.title })
            .from(schema.localTourPackages)
            .where(eq(schema.localTourPackages.id, existing.packageId))
            .limit(1);

          return {
            enquiryId: existing.id,
            status: existing.status,
            indicativePricePaise: existing.indicativePricePaise ?? 0,
            pricingSnapshot: existing.pricingSnapshot,
            duplicatePrevented: true,
            confirmationMessage: ENQUIRY_CONFIRMATION_MESSAGE,
            whatsappUrl: buildLocalTourWhatsAppUrl({
              enquiryId: existing.id,
              customerName: existing.customerName,
              packageTitle: pkgRows[0]?.title ?? "Local Tour",
              travelDate: existing.travelDate ?? input.travelDate,
              indicativePricePaise: existing.indicativePricePaise ?? 0,
            }),
          };
        }
      }

      let created:
        | {
          enquiry: typeof schema.localTourEnquiries.$inferSelect;
          packageTitle: string;
          vehicleName: string;
          returnDate: string;
        }
        | undefined;
      let duplicateFromRace: typeof schema.localTourEnquiries.$inferSelect | null =
        null;

      try {
        created = await db.transaction(async (tx) => {
          const { pkg, vehicle, returnDate, calculation } =
            await computeAuthoritativePackageQuote(tx, {
              packageId: input.packageId,
              vehicleId: input.vehicleId,
              travelDate: input.travelDate,
              returnDate: input.returnDate ?? null,
              adults: input.adults,
              children: input.children,
              pickupLocation: cleanPickup,
              selectedAddons: input.selectedAddons,
            });

          const itinerarySnapshot = await buildPackageItinerarySnapshot(
            tx,
            pkg.id,
          );

          const inserted = await tx
            .insert(schema.localTourEnquiries)
            .values({
              packageId: pkg.id,
              customerName: cleanName,
              phone: cleanPhone,
              email: cleanEmail,
              travelDate: input.travelDate,
              returnDate,
              adults: input.adults,
              children: input.children,
              passengerCount: calculation.passengerCount,
              pickupLocation: cleanPickup,
              selectedVehicleId: vehicle.id,
              indicativePricePaise: calculation.totalQuotedPaise,
              quotedPricePaise: null,
              vehicleAvailabilityConfirmed: false,
              hotelAvailabilityConfirmed: false,
              itinerarySnapshot,
              pricingSnapshot: calculation.pricingSnapshot,
              idempotencyKey,
              message: cleanMessage,
              status: "new",
            })
            .returning();

          return {
            enquiry: inserted[0],
            packageTitle: pkg.title,
            vehicleName: vehicle.name,
            returnDate,
          };
        });
      } catch (err) {
        const pgErr = err as { code?: string; cause?: { code?: string } };
        const code = pgErr?.code ?? pgErr?.cause?.code;
        if (code === "23505" && idempotencyKey) {
          const existingRows = await db
            .select()
            .from(schema.localTourEnquiries)
            .where(eq(schema.localTourEnquiries.idempotencyKey, idempotencyKey))
            .limit(1);
          duplicateFromRace = existingRows[0] ?? null;
        } else {
          handleLocalTourDbError(err, "Failed to submit tour enquiry.");
        }
      }

      if (duplicateFromRace) {
        return {
          enquiryId: duplicateFromRace.id,
          status: duplicateFromRace.status,
          indicativePricePaise: duplicateFromRace.indicativePricePaise ?? 0,
          pricingSnapshot: duplicateFromRace.pricingSnapshot,
          duplicatePrevented: true,
          confirmationMessage: ENQUIRY_CONFIRMATION_MESSAGE,
          whatsappUrl: buildLocalTourWhatsAppUrl({
            enquiryId: duplicateFromRace.id,
            customerName: duplicateFromRace.customerName,
            packageTitle:
              duplicateFromRace.pricingSnapshot?.packageTitle ?? "Local Tour",
            travelDate: duplicateFromRace.travelDate ?? input.travelDate,
            indicativePricePaise: duplicateFromRace.indicativePricePaise ?? 0,
          }),
        };
      }

      if (!created) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to submit tour enquiry.",
        });
      }

      const whatsappUrl = buildLocalTourWhatsAppUrl({
        enquiryId: created.enquiry.id,
        customerName: created.enquiry.customerName,
        packageTitle: created.packageTitle,
        travelDate: created.enquiry.travelDate ?? input.travelDate,
        indicativePricePaise: created.enquiry.indicativePricePaise ?? 0,
      });

      // Notify outside transaction so notification failures never trigger duplicates or fail the enquiry
      try {
        await notifier.notifyAdminLocalTourEnquiry({
          enquiryId: created.enquiry.id,
          customerName: created.enquiry.customerName,
          phone: created.enquiry.phone,
          email: created.enquiry.email,
          packageTitle: created.packageTitle,
          vehicleName: created.vehicleName,
          travelDate: created.enquiry.travelDate ?? input.travelDate,
          returnDate: created.returnDate,
          passengerCount: created.enquiry.passengerCount,
          pickupLocation: cleanPickup,
          indicativePricePaise: created.enquiry.indicativePricePaise ?? 0,
        });
      } catch (notifyErr) {
        console.error("Enquiry notification failed safely:", notifyErr);
      }

      return {
        enquiryId: created.enquiry.id,
        status: created.enquiry.status,
        indicativePricePaise: created.enquiry.indicativePricePaise ?? 0,
        pricingSnapshot: created.enquiry.pricingSnapshot,
        duplicatePrevented: false,
        confirmationMessage: ENQUIRY_CONFIRMATION_MESSAGE,
        whatsappUrl,
      };
    }),

  evaluateCustomItinerary: publicQuery
    .input(evaluateCustomItineraryInputSchema)
    .query(async ({ input, ctx }): Promise<PublicFeasibilityResult> => {
      assertCustomizerEnabled();
      const totalStartedAt = performance.now();
      const rl = await checkPublicRateLimit({
        namespace: "lt_eval",
        req: ctx.req,
      });
      if (!rl.allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `Too many itinerary updates. Please wait ${rl.retryAfterSeconds}s and try again.`,
        });
      }

      const dbStartedAt = performance.now();
      const db = getDb();

      const [pkg] = await db
        .select({
          id: schema.localTourPackages.id,
          destination: schema.localTourPackages.destination,
          destinationKey: schema.localTourPackages.destinationKey,
          isActive: schema.localTourPackages.isActive,
          isCustomizable: schema.localTourPackages.isCustomizable,
          maxDurationDays: schema.localTourPackages.maxDurationDays,
          planningPolicy: schema.localTourPackages.planningPolicy,
        })
        .from(schema.localTourPackages)
        .where(
          and(
            eq(schema.localTourPackages.id, input.packageId),
            eq(schema.localTourPackages.isActive, true),
          ),
        )
        .limit(1);

      if (!pkg) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Local tour package not found or is not published.",
        });
      }

      if (!pkg.isCustomizable) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This package uses a fixed itinerary and cannot be customized.",
        });
      }

      const destinationKey =
        pkg.destinationKey ?? normalizeDestinationKey(pkg.destination);

      const [mappings, zoneTravelRows, intercityRows, hotelRows] =
        await Promise.all([
          db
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
            .where(
              and(
                eq(schema.localTourPackageAttractions.packageId, pkg.id),
                eq(schema.localTourAttractions.isActive, true),
              ),
            )
            .orderBy(
              asc(schema.localTourPackageAttractions.displayOrder),
              asc(schema.localTourAttractions.id),
            ),
          db
            .select()
            .from(schema.localTourZoneTravelTimes)
            .where(
              eq(
                schema.localTourZoneTravelTimes.destinationKey,
                destinationKey,
              ),
            ),
          db
            .select()
            .from(schema.localTourIntercityTravelTimes)
            .where(
              eq(
                schema.localTourIntercityTravelTimes.destinationKey,
                destinationKey,
              ),
            ),
          db
            .select({
              name: schema.localTourHotels.name,
              location: schema.localTourHotels.location,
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
                eq(schema.localTourPackageHotels.packageId, pkg.id),
                eq(schema.localTourHotels.isActive, true),
              ),
            )
            .limit(1),
        ]);

      const dbLoadMs = Math.round((performance.now() - dbStartedAt) * 100) / 100;

      const mappingByAttractionId = new Map(
        mappings.map((m) => [m.attraction.id, m]),
      );
      const selectedSet = new Set(input.selectedAttractionIds);
      for (const id of input.selectedAttractionIds) {
        if (!mappingByAttractionId.has(id)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Selected attraction #${id} is inactive or not available for this package.`,
          });
        }
      }
      for (const m of mappings) {
        if (
          m.mapping.selectionRules?.mustIncludeByDefault &&
          !selectedSet.has(m.attraction.id)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `"${m.attraction.name}" is a mandatory attraction for this package.`,
          });
        }
      }

      const preferredZone =
        input.preferredHotelZone?.trim() ||
        hotelRows[0]?.location?.trim() ||
        null;

      const engineAttractions = mappings.map(({ mapping, attraction }) => ({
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
          (attraction.transportMode as "road" | "ferry_or_non_road") ?? "road",
        isActive: attraction.isActive,
        revisionToken: attraction.updatedAt.toISOString(),
      }));

      const resolvedPolicy = mergeWithDefaultPlanningPolicy(pkg.planningPolicy);

      const { dynamicEndpointRoutes, dynamicAttractionRoutes } =
        await resolveDynamicRoutingForEvaluation({
          db,
          resolvedPolicy,
          selectedAttractionIds: input.selectedAttractionIds,
          getAttractionById: (id) => mappingByAttractionId.get(id)?.attraction,
          pickupLocation: input.pickupLocation,
          pickupResolvedLocation: input.pickupResolvedLocation ?? null,
          dropLocation: input.dropLocation,
          dropResolvedLocation: input.dropResolvedLocation ?? null,
          hotel: null,
        });

      const zoneTravelTimes = zoneTravelRows.map((z) => ({
        fromZoneKey: z.fromZoneKey,
        toZoneKey: z.toZoneKey,
        estimatedMinutes: z.estimatedMinutes,
        estimatedDistanceKm:
          z.estimatedDistanceKm != null ? Number(z.estimatedDistanceKm) : null,
        estimateSource: z.estimateSource as
          | "admin_configured"
          | "cached_route"
          | "coordinate_estimate"
          | "manual_survey",
        verificationStatus: z.verificationStatus as
          | "unverified"
          | "agency_verified"
          | "approximate",
      }));
      const intercityTravelTimes = intercityRows.map((ic) => ({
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
      }));

      const baseEngineInput = {
        packageId: pkg.id,
        destination: pkg.destination,
        destinationKey,
        destinationTimezone: "Asia/Kolkata",
        maxDurationDays: pkg.maxDurationDays,
        selectedAttractionIds: input.selectedAttractionIds,
        mustVisitAttractionIds: input.mustVisitAttractionIds,
        attractions: engineAttractions,
        travelDate: input.travelDate,
        preferredPickupTime: input.preferredPickupTime,
        pickupCity: input.pickupCity,
        pickupLocation: input.pickupLocation,
        pickupResolvedLocation: input.pickupResolvedLocation ?? null,
        dropCity: input.dropCity,
        dropLocation: input.dropLocation,
        dropResolvedLocation: input.dropResolvedLocation ?? null,
        resolvedEndpointRoutes: dynamicEndpointRoutes,
        dynamicAttractionRoutes,
        adults: input.adults,
        children: input.children,
        childAges: input.childAges,
        seniorCitizens: input.seniorCitizens,
        travelPace: input.travelPace,
        preferOvernightStay: input.preferOvernightStay,
        tourMode: input.tourMode,
        planningPolicy: resolvedPolicy,
        zoneTravelTimes,
        attractionTravelTimes: [],
        intercityTravelTimes,
        hotelLocation: preferredZone
          ? {
            name: hotelRows[0]?.name ?? null,
            zone: preferredZone,
            zoneKey: normalizeZoneKey(preferredZone),
          }
          : null,
      };

      const fullEval = evaluateLocalTourFeasibility(baseEngineInput);

      const removalSuggestions: PublicRemovalSuggestion[] = [];
      let canRetainOneDayByRemovingOptional = false;
      let oneDayRetainExplanation: string | null = null;

      if (fullEval.recommendedDays > 1 || fullEval.recommendMultiDayConversion) {
        const mustSet = new Set(input.mustVisitAttractionIds);
        const optionalCandidates = input.selectedAttractionIds
          .filter((id) => {
            const m = mappingByAttractionId.get(id);
            return (
              !mustSet.has(id) &&
              !m?.mapping.selectionRules?.mustIncludeByDefault
            );
          })
          .sort((a, b) => {
            const durA =
              mappingByAttractionId.get(a)?.mapping
                .visitDurationOverrideMinutes ??
              mappingByAttractionId.get(a)?.attraction.estimatedVisitMinutes ??
              0;
            const durB =
              mappingByAttractionId.get(b)?.mapping
                .visitDurationOverrideMinutes ??
              mappingByAttractionId.get(b)?.attraction.estimatedVisitMinutes ??
              0;
            return durB - durA;
          })
          .slice(0, 3);

        if (optionalCandidates.length === 0) {
          oneDayRetainExplanation =
            "All selected attractions are marked Must Visit or mandatory, so none can be removed automatically.";
        } else {
          for (const candidateId of optionalCandidates) {
            const reducedIds = input.selectedAttractionIds.filter(
              (id) => id !== candidateId,
            );
            if (reducedIds.length === 0) continue;
            const candidateEval = evaluateLocalTourFeasibility({
              ...baseEngineInput,
              selectedAttractionIds: reducedIds,
            });
            const m = mappingByAttractionId.get(candidateId);
            const visitMins =
              m?.mapping.visitDurationOverrideMinutes ??
              m?.attraction.estimatedVisitMinutes ??
              0;
            if (
              candidateEval.recommendedDays < fullEval.recommendedDays ||
              (fullEval.recommendMultiDayConversion &&
                !candidateEval.recommendMultiDayConversion &&
                candidateEval.feasibilityStatus !== "infeasible" &&
                candidateEval.feasibilityStatus !==
                "overloaded_requires_extension")
            ) {
              if (candidateEval.recommendedDays === 1) {
                canRetainOneDayByRemovingOptional = true;
              }
              removalSuggestions.push({
                attractionId: candidateId,
                name: m?.attraction.name ?? `Attraction #${candidateId}`,
                estimatedVisitMinutes: visitMins,
                resultingDays: candidateEval.recommendedDays,
                summary:
                  candidateEval.recommendedDays === 1
                    ? `Removing "${m?.attraction.name ?? "this stop"}" (~${visitMins} mins) allows a comfortable 1-day tour.`
                    : `Removing "${m?.attraction.name ?? "this stop"}" (~${visitMins} mins) reduces the trip to ${candidateEval.recommendedDays} day(s).`,
              });
            }
          }

          if (removalSuggestions.length === 0) {
            oneDayRetainExplanation =
              "A single-day tour is not feasible with this combination due to overall travel distance, intercity journey time, or multiple long stops. Removing one attraction alone will not fit everything into one day.";
          }
        }
      }

      const sanitizedWarnings = fullEval.warnings.filter(
        (w) => !w.message.toLowerCase().includes("driver duty"),
      );

      const totalMs =
        Math.round((performance.now() - totalStartedAt) * 100) / 100;

      return {
        engineVersion: fullEval.engineVersion,
        packageId: pkg.id,
        maxDurationDays: pkg.maxDurationDays,
        feasibilityStatus: fullEval.feasibilityStatus,
        recommendedDays: fullEval.recommendedDays,
        overnightNights: fullEval.overnightNights,
        autoRecommendedDays: fullEval.autoRecommendedDays,
        minimumFeasibleDays: fullEval.minimumFeasibleDays,
        canUpgradeToTwoDays: fullEval.canUpgradeToTwoDays,
        exceedsOneDayAttractionThreshold:
          fullEval.exceedsOneDayAttractionThreshold,
        overnightSelectionReason: fullEval.overnightSelectionReason,
        requestedTourMode: fullEval.requestedTourMode,
        oneDaySightseeingEndTime: fullEval.oneDaySightseeingEndTime ?? null,
        oneDayLatestSightseeingDeadline:
          fullEval.oneDayLatestSightseeingDeadline ?? null,
        oneDayExpectedDropoffTime: fullEval.oneDayExpectedDropoffTime ?? null,
        oneDayLatestDropoffDeadline:
          fullEval.oneDayLatestDropoffDeadline ?? null,
        oneDayTimingOverrunMinutes: fullEval.oneDayTimingOverrunMinutes ?? 0,
        recommendMultiDayConversion:
          fullEval.recommendMultiDayConversion ?? false,
        infeasibilityReasons: fullEval.infeasibilityReasons ?? [],
        selectedAttractionCount: fullEval.selectedAttractionCount,
        scheduledAttractionCount: fullEval.scheduledAttractionCount,
        unscheduledAttractions: fullEval.unscheduledAttractions,
        totalVisitMinutes: fullEval.totalVisitMinutes,
        totalTravelMinutes: fullEval.totalTravelMinutes,
        totalBreakMinutes: fullEval.totalBreakMinutes,
        totalCustomerDurationMinutes: fullEval.totalCustomerDurationMinutes,
        estimationConfidence: fullEval.estimationConfidence,
        agencyVerificationRequired: fullEval.agencyVerificationRequired,
        reasonsForAdditionalDays: fullEval.reasonsForAdditionalDays,
        warnings: sanitizedWarnings,
        travelPace: input.travelPace,
        proposedDays: fullEval.proposedDays.map((d) => ({
          dayNumber: d.dayNumber,
          date: d.date,
          title: d.title,
          startTime: d.startTime,
          endTime: d.endTime,
          attractionIds: d.attractionIds,
          attractionCount: d.attractionCount,
          blocks: d.blocks.map((b) => ({
            order: b.order,
            category: b.category,
            title: b.title,
            startTime: b.startTime,
            endTime: b.endTime,
            durationMinutes: b.durationMinutes,
            attractionId: b.attractionId,
            fromZone: b.fromZone,
            toZone: b.toZone,
            travelEstimateMissing: b.travelEstimateMissing,
            travelEstimateSource: b.travelEstimateSource ?? null,
            estimatedDistanceKm: b.estimatedDistanceKm ?? null,
            timingProvisional: b.timingProvisional ?? b.travelEstimateMissing,
            isIndicative: true,
            notes: b.notes,
          })),
          visitMinutes: d.visitMinutes,
          travelMinutes: d.travelMinutes,
          localTravelMinutes: d.localTravelMinutes,
          intercityTravelMinutes: d.intercityTravelMinutes,
          localWorkloadMinutes: d.localWorkloadMinutes,
          startingLocationLabel: d.startingLocationLabel,
          endingLocationLabel: d.endingLocationLabel,
          breakMinutes: d.breakMinutes,
          customerDurationMinutes: d.customerDurationMinutes,
          overnightStayRequired: d.overnightStayRequired,
          overnightZone: d.overnightZone,
          warnings: d.warnings,
        })),
        itineraryFingerprint: fullEval.itineraryFingerprint,
        accommodationPreview:
          fullEval.overnightNights > 0
            ? {
              requiredNights: fullEval.overnightNights,
              hotelZoneAssumption:
                preferredZone ?? "Provisional Central Zone (Hotel TBD)",
              isProvisionalHotelZone: !preferredZone,
              availabilityMessage:
                "Hotel availability and final room rates will be confirmed by Royal Pravas after enquiry review.",
            }
            : null,
        removalSuggestions,
        canRetainOneDayByRemovingOptional,
        oneDayRetainExplanation,
        timings: {
          dbLoadMs,
          engineMs: fullEval.executionTimeMs,
          totalMs,
        },
      };
    }),

  calculateCustomPrice: publicQuery
    .input(calculateCustomPriceInputSchema)
    .query(async ({ input, ctx }): Promise<CustomPricingResult> => {
      assertCustomizerEnabled();
      const rl = await checkPublicRateLimit({
        namespace: "lt_eval",
        req: ctx.req,
      });
      if (!rl.allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `Too many pricing requests. Please wait ${rl.retryAfterSeconds}s and try again.`,
        });
      }

      const db = getDb();
      const { pricing } = await evaluateAndPriceCustomPackage(db, input);
      if (!isLocalTourCustomerPricingEnabled()) {
        return {
          ...pricing,
          customerPricingHidden: true,
          pricingFingerprint: "",
          vehicleChargePaise: null,
          driverAllowancePaise: null,
          overnightChargesPaise: null,
          accommodationChargePaise: null,
          addonsTotalPaise: 0,
          entryFeeEstimatePaise: null,
          seasonalAdjustmentPaise: 0,
          otherConfiguredChargesPaise: 0,
          knownSubtotalPaise: 0,
          completeIndicativeTotalPaise: null,
          perPersonEstimatePaise: null,
          statusBannerMessage:
            "Our travel experts will review your customized itinerary, vehicle preferences and accommodation requirements to provide you with a personalized quotation.",
          lineItems: [],
          pendingCharges: [],
          pricingWarnings: [],
          appliedSeasonalRuleIds: [],
        };
      }
      return pricing;
    }),

  submitCustomEnquiry: publicQuery
    .input(submitCustomEnquiryInputSchema)
    .mutation(async ({ input, ctx }) => {
      assertCustomizerEnabled();
      const rl = await checkPublicRateLimit({
        namespace: "lt_submit",
        req: ctx.req,
      });
      if (!rl.allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `Too many enquiry submissions. Please wait ${rl.retryAfterSeconds}s and try again.`,
        });
      }

      const db = getDb();
      const payloadHash = createHash("sha256")
        .update(
          JSON.stringify({
            packageId: input.packageId,
            sel: [...input.selectedAttractionIds].sort((a, b) => a - b),
            must: [...input.mustVisitAttractionIds].sort((a, b) => a - b),
            travelDate: input.travelDate,
            pickupTime: input.preferredPickupTime,
            pickupCity: input.pickupCity.trim().toLowerCase(),
            pickupLocation: input.pickupLocation.trim().toLowerCase(),
            pickupCoords: hasConfirmedCoordinates(input.pickupResolvedLocation)
              ? [
                Number(input.pickupResolvedLocation.latitude.toFixed(5)),
                Number(input.pickupResolvedLocation.longitude.toFixed(5)),
              ]
              : null,
            dropCity: input.dropCity.trim().toLowerCase(),
            dropLocation: input.dropLocation.trim().toLowerCase(),
            dropCoords: hasConfirmedCoordinates(input.dropResolvedLocation)
              ? [
                Number(input.dropResolvedLocation.latitude.toFixed(5)),
                Number(input.dropResolvedLocation.longitude.toFixed(5)),
              ]
              : null,
            adults: input.adults,
            children: input.children,
            childAges: input.childAges,
            seniorCitizens: input.seniorCitizens,
            travelPace: input.travelPace,
            preferOvernightStay: Boolean(input.preferOvernightStay),
            tourMode: input.tourMode ?? null,
            vehicleId: input.vehicleId ?? null,
            arr: input.accommodationArrangement,
            hotelId: input.preferredHotelId ?? null,
            rooms: input.roomsRequested ?? null,
            addons: input.selectedAddons,
            phone: input.phone.trim(),
            name: input.customerName.trim().toLowerCase(),
          }),
        )
        .digest("hex");

      const existingRows = await db
        .select()
        .from(schema.localTourEnquiries)
        .where(
          eq(schema.localTourEnquiries.idempotencyKey, input.idempotencyKey),
        )
        .limit(1);

      const customerPricingEnabled = isLocalTourCustomerPricingEnabled();

      if (existingRows[0]) {
        const existing = existingRows[0];
        if (
          existing.idempotencyPayloadHash &&
          existing.idempotencyPayloadHash !== payloadHash
        ) {
          throw new TRPCError({
            code: "CONFLICT",
            message:
              "Idempotency key has already been used with a different enquiry configuration.",
          });
        }
        return {
          enquiryId: existing.id,
          status: existing.status,
          indicativePricePaise: customerPricingEnabled
            ? existing.indicativePricePaise
            : null,
          pricingCompletenessStatus: existing.pricingCompletenessStatus,
          itineraryFingerprint: existing.confirmedItineraryRevision,
          pricingFingerprint: customerPricingEnabled
            ? existing.acknowledgedPricingFingerprint
            : null,
          duplicatePrevented: true,
          confirmationMessage:
            "Thank you for planning your trip with Royal Pravas. We have received your customized tour enquiry. Our travel team will verify your itinerary, vehicle availability and accommodation requirements before contacting you with a final quotation.",
          whatsappUrl: buildLocalTourWhatsAppUrl({
            enquiryId: existing.id,
            customerName: existing.customerName,
            packageTitle: "Customized Local Tour",
            travelDate: existing.travelDate ?? input.travelDate,
            indicativePricePaise: customerPricingEnabled
              ? (existing.indicativePricePaise ?? 0)
              : 0,
          }),
        };
      }

      const {
        pkg,
        feasibility,
        pricing,
        attractionSnapshots,
        vehicleName,
        selectedVehicleHasPricing,
        totalPax,
        returnDate,
      } = await evaluateAndPriceCustomPackage(db, input);

      if (
        feasibility.feasibilityStatus === "infeasible" ||
        feasibility.feasibilityStatus === "custom_planning_required" ||
        (input.tourMode === "one_day" &&
          (feasibility.feasibilityStatus === "overloaded_requires_extension" ||
            feasibility.recommendMultiDayConversion ||
            feasibility.recommendedDays !== 1 ||
            feasibility.overnightNights !== 0 ||
            feasibility.scheduledAttractionCount !==
            input.selectedAttractionIds.length))
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            input.tourMode === "one_day"
              ? "Your selected attractions exceed the one-day tour limits. Please remove attractions or convert to a Multi-Day Tour before submitting."
              : "This itinerary cannot be submitted as a standard customized tour. Please revise your selections or use our general Trip Planning Enquiry form.",
        });
      }

      if (
        input.tourMode === "multi_day" &&
        (feasibility.recommendedDays < 2 ||
          feasibility.overnightNights < 1 ||
          feasibility.recommendedDays > pkg.maxDurationDays)
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Multi-Day Tour enquiries require at least 2 days and 1 overnight stay within the package duration limit.",
        });
      }

      if (
        input.confirmedItineraryFingerprint !== feasibility.itineraryFingerprint
      ) {
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "Your itinerary has changed since confirmation. Please review and reconfirm your tour duration.",
        });
      }

      if (
        customerPricingEnabled &&
        input.acknowledgedPricingFingerprint &&
        input.acknowledgedPricingFingerprint !== pricing.pricingFingerprint
      ) {
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "The indicative pricing estimate has changed. Please review the updated estimate and submit again.",
        });
      }

      let created: typeof schema.localTourEnquiries.$inferSelect | undefined;
      try {
        created = await db.transaction(async (tx) => {
          const [inserted] = await tx
            .insert(schema.localTourEnquiries)
            .values({
              packageId: pkg.id,
              customerName: input.customerName.trim(),
              phone: input.phone.trim(),
              email: input.email?.trim() || null,
              travelDate: input.travelDate,
              returnDate,
              adults: input.adults,
              children: input.children,
              passengerCount: totalPax,
              pickupLocation: `${input.pickupCity.trim()} — ${input.pickupLocation.trim()}`,
              dropLocation: `${input.dropCity.trim()} — ${input.dropLocation.trim()}`,
              travelPace: input.travelPace,
              selectedVehicleId: selectedVehicleHasPricing
                ? (input.vehicleId ?? null)
                : null,
              indicativePricePaise: pricing.completeIndicativeTotalPaise ?? null,
              quotedPricePaise: null,
              isCustomized: true,
              accommodationArrangement:
                feasibility.overnightNights > 0
                  ? input.accommodationArrangement
                  : "not_required",
              preferredHotelId:
                feasibility.overnightNights > 0 &&
                  input.accommodationArrangement === "agency_arranged"
                  ? (input.preferredHotelId ?? null)
                  : null,
              preferredHotelCategory:
                feasibility.overnightNights > 0
                  ? (input.preferredHotelCategory ?? null)
                  : null,
              roomsRequested:
                feasibility.overnightNights > 0 &&
                  input.accommodationArrangement === "agency_arranged"
                  ? (input.roomsRequested ?? 1)
                  : null,
              extraBedsRequested:
                feasibility.overnightNights > 0 &&
                  input.accommodationArrangement === "agency_arranged"
                  ? (input.extraBedsRequested ?? 0)
                  : null,
              selectedAttractionIds: input.selectedAttractionIds,
              mustVisitAttractionIds: input.mustVisitAttractionIds,
              attractionSnapshots,
              recommendedDays: feasibility.recommendedDays,
              recommendedNights: feasibility.overnightNights,
              confirmedItineraryRevision: feasibility.itineraryFingerprint,
              acknowledgedPricingFingerprint: customerPricingEnabled
                ? pricing.pricingFingerprint
                : null,
              pricingCompletenessStatus: pricing.pricingCompletenessStatus,
              customerDurationConfirmed: true,
              customerConfirmedAt: new Date(),
              estimationConfidence: feasibility.estimationConfidence,
              agencyVerificationRequired: feasibility.agencyVerificationRequired,
              customItinerarySnapshot: {
                ...feasibility,
                pickupResolvedLocation: input.pickupResolvedLocation ?? null,
                dropResolvedLocation: input.dropResolvedLocation ?? null,
                travellerBreakdown: {
                  adults: input.adults,
                  children: input.children,
                  childAges: input.childAges,
                  seniorCitizens: input.seniorCitizens,
                },
              } as unknown as Record<string, unknown>,
              customPricingSnapshot: pricing as unknown as Record<
                string,
                unknown
              >,
              idempotencyKey: input.idempotencyKey,
              idempotencyPayloadHash: payloadHash,
              notificationStatus: "pending",
              notificationError: null,
              message:
                [
                  input.message?.trim(),
                  !selectedVehicleHasPricing && vehicleName
                    ? `Preferred vehicle: ${vehicleName} (rate pending quotation)`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" | ") || null,
              status: "new",
            })
            .returning();
          return inserted;
        });
      } catch (err) {
        const pgErr = err as { code?: string; cause?: { code?: string } };
        const code = pgErr?.code ?? pgErr?.cause?.code;
        if (code === "23505") {
          const [raceRow] = await db
            .select()
            .from(schema.localTourEnquiries)
            .where(
              eq(
                schema.localTourEnquiries.idempotencyKey,
                input.idempotencyKey,
              ),
            )
            .limit(1);
          if (raceRow) {
            if (
              raceRow.idempotencyPayloadHash &&
              raceRow.idempotencyPayloadHash !== payloadHash
            ) {
              throw new TRPCError({
                code: "CONFLICT",
                message:
                  "This submission reference was already used with different trip details. Please refresh and submit again.",
              });
            }
            return {
              enquiryId: raceRow.id,
              status: raceRow.status,
              indicativePricePaise: customerPricingEnabled
                ? raceRow.indicativePricePaise
                : null,
              pricingCompletenessStatus: raceRow.pricingCompletenessStatus,
              itineraryFingerprint: raceRow.confirmedItineraryRevision,
              pricingFingerprint: customerPricingEnabled
                ? raceRow.acknowledgedPricingFingerprint
                : null,
              duplicatePrevented: true,
              confirmationMessage:
                "Thank you for planning your trip with Royal Pravas. We have received your customized tour enquiry. Our travel team will verify your itinerary, vehicle availability and accommodation requirements before contacting you with a final quotation.",
              whatsappUrl: buildLocalTourWhatsAppUrl({
                enquiryId: raceRow.id,
                customerName: raceRow.customerName,
                packageTitle: pkg.title,
                travelDate: raceRow.travelDate ?? input.travelDate,
                indicativePricePaise: customerPricingEnabled
                  ? (raceRow.indicativePricePaise ?? 0)
                  : 0,
              }),
            };
          }
        }
        handleLocalTourDbError(err, "Failed to submit customized tour enquiry.");
      }

      if (!created) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to persist customized tour enquiry.",
        });
      }

      const whatsappUrl = buildLocalTourWhatsAppUrl({
        enquiryId: created.id,
        customerName: created.customerName,
        packageTitle: pkg.title,
        travelDate: created.travelDate ?? input.travelDate,
        indicativePricePaise: customerPricingEnabled
          ? (created.indicativePricePaise ?? 0)
          : 0,
      });

      try {
        await notifier.notifyAdminLocalTourEnquiry({
          enquiryId: created.id,
          customerName: created.customerName,
          phone: created.phone,
          email: created.email,
          packageTitle: `${pkg.title} (Customized ${feasibility.recommendedDays}D/${feasibility.overnightNights}N • ${attractionSnapshots.length} stops)`,
          vehicleName: vehicleName ?? "To be confirmed",
          travelDate: created.travelDate ?? input.travelDate,
          returnDate,
          passengerCount: totalPax,
          pickupLocation: `${input.pickupCity.trim()} — ${input.pickupLocation.trim()}`,
          indicativePricePaise: pricing.knownSubtotalPaise,
        });
        await db
          .update(schema.localTourEnquiries)
          .set({ notificationStatus: "sent", notificationError: null })
          .where(eq(schema.localTourEnquiries.id, created.id))
          .catch(() => undefined);
      } catch (notifyErr) {
        const errMsg =
          notifyErr instanceof Error ? notifyErr.message : String(notifyErr);
        console.error("Customized enquiry notification failed safely:", notifyErr);
        await db
          .update(schema.localTourEnquiries)
          .set({
            notificationStatus: "failed",
            notificationError: errMsg.slice(0, 500),
          })
          .where(eq(schema.localTourEnquiries.id, created.id))
          .catch(() => undefined);
      }

      return {
        enquiryId: created.id,
        status: created.status,
        indicativePricePaise: customerPricingEnabled
          ? created.indicativePricePaise
          : null,
        pricingCompletenessStatus: created.pricingCompletenessStatus,
        itineraryFingerprint: feasibility.itineraryFingerprint,
        pricingFingerprint: customerPricingEnabled
          ? pricing.pricingFingerprint
          : null,
        duplicatePrevented: false,
        confirmationMessage:
          "Thank you for planning your trip with Royal Pravas. We have received your customized tour enquiry. Our travel team will verify your itinerary, vehicle availability and accommodation requirements before contacting you with a final quotation.",
        whatsappUrl,
      };
    }),
};

async function evaluateAndPriceCustomPackage(
  db: ReturnType<typeof getDb>,
  input: CalculateCustomPriceInput,
) {
  const dbStartedAt = performance.now();
  const [pkg] = await db
    .select()
    .from(schema.localTourPackages)
    .where(
      and(
        eq(schema.localTourPackages.id, input.packageId),
        eq(schema.localTourPackages.isActive, true),
      ),
    )
    .limit(1);

  if (!pkg) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Local tour package not found or is not published.",
    });
  }
  if (!pkg.isCustomizable) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This package uses a fixed itinerary and cannot be customized.",
    });
  }

  const destinationKey =
    pkg.destinationKey ?? normalizeDestinationKey(pkg.destination);

  const [
    mappings,
    zoneTravelRows,
    intercityRows,
    vehicleRows,
    hotelRows,
    addonRows,
    seasonalRows,
  ] = await Promise.all([
    db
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
      .where(
        and(
          eq(schema.localTourPackageAttractions.packageId, pkg.id),
          eq(schema.localTourAttractions.isActive, true),
        ),
      )
      .orderBy(asc(schema.localTourPackageAttractions.displayOrder)),
    db
      .select()
      .from(schema.localTourZoneTravelTimes)
      .where(eq(schema.localTourZoneTravelTimes.destinationKey, destinationKey)),
    db
      .select()
      .from(schema.localTourIntercityTravelTimes)
      .where(
        eq(schema.localTourIntercityTravelTimes.destinationKey, destinationKey),
      ),
    fetchActivePackageVehicles(db, pkg.id, pkg.isCustomizable),
    db
      .select({
        packageHotel: schema.localTourPackageHotels,
        hotel: schema.localTourHotels,
      })
      .from(schema.localTourPackageHotels)
      .innerJoin(
        schema.localTourHotels,
        eq(schema.localTourPackageHotels.hotelId, schema.localTourHotels.id),
      )
      .where(
        and(
          eq(schema.localTourPackageHotels.packageId, pkg.id),
          eq(schema.localTourHotels.isActive, true),
        ),
      ),
    fetchActivePackageAddons(db, pkg.id),
    db
      .select()
      .from(schema.localTourSeasonalPricing)
      .where(
        and(
          eq(schema.localTourSeasonalPricing.packageId, pkg.id),
          eq(schema.localTourSeasonalPricing.isActive, true),
        ),
      ),
  ]);

  const dbLoadMs = Math.round((performance.now() - dbStartedAt) * 100) / 100;

  const mappingByAttrId = new Map(
    mappings.map((m) => [m.attraction.id, m]),
  );
  const selectedSet = new Set(input.selectedAttractionIds);
  for (const id of input.selectedAttractionIds) {
    if (!mappingByAttrId.has(id)) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Selected attraction #${id} is inactive or not available for this package.`,
      });
    }
  }
  for (const m of mappings) {
    if (
      m.mapping.selectionRules?.mustIncludeByDefault &&
      !selectedSet.has(m.attraction.id)
    ) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `"${m.attraction.name}" is a mandatory attraction for this package.`,
      });
    }
  }

  const totalPax = input.adults + input.children + input.seniorCitizens;
  let selectedVehicle: (typeof vehicleRows)[number] | null = null;
  if (input.vehicleId) {
    selectedVehicle =
      vehicleRows.find((v) => v.vehicleId === input.vehicleId) ?? null;
    if (!selectedVehicle) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Selected vehicle is not active or not assigned to this package.",
      });
    }
    if (totalPax > selectedVehicle.passengerCapacity) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Selected vehicle (${selectedVehicle.name}) has a passenger capacity of ${selectedVehicle.passengerCapacity}, which is insufficient for ${totalPax} guests.`,
      });
    }
  }

  let selectedHotel: (typeof hotelRows)[number] | null = null;
  if (input.preferredHotelId) {
    selectedHotel =
      hotelRows.find((h) => h.hotel.id === input.preferredHotelId) ?? null;
    if (!selectedHotel) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Selected hotel is not active or not assigned to this package.",
      });
    }
    const rooms = Math.max(1, input.roomsRequested ?? 1);
    const maxCap =
      rooms * selectedHotel.packageHotel.maxOccupancyPerRoom +
      (input.extraBedsRequested ?? 0);
    if (totalPax > maxCap) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Requested rooms/beds can accommodate up to ${maxCap} guests, but ${totalPax} guests are selected.`,
      });
    }
  }

  const addonMap = new Map(addonRows.map((a) => [a.id, a]));
  const resolvedAddons = input.selectedAddons.map((sel) => {
    const found = addonMap.get(sel.addonId);
    if (!found) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Selected add-on #${sel.addonId} is invalid or unavailable.`,
      });
    }
    return {
      addonId: found.id,
      name: found.name,
      pricePaise: found.pricePaise,
      pricingType: found.pricingType,
      quantity: sel.quantity,
    };
  });

  const preferredZone =
    input.preferredHotelZone?.trim() ||
    selectedHotel?.hotel.location?.trim() ||
    hotelRows[0]?.hotel.location?.trim() ||
    null;

  const resolvedPolicy = mergeWithDefaultPlanningPolicy(pkg.planningPolicy);

  const dynamicEndpointRoutes: ResolvedEndpointRouteInput[] = [];
  const dynamicAttractionRoutes: FeasibilityAttractionTravelInput[] = [];
  if (
    isLocalTourDynamicRoutingEnabled() &&
    resolvedPolicy.dynamicRoutingEnabled &&
    isRoutingProviderConfigured()
  ) {
    try {
      const routingProvider = createRoutingProvider();
      const selectedWithCoords = input.selectedAttractionIds
        .map((id) => mappingByAttrId.get(id)?.attraction)
        .filter((a): a is NonNullable<typeof a> => {
          if (!a) return false;
          const lat = a.roadAccessLatitude ?? a.latitude;
          const lon = a.roadAccessLongitude ?? a.longitude;
          return lat != null && lon != null;
        });

      if (selectedWithCoords.length > 0) {
        const attrEndpoints = selectedWithCoords.map((a) => ({
          attr: a,
          point: {
            label: a.roadAccessLabel ?? a.name,
            latitude: Number(a.roadAccessLatitude ?? a.latitude),
            longitude: Number(a.roadAccessLongitude ?? a.longitude),
            stopGroupKey: a.sameStopGroupKey ?? null,
          },
        }));

        const hasHotel =
          selectedHotel?.hotel.latitude != null &&
          selectedHotel?.hotel.longitude != null;

        const matrixNodes: Array<{
          kind: "pickup" | "drop" | "hotel" | "attraction";
          attractionId?: number;
          point: {
            label: string;
            latitude: number;
            longitude: number;
            stopGroupKey?: string | null;
          };
        }> = [];

        if (hasConfirmedCoordinates(input.pickupResolvedLocation)) {
          const pickupLoc = input.pickupResolvedLocation;
          matrixNodes.push({
            kind: "pickup",
            point: {
              label: input.pickupLocation,
              latitude: pickupLoc.latitude,
              longitude: pickupLoc.longitude,
            },
          });
        }
        if (hasConfirmedCoordinates(input.dropResolvedLocation)) {
          const dropLoc = input.dropResolvedLocation;
          matrixNodes.push({
            kind: "drop",
            point: {
              label: input.dropLocation,
              latitude: dropLoc.latitude,
              longitude: dropLoc.longitude,
            },
          });
        }
        if (hasHotel && selectedHotel) {
          matrixNodes.push({
            kind: "hotel",
            point: {
              label: selectedHotel.hotel.name,
              latitude: Number(selectedHotel.hotel.latitude),
              longitude: Number(selectedHotel.hotel.longitude),
            },
          });
        }
        for (const item of attrEndpoints) {
          matrixNodes.push({
            kind: "attraction",
            attractionId: item.attr.id,
            point: item.point,
          });
        }

        // 1. Check PostgreSQL shared route cache for non-personal attraction-to-attraction pairs
        const attrPairKeyMap = new Map<
          string,
          {
            fromId: number;
            toId: number;
            fromPt: (typeof attrEndpoints)[number]["point"];
            toPt: (typeof attrEndpoints)[number]["point"];
          }
        >();
        for (const fromItem of attrEndpoints) {
          for (const toItem of attrEndpoints) {
            if (fromItem.attr.id === toItem.attr.id) continue;
            const coordVer = `${fromItem.attr.updatedAt.getTime()}_${toItem.attr.updatedAt.getTime()}`;
            const ck = buildRouteCacheKey({
              provider: "ors",
              profile: "driving-car",
              origin: fromItem.point,
              destination: toItem.point,
              coordinateVersion: coordVer,
            });
            attrPairKeyMap.set(ck, {
              fromId: fromItem.attr.id,
              toId: toItem.attr.id,
              fromPt: fromItem.point,
              toPt: toItem.point,
            });
          }
        }

        const sharedHits = await getSharedAttractionRouteCache(db, [
          ...attrPairKeyMap.keys(),
        ]);
        const uncachedAttrIds = new Set<number>();
        for (const [ck, pair] of attrPairKeyMap.entries()) {
          const hit = sharedHits.get(ck);
          if (hit && hit.status === "ok" && hit.durationSeconds != null) {
            dynamicAttractionRoutes.push({
              fromAttractionId: pair.fromId,
              toAttractionId: pair.toId,
              estimatedMinutes: Math.max(
                1,
                Math.round(hit.durationSeconds / 60),
              ),
              estimatedDistanceKm:
                hit.distanceMetres != null
                  ? Math.round((hit.distanceMetres / 1000) * 10) / 10
                  : null,
              estimateSource: "cached_route",
              verificationStatus: "approximate",
            });
          } else {
            uncachedAttrIds.add(pair.fromId);
            uncachedAttrIds.add(pair.toId);
          }
        }

        const needsCustomerEndpoints =
          hasConfirmedCoordinates(input.pickupResolvedLocation) ||
          hasConfirmedCoordinates(input.dropResolvedLocation) ||
          hasHotel;

        if (needsCustomerEndpoints || uncachedAttrIds.size > 0) {
          const matrix = await routingProvider.getMatrix({
            origins: matrixNodes.map((n) => n.point),
            destinations: matrixNodes.map((n) => n.point),
            profile: "driving-car",
          });

          const toMins = (durSec: number | null, status: string) =>
            status === "same_location"
              ? 0
              : durSec != null
                ? Math.max(1, Math.round(durSec / 60))
                : null;
          const toKm = (distM: number | null) =>
            distM != null ? Math.round((distM / 1000) * 10) / 10 : null;

          const newSharedEntries: Array<{
            cacheKey: string;
            provider: string;
            profile: string;
            distanceMetres: number | null;
            durationSeconds: number | null;
            status: string;
          }> = [];

          for (let r = 0; r < matrixNodes.length; r++) {
            const fromNode = matrixNodes[r]!;
            for (let c = 0; c < matrixNodes.length; c++) {
              if (r === c) continue;
              const toNode = matrixNodes[c]!;
              const cell = matrix.entries[r]?.[c];
              if (
                !cell ||
                cell.status === "unreachable" ||
                cell.status === "unavailable"
              ) {
                continue;
              }
              const mins = toMins(cell.durationSeconds, cell.status);
              const distKm = toKm(cell.distanceMetres);

              if (
                fromNode.kind === "pickup" &&
                toNode.kind === "attraction" &&
                toNode.attractionId
              ) {
                dynamicEndpointRoutes.push({
                  direction: "pickup_to_attraction",
                  attractionId: toNode.attractionId,
                  durationMinutes: mins,
                  distanceKm: distKm,
                  estimateSource: "provider_routing",
                  status: cell.status,
                  verificationRequired: cell.verificationRequired,
                  notes: cell.notes ?? null,
                });
              } else if (
                fromNode.kind === "attraction" &&
                fromNode.attractionId &&
                toNode.kind === "drop"
              ) {
                dynamicEndpointRoutes.push({
                  direction: "attraction_to_drop",
                  attractionId: fromNode.attractionId,
                  durationMinutes: mins,
                  distanceKm: distKm,
                  estimateSource: "provider_routing",
                  status: cell.status,
                  verificationRequired: cell.verificationRequired,
                  notes: cell.notes ?? null,
                });
              } else if (
                fromNode.kind === "hotel" &&
                toNode.kind === "attraction" &&
                toNode.attractionId
              ) {
                dynamicEndpointRoutes.push({
                  direction: "hotel_to_attraction",
                  attractionId: toNode.attractionId,
                  durationMinutes: mins,
                  distanceKm: distKm,
                  estimateSource: "provider_routing",
                  status: cell.status,
                  verificationRequired: cell.verificationRequired,
                  notes: cell.notes ?? null,
                });
              } else if (
                fromNode.kind === "attraction" &&
                fromNode.attractionId &&
                toNode.kind === "hotel"
              ) {
                dynamicEndpointRoutes.push({
                  direction: "attraction_to_hotel",
                  attractionId: fromNode.attractionId,
                  durationMinutes: mins,
                  distanceKm: distKm,
                  estimateSource: "provider_routing",
                  status: cell.status,
                  verificationRequired: cell.verificationRequired,
                  notes: cell.notes ?? null,
                });
              } else if (
                fromNode.kind === "attraction" &&
                toNode.kind === "attraction" &&
                fromNode.attractionId &&
                toNode.attractionId &&
                mins !== null &&
                (uncachedAttrIds.has(fromNode.attractionId) ||
                  uncachedAttrIds.has(toNode.attractionId))
              ) {
                dynamicAttractionRoutes.push({
                  fromAttractionId: fromNode.attractionId,
                  toAttractionId: toNode.attractionId,
                  estimatedMinutes: mins,
                  estimatedDistanceKm: distKm,
                  estimateSource: "cached_route",
                  verificationStatus: "approximate",
                });
                const fromAttrObj = mappingByAttrId.get(fromNode.attractionId)?.attraction;
                const toAttrObj = mappingByAttrId.get(toNode.attractionId)?.attraction;
                if (fromAttrObj && toAttrObj) {
                  newSharedEntries.push({
                    cacheKey: buildRouteCacheKey({
                      provider: "ors",
                      profile: "driving-car",
                      origin: fromNode.point,
                      destination: toNode.point,
                      coordinateVersion: `${fromAttrObj.updatedAt.getTime()}_${toAttrObj.updatedAt.getTime()}`,
                    }),
                    provider: "ors",
                    profile: "driving-car",
                    distanceMetres: cell.distanceMetres,
                    durationSeconds: cell.durationSeconds,
                    status: cell.status,
                  });
                }
              }
            }
          }

          if (newSharedEntries.length > 0) {
            await setSharedAttractionRouteCache(db, newSharedEntries);
          }
        }
      }
    } catch (err) {
      console.warn(
        "[LOCAL_TOUR_ROUTING_FALLBACK]",
        err instanceof Error ? err.message : "Dynamic matrix lookup failed",
      );
      // Gracefully fall back to DB/coordinate/pending-verification estimates
    }
  }

  const fullEval = evaluateLocalTourFeasibility({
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
        (attraction.transportMode as "road" | "ferry_or_non_road") ?? "road",
      isActive: attraction.isActive,
      revisionToken: attraction.updatedAt.toISOString(),
    })),
    travelDate: input.travelDate,
    preferredPickupTime: input.preferredPickupTime,
    pickupCity: input.pickupCity,
    pickupLocation: input.pickupLocation,
    pickupResolvedLocation: input.pickupResolvedLocation ?? null,
    dropCity: input.dropCity,
    dropLocation: input.dropLocation,
    dropResolvedLocation: input.dropResolvedLocation ?? null,
    resolvedEndpointRoutes: dynamicEndpointRoutes,
    dynamicAttractionRoutes,
    adults: input.adults,
    children: input.children,
    childAges: input.childAges,
    seniorCitizens: input.seniorCitizens,
    travelPace: input.travelPace,
    preferOvernightStay: input.preferOvernightStay,
    tourMode: input.tourMode,
    planningPolicy: resolvedPolicy,
    zoneTravelTimes: zoneTravelRows.map((z) => ({
      fromZoneKey: z.fromZoneKey,
      toZoneKey: z.toZoneKey,
      estimatedMinutes: z.estimatedMinutes,
      estimatedDistanceKm:
        z.estimatedDistanceKm != null ? Number(z.estimatedDistanceKm) : null,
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
        ic.estimatedDistanceKm != null ? Number(ic.estimatedDistanceKm) : null,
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
    hotelLocation: preferredZone
      ? {
        name: selectedHotel?.hotel.name ?? hotelRows[0]?.hotel.name ?? null,
        zone: preferredZone,
        zoneKey: normalizeZoneKey(preferredZone),
        latitude:
          selectedHotel?.hotel.latitude != null
            ? Number(selectedHotel.hotel.latitude)
            : null,
        longitude:
          selectedHotel?.hotel.longitude != null
            ? Number(selectedHotel.hotel.longitude)
            : null,
      }
      : null,
  });

  const feasibility: PublicFeasibilityResult = {
    engineVersion: fullEval.engineVersion,
    packageId: pkg.id,
    maxDurationDays: pkg.maxDurationDays,
    feasibilityStatus: fullEval.feasibilityStatus,
    recommendedDays: fullEval.recommendedDays,
    overnightNights: fullEval.overnightNights,
    selectedAttractionCount: fullEval.selectedAttractionCount,
    scheduledAttractionCount: fullEval.scheduledAttractionCount,
    unscheduledAttractions: fullEval.unscheduledAttractions,
    totalVisitMinutes: fullEval.totalVisitMinutes,
    totalTravelMinutes: fullEval.totalTravelMinutes,
    totalBreakMinutes: fullEval.totalBreakMinutes,
    totalCustomerDurationMinutes: fullEval.totalCustomerDurationMinutes,
    estimationConfidence: fullEval.estimationConfidence,
    agencyVerificationRequired: fullEval.agencyVerificationRequired,
    reasonsForAdditionalDays: fullEval.reasonsForAdditionalDays,
    warnings: fullEval.warnings.filter(
      (w) => !w.message.toLowerCase().includes("driver duty"),
    ),
    travelPace: input.travelPace,
    proposedDays: fullEval.proposedDays.map((d) => ({
      dayNumber: d.dayNumber,
      date: d.date,
      title: d.title,
      startTime: d.startTime,
      endTime: d.endTime,
      attractionIds: d.attractionIds,
      attractionCount: d.attractionCount,
      blocks: d.blocks.map((b) => ({
        order: b.order,
        category: b.category,
        title: b.title,
        startTime: b.startTime,
        endTime: b.endTime,
        durationMinutes: b.durationMinutes,
        attractionId: b.attractionId,
        fromZone: b.fromZone,
        toZone: b.toZone,
        travelEstimateMissing: b.travelEstimateMissing,
        travelEstimateSource: b.travelEstimateSource ?? null,
        estimatedDistanceKm: b.estimatedDistanceKm ?? null,
        timingProvisional: b.timingProvisional ?? b.travelEstimateMissing,
        isIndicative: true,
        notes: b.notes,
      })),
      visitMinutes: d.visitMinutes,
      travelMinutes: d.travelMinutes,
      breakMinutes: d.breakMinutes,
      customerDurationMinutes: d.customerDurationMinutes,
      overnightStayRequired: d.overnightStayRequired,
      overnightZone: d.overnightZone,
      warnings: d.warnings,
    })),
    itineraryFingerprint: fullEval.itineraryFingerprint,
    accommodationPreview:
      fullEval.overnightNights > 0
        ? {
          requiredNights: fullEval.overnightNights,
          hotelZoneAssumption:
            preferredZone ?? "Provisional Central Zone (Hotel TBD)",
          isProvisionalHotelZone: !preferredZone,
          availabilityMessage:
            "Hotel availability and final room rates will be confirmed by Royal Pravas after enquiry review.",
        }
        : null,
    removalSuggestions: [],
    canRetainOneDayByRemovingOptional: false,
    oneDayRetainExplanation: null,
    timings: {
      dbLoadMs,
      engineMs: fullEval.executionTimeMs,
      totalMs: dbLoadMs + fullEval.executionTimeMs,
    },
  };

  const staleItinerary = Boolean(
    input.confirmedItineraryFingerprint &&
    input.confirmedItineraryFingerprint !== feasibility.itineraryFingerprint,
  );

  // Sum known monument entry fees
  let entryFeeSum = 0;
  let hasKnownEntryFee = false;
  for (const id of input.selectedAttractionIds) {
    const attr = mappingByAttrId.get(id)?.attraction;
    if (attr?.indicativeEntryFeePaise != null && attr.indicativeEntryFeePaise > 0) {
      entryFeeSum += attr.indicativeEntryFeePaise * totalPax;
      hasKnownEntryFee = true;
    }
  }

  // Sum road distance if intercity + zone distances are available
  const icMatch = intercityRows.find(
    (ic) =>
      ic.originCityKey === normalizeDestinationKey(input.pickupCity) &&
      ic.destinationKey === destinationKey,
  );
  const estimatedRoadDistanceKm =
    icMatch?.estimatedDistanceKm != null
      ? Number(icMatch.estimatedDistanceKm) * 2
      : pkg.totalDistanceKm ?? null;

  const pricing = computeCustomItineraryPricing({
    feasibility,
    staleItinerary,
    travelDate: input.travelDate,
    adults: input.adults,
    children: input.children,
    seniorCitizens: input.seniorCitizens,
    vehicle:
      selectedVehicle && selectedVehicle.pricingId > 0
        ? {
          vehicleId: selectedVehicle.vehicleId,
          name: selectedVehicle.name,
          passengerCapacity: selectedVehicle.passengerCapacity,
          pricingModel:
            (selectedVehicle.pricingModel as VehiclePricingModel) ??
            "fixed_package",
          basePricePaise: selectedVehicle.basePricePaise,
          fixedDurationRates: selectedVehicle.fixedDurationRates ?? null,
          includedKm: selectedVehicle.includedKm,
          extraKmRatePaise: selectedVehicle.extraKmRatePaise,
          driverAllowancePaise: selectedVehicle.driverAllowancePaise,
          overnightVehicleChargePaise:
            selectedVehicle.overnightVehicleChargePaise,
          driverOvernightAllowancePaise:
            selectedVehicle.driverOvernightAllowancePaise,
          minimumChargePaise: selectedVehicle.minimumChargePaise,
          parkingChargesPaise: selectedVehicle.parkingChargesPaise,
          tollChargesPaise: selectedVehicle.tollChargesPaise,
          additionalChargesPaise: selectedVehicle.additionalChargesPaise,
          includedChargeLabels: selectedVehicle.includedChargeLabels ?? [],
          excludedChargeLabels: selectedVehicle.excludedChargeLabels ?? [],
          seasonalPricingApplicable:
            selectedVehicle.seasonalPricingApplicable,
        }
        : null,
    estimatedRoadDistanceKm,
    distanceIsApproximate: icMatch == null && pkg.totalDistanceKm == null,
    accommodationArrangement:
      feasibility.overnightNights > 0
        ? input.accommodationArrangement
        : "not_required",
    preferredHotel: selectedHotel
      ? {
        hotelId: selectedHotel.hotel.id,
        name: selectedHotel.hotel.name,
        roomCategory: selectedHotel.packageHotel.roomCategory ?? null,
        perRoomPerNightPaise:
          selectedHotel.packageHotel.perRoomPerNightPaise ?? null,
        maxOccupancyPerRoom:
          selectedHotel.packageHotel.maxOccupancyPerRoom,
        extraBedChargePaise:
          selectedHotel.packageHotel.extraBedChargePaise ?? null,
        mealPlan: selectedHotel.packageHotel.mealPlan ?? null,
        mealPlanChargePerPersonPaise:
          selectedHotel.packageHotel.mealPlanChargePerPersonPaise ?? null,
        pricingAvailabilityStatus: selectedHotel.packageHotel
          .pricingAvailabilityStatus as
          | "configured"
          | "pending_quotation"
          | "unavailable",
      }
      : null,
    preferredHotelCategory: input.preferredHotelCategory ?? null,
    roomsRequested: input.roomsRequested ?? null,
    extraBedsRequested: input.extraBedsRequested ?? 0,
    addons: resolvedAddons,
    entryFeeEstimatePaise: hasKnownEntryFee ? entryFeeSum : null,
    seasonalRules: seasonalRows.map((r) => ({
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
    })),
    timings: { dbLoadMs },
  });

  const mustSet = new Set(input.mustVisitAttractionIds);
  const attractionSnapshots = input.selectedAttractionIds.map((id) => {
    const m = mappingByAttrId.get(id)!;
    return {
      attractionId: m.attraction.id,
      name: m.attraction.name,
      destination: m.attraction.destination,
      zone: m.attraction.zone,
      estimatedVisitMinutes:
        m.mapping.visitDurationOverrideMinutes ??
        m.attraction.estimatedVisitMinutes,
      isMustVisit: mustSet.has(id),
      indicativeEntryFeePaise: m.attraction.indicativeEntryFeePaise ?? null,
    };
  });

  const returnDate =
    feasibility.proposedDays[feasibility.proposedDays.length - 1]?.date ??
    input.travelDate;

  return {
    pkg,
    feasibility,
    pricing,
    attractionSnapshots,
    vehicleName: selectedVehicle?.name ?? null,
    selectedVehicleHasPricing: Boolean(
      selectedVehicle && selectedVehicle.pricingId > 0,
    ),
    totalPax,
    returnDate,
  };
}
