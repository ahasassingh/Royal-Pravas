import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { getDb } from "../server/queries/connection.js";
import * as schema from "./schema.js";
import {
  MUMBAI_PILOT_ATTRACTIONS_DRAFT,
  MUMBAI_PILOT_INTERCITY_DRAFT,
  MUMBAI_PILOT_ZONE_TRAVEL_DRAFT,
} from "./mumbai-pilot-draft.js";

const PILOT_PACKAGE_SLUG = "pune-to-mumbai-darshan-custom-pilot";
const DEFAULT_SELECTED_NAMES = new Set([
  "Gateway of India",
  "Marine Drive",
  "Siddhivinayak Temple",
  "Haji Ali Dargah",
  "Bandra-Worli Sea Link",
]);

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export async function runMumbaiPilotImport(options?: { dryRun?: boolean }) {
  const dryRun = options?.dryRun ?? process.argv.includes("--dry-run");
  const db = getDb();

  const summary = {
    dryRun,
    attractions: { created: 0, updated: 0 },
    zoneTravelTimes: { created: 0, updated: 0 },
    intercityTravelTimes: { created: 0, updated: 0 },
    pilotPackage: {
      slug: PILOT_PACKAGE_SLUG,
      action: "unchanged" as "created" | "updated" | "unchanged",
      isActive: false,
      isCustomizable: true,
      id: null as number | null,
    },
    packageAttractions: { linked: 0, updated: 0, defaultSelectedCount: 0 },
    existingActiveVehiclesCount: 0,
    existingFixedMumbaiPackagePresent: false,
  };

  const [existingFixed] = await db
    .select({ id: schema.localTourPackages.id, isActive: schema.localTourPackages.isActive })
    .from(schema.localTourPackages)
    .where(eq(schema.localTourPackages.slug, "pune-to-mumbai-darshan"))
    .limit(1);
  summary.existingFixedMumbaiPackagePresent = Boolean(existingFixed);

  const activeVehicles = await db
    .select({ id: schema.localTourVehicles.id, name: schema.localTourVehicles.name })
    .from(schema.localTourVehicles)
    .where(eq(schema.localTourVehicles.isActive, true));
  summary.existingActiveVehiclesCount = activeVehicles.length;

  // 1. Attractions
  const attractionIdByName = new Map<string, number>();
  for (const draft of MUMBAI_PILOT_ATTRACTIONS_DRAFT) {
    const zoneKey = normalizeKey(draft.zone);
    const [existing] = await db
      .select({ id: schema.localTourAttractions.id })
      .from(schema.localTourAttractions)
      .where(
        and(
          eq(schema.localTourAttractions.destinationKey, draft.destinationKey),
          eq(schema.localTourAttractions.name, draft.name),
        ),
      )
      .limit(1);

    if (dryRun) {
      if (existing) {
        summary.attractions.updated += 1;
        attractionIdByName.set(draft.name, existing.id);
      } else {
        summary.attractions.created += 1;
      }
      continue;
    }

    if (existing) {
      await db
        .update(schema.localTourAttractions)
        .set({
          destination: draft.destination,
          shortDescription: draft.shortDescription,
          zone: draft.zone,
          zoneKey,
          estimatedVisitMinutes: draft.estimatedVisitMinutes,
          openingHoursMode: draft.openingHoursMode,
          openingTime: draft.openingTime,
          closingTime: draft.closingTime,
          weeklyClosureDays: draft.weeklyClosureDays,
          recommendedVisitTime: draft.recommendedVisitTime,
          walkingIntensity: draft.walkingIntensity,
          accessibilityInfo: draft.accessibilityInfo,
          transportMode: draft.transportMode,
          isActive: true,
        })
        .where(eq(schema.localTourAttractions.id, existing.id));
      summary.attractions.updated += 1;
      attractionIdByName.set(draft.name, existing.id);
    } else {
      const [inserted] = await db
        .insert(schema.localTourAttractions)
        .values({
          destination: draft.destination,
          destinationKey: draft.destinationKey,
          name: draft.name,
          shortDescription: draft.shortDescription,
          images: [],
          zone: draft.zone,
          zoneKey,
          estimatedVisitMinutes: draft.estimatedVisitMinutes,
          openingHoursMode: draft.openingHoursMode,
          openingTime: draft.openingTime,
          closingTime: draft.closingTime,
          weeklyClosureDays: draft.weeklyClosureDays,
          indicativeEntryFeePaise: null,
          category: "sightseeing",
          accessibilityInfo: draft.accessibilityInfo,
          walkingIntensity: draft.walkingIntensity,
          recommendedVisitTime: draft.recommendedVisitTime,
          transportMode: draft.transportMode,
          isActive: true,
        })
        .returning({ id: schema.localTourAttractions.id });
      summary.attractions.created += 1;
      attractionIdByName.set(draft.name, inserted.id);
    }
  }

  // 2. Zone travel times
  for (const row of MUMBAI_PILOT_ZONE_TRAVEL_DRAFT) {
    const fromZoneKey = normalizeKey(row.fromZone);
    const toZoneKey = normalizeKey(row.toZone);
    const [existing] = await db
      .select({ id: schema.localTourZoneTravelTimes.id })
      .from(schema.localTourZoneTravelTimes)
      .where(
        and(
          eq(schema.localTourZoneTravelTimes.destinationKey, "mumbai"),
          eq(schema.localTourZoneTravelTimes.fromZoneKey, fromZoneKey),
          eq(schema.localTourZoneTravelTimes.toZoneKey, toZoneKey),
        ),
      )
      .limit(1);

    if (dryRun) {
      if (existing) summary.zoneTravelTimes.updated += 1;
      else summary.zoneTravelTimes.created += 1;
      continue;
    }

    if (existing) {
      await db
        .update(schema.localTourZoneTravelTimes)
        .set({
          estimatedMinutes: row.estimatedMinutes,
          verificationStatus: row.verificationStatus,
        })
        .where(eq(schema.localTourZoneTravelTimes.id, existing.id));
      summary.zoneTravelTimes.updated += 1;
    } else {
      await db.insert(schema.localTourZoneTravelTimes).values({
        destination: "Mumbai",
        destinationKey: "mumbai",
        fromZone: row.fromZone,
        fromZoneKey,
        toZone: row.toZone,
        toZoneKey,
        estimatedMinutes: row.estimatedMinutes,
        estimateSource: "admin_configured",
        verificationStatus: row.verificationStatus,
        notes: "Pilot draft estimate — verify before publishing.",
      });
      summary.zoneTravelTimes.created += 1;
    }
  }

  // 3. Intercity travel times
  for (const row of MUMBAI_PILOT_INTERCITY_DRAFT) {
    const originCityKey = normalizeKey(row.originCity);
    const destinationKey = normalizeKey(row.destination);
    const destinationEntryZoneKey = row.destinationEntryZone
      ? normalizeKey(row.destinationEntryZone)
      : "";
    const [existing] = await db
      .select({ id: schema.localTourIntercityTravelTimes.id })
      .from(schema.localTourIntercityTravelTimes)
      .where(
        and(
          eq(schema.localTourIntercityTravelTimes.originCityKey, originCityKey),
          eq(schema.localTourIntercityTravelTimes.destinationKey, destinationKey),
          eq(
            schema.localTourIntercityTravelTimes.destinationEntryZoneKey,
            destinationEntryZoneKey,
          ),
        ),
      )
      .limit(1);

    if (dryRun) {
      if (existing) summary.intercityTravelTimes.updated += 1;
      else summary.intercityTravelTimes.created += 1;
      continue;
    }

    if (existing) {
      await db
        .update(schema.localTourIntercityTravelTimes)
        .set({
          estimatedMinutes: row.estimatedMinutes,
          estimatedDistanceKm: String(row.estimatedDistanceKm),
          verificationStatus: row.verificationStatus,
        })
        .where(eq(schema.localTourIntercityTravelTimes.id, existing.id));
      summary.intercityTravelTimes.updated += 1;
    } else {
      await db.insert(schema.localTourIntercityTravelTimes).values({
        originCity: row.originCity,
        originCityKey,
        destination: row.destination,
        destinationKey,
        destinationEntryZone: row.destinationEntryZone,
        destinationEntryZoneKey,
        estimatedMinutes: row.estimatedMinutes,
        estimatedDistanceKm: String(row.estimatedDistanceKm),
        estimateSource: "admin_configured",
        verificationStatus: row.verificationStatus,
        notes: "Pilot draft intercity estimate — verify before publishing.",
      });
      summary.intercityTravelTimes.created += 1;
    }
  }

  // 4. Separate unpublished customizable Mumbai pilot package (NEVER auto-published)
  const [existingPilotPkg] = await db
    .select({ id: schema.localTourPackages.id })
    .from(schema.localTourPackages)
    .where(eq(schema.localTourPackages.slug, PILOT_PACKAGE_SLUG))
    .limit(1);

  let pilotPackageId = existingPilotPkg?.id ?? null;

  if (dryRun) {
    summary.pilotPackage.action = existingPilotPkg ? "updated" : "created";
    summary.pilotPackage.id = pilotPackageId;
    summary.packageAttractions.linked = MUMBAI_PILOT_ATTRACTIONS_DRAFT.length;
    summary.packageAttractions.defaultSelectedCount = DEFAULT_SELECTED_NAMES.size;
    return summary;
  }

  if (existingPilotPkg) {
    await db
      .update(schema.localTourPackages)
      .set({
        title: "Pune to Mumbai Darshan (Customizable Pilot)",
        departureCity: "Pune",
        destination: "Mumbai",
        destinationKey: "mumbai",
        isCustomizable: true,
        isActive: false, // Keep unpublished until admin signs off
        maxDurationDays: 3,
      })
      .where(eq(schema.localTourPackages.id, existingPilotPkg.id));
    summary.pilotPackage.action = "updated";
  } else {
    const [insertedPkg] = await db
      .insert(schema.localTourPackages)
      .values({
        title: "Pune to Mumbai Darshan (Customizable Pilot)",
        slug: PILOT_PACKAGE_SLUG,
        departureCity: "Pune",
        destination: "Mumbai",
        destinationKey: "mumbai",
        shortDescription:
          "Build your own Pune to Mumbai sightseeing itinerary with automatic day-wise comfort planning (Draft Pilot).",
        description:
          "Customizable pilot package allowing travellers from Pune to select Mumbai attractions. Multi-day overnight stays and vehicle options are calculated automatically. Supplier pricing and final confirmation remain agency-verified.",
        durationDays: 1,
        durationNights: 0,
        totalDistanceKm: 350,
        inclusions: [
          "Private AC vehicle for selected route",
          "Driver allowance & standard toll/parking",
        ],
        exclusions: [
          "Monument & ferry entry tickets",
          "Meals, personal expenses & tips",
        ],
        importantInformation:
          "Pilot draft awaiting administrator verification of attraction timings, licensed images, and supplier pricing.",
        cancellationPolicy:
          "Standard Royal Pravas cancellation policy applies upon final booking confirmation.",
        isCustomizable: true,
        maxDurationDays: 3,
        isActive: false, // NEVER auto-publish
      })
      .returning({ id: schema.localTourPackages.id });
    pilotPackageId = insertedPkg.id;
    summary.pilotPackage.action = "created";
  }
  summary.pilotPackage.id = pilotPackageId;

  // 5. Link attractions to the pilot package
  if (pilotPackageId) {
    for (let idx = 0; idx < MUMBAI_PILOT_ATTRACTIONS_DRAFT.length; idx++) {
      const draft = MUMBAI_PILOT_ATTRACTIONS_DRAFT[idx];
      const attractionId = attractionIdByName.get(draft.name);
      if (!attractionId) continue;

      const isDefaultSelected = DEFAULT_SELECTED_NAMES.has(draft.name);
      if (isDefaultSelected) {
        summary.packageAttractions.defaultSelectedCount += 1;
      }

      const [existingLink] = await db
        .select({ id: schema.localTourPackageAttractions.id })
        .from(schema.localTourPackageAttractions)
        .where(
          and(
            eq(schema.localTourPackageAttractions.packageId, pilotPackageId),
            eq(schema.localTourPackageAttractions.attractionId, attractionId),
          ),
        )
        .limit(1);

      if (existingLink) {
        await db
          .update(schema.localTourPackageAttractions)
          .set({
            displayOrder: idx + 1,
            isDefaultSelected,
          })
          .where(eq(schema.localTourPackageAttractions.id, existingLink.id));
        summary.packageAttractions.updated += 1;
      } else {
        await db.insert(schema.localTourPackageAttractions).values({
          packageId: pilotPackageId,
          attractionId,
          displayOrder: idx + 1,
          isDefaultSelected,
        });
        summary.packageAttractions.linked += 1;
      }
    }
  }

  return summary;
}

const isDirectRun =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop() ?? "");

if (isDirectRun) {
  runMumbaiPilotImport()
    .then((summary) => {
      console.log("Mumbai Pilot Draft Import Summary:");
      console.log(JSON.stringify(summary, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("Mumbai Pilot Draft Import failed:", err);
      process.exit(1);
    });
}
