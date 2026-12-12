import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import * as schema from "../../../db/schema.js";
import { publicQuery } from "../../middleware.js";
import { getDb } from "../../queries/connection.js";
import {
  buildLocalTourWhatsAppUrl,
  notifier,
} from "../../lib/notifier.js";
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

      return {
        ...pkg,
        itineraryDays: days.map((day) => ({
          ...day,
          items: itemsByDay.get(day.id) ?? [],
        })),
        hotels: packageHotels,
        addons,
        vehicles,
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
};
