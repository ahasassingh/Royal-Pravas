import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import * as schema from "../../../db/schema.js";
import { publicQuery } from "../../middleware.js";
import { getDb } from "../../queries/connection.js";
import {
  buildLocalTourWhatsAppUrl,
  notifier,
} from "../../lib/notifier.js";
import {
  checkPublicFeasibilityRateLimit,
  extractPublicClientKey,
} from "../../lib/public-rate-limit.js";
import { evaluateLocalTourFeasibility } from "../../lib/local-tour-scheduler/index.js";
import {
  evaluateCustomItineraryInputSchema,
  mergeWithDefaultPlanningPolicy,
  normalizeDestinationKey,
  normalizeZoneKey,
  type PublicFeasibilityResult,
  type PublicPackageAttractionItem,
  type PublicRemovalSuggestion,
} from "../../../contracts/local-tour-customizer.js";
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
) {
  return db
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
    .select({ id: schema.localTourPackages.id })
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

      return {
        items,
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
        fetchActivePackageVehicles(db, pkg.id),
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
      }

      return {
        ...pkg,
        itineraryDays: days.map((day) => ({
          ...day,
          items: itemsByDay.get(day.id) ?? [],
        })),
        hotels: packageHotels,
        addons,
        vehicles,
        customizableAttractions,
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
      await requireActivePackage(db, input.packageId);
      return fetchActivePackageVehicles(db, input.packageId);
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
      const totalStartedAt = performance.now();
      const clientKey = extractPublicClientKey(ctx.req);
      const rl = checkPublicFeasibilityRateLimit(clientKey);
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
        isActive: attraction.isActive,
        revisionToken: attraction.updatedAt.toISOString(),
      }));

      const resolvedPolicy = mergeWithDefaultPlanningPolicy(pkg.planningPolicy);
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
        dropCity: input.dropCity,
        dropLocation: input.dropLocation,
        adults: input.adults,
        children: input.children,
        seniorCitizens: input.seniorCitizens,
        travelPace: input.travelPace,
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

      if (fullEval.recommendedDays > 1) {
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
            if (candidateEval.recommendedDays < fullEval.recommendedDays) {
              if (candidateEval.recommendedDays === 1) {
                canRetainOneDayByRemovingOptional = true;
              }
              removalSuggestions.push({
                attractionId: candidateId,
                name: m?.attraction.name ?? `Attraction #${candidateId}`,
                estimatedVisitMinutes: visitMins,
                resultingDays: candidateEval.recommendedDays,
                summary: `Removing "${m?.attraction.name ?? "this stop"}" (~${visitMins} mins) reduces the trip to ${candidateEval.recommendedDays} day(s).`,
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
};
