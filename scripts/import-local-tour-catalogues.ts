import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { fileURLToPath } from "node:url";
import { localTourPlanningPolicySchema } from "../contracts/local-tour-customizer.js";
import * as schema from "../db/schema.js";
import {
  ALL_DESTINATION_CATALOGUES,
  DESTINATION_CATALOGUE_BY_KEY,
} from "../server/data/local-tour-catalogues/index.js";
import {
  destinationCatalogueSchema,
  type DestinationCatalogue,
} from "../server/data/local-tour-catalogues/types.js";
import { getDb } from "../server/queries/connection.js";

export interface DestinationImportSummary {
  destinationKey: string;
  packageSlug: string;
  packageId: number | null;
  packageFound: boolean;
  dryRun: boolean;
  attractions: {
    created: number;
    updated: number;
    preservedVerified: number;
  };
  zoneTravelTimes: {
    created: number;
    updated: number;
    preservedVerified: number;
  };
  intercityTravelTimes: {
    created: number;
    updated: number;
    preservedVerified: number;
  };
  packageAttractions: {
    linked: number;
    updated: number;
    defaultSelectedCount: number;
  };
  isCustomizable: boolean | null;
  isActive: boolean | null;
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export async function importDestinationCatalogue(
  rawCatalogue: DestinationCatalogue,
  options?: { dryRun?: boolean; dbOverride?: ReturnType<typeof getDb> },
): Promise<DestinationImportSummary> {
  const catalogue = destinationCatalogueSchema.parse(rawCatalogue);
  const dryRun = options?.dryRun ?? false;
  const rootDb = options?.dbOverride ?? getDb();

  const summary: DestinationImportSummary = {
    destinationKey: catalogue.destinationKey,
    packageSlug: catalogue.packageSlug,
    packageId: null,
    packageFound: false,
    dryRun,
    attractions: { created: 0, updated: 0, preservedVerified: 0 },
    zoneTravelTimes: { created: 0, updated: 0, preservedVerified: 0 },
    intercityTravelTimes: { created: 0, updated: 0, preservedVerified: 0 },
    packageAttractions: { linked: 0, updated: 0, defaultSelectedCount: 0 },
    isCustomizable: null,
    isActive: null,
  };

  const defaultSelectedSet = new Set(catalogue.defaultSelectedNames);
  const mustIncludeSet = new Set(catalogue.mustIncludeNames);

  const runWork = async (tx: ReturnType<typeof getDb>) => {
    const [existingPkg] = await tx
      .select()
      .from(schema.localTourPackages)
      .where(eq(schema.localTourPackages.slug, catalogue.packageSlug))
      .limit(1);

    if (existingPkg) {
      summary.packageFound = true;
      summary.packageId = existingPkg.id;
      summary.isCustomizable = existingPkg.isCustomizable;
      summary.isActive = existingPkg.isActive;

      if (!dryRun) {
        const mergedPolicy = localTourPlanningPolicySchema.parse({
          ...(existingPkg.planningPolicy ?? {}),
          ...catalogue.planningPolicyOverrides,
        });
        await tx
          .update(schema.localTourPackages)
          .set({
            destinationKey:
              existingPkg.destinationKey ?? catalogue.destinationKey,
            maxDurationDays: catalogue.maxDurationDays,
            planningPolicy: mergedPolicy,
            updatedAt: new Date(),
          })
          .where(eq(schema.localTourPackages.id, existingPkg.id));
      }
    }

    // 1. Attractions (destination-level, preserving agency_verified records)
    const attractionIdByName = new Map<string, number>();
    for (const draft of catalogue.attractions) {
      const zoneKey = normalizeKey(draft.zone);
      const [existing] = await tx
        .select()
        .from(schema.localTourAttractions)
        .where(
          and(
            eq(schema.localTourAttractions.destinationKey, catalogue.destinationKey),
            eq(schema.localTourAttractions.name, draft.name),
          ),
        )
        .limit(1);

      if (existing) {
        attractionIdByName.set(draft.name, existing.id);
        if (
          existing.accessibilityInfo?.includes("[AGENCY_VERIFIED]") ||
          existing.latitude != null ||
          existing.indicativeEntryFeePaise != null
        ) {
          summary.attractions.preservedVerified += 1;
          continue;
        }
        summary.attractions.updated += 1;
        if (!dryRun) {
          await tx
            .update(schema.localTourAttractions)
            .set({
              destination: catalogue.destination,
              shortDescription: draft.shortDescription,
              category: draft.category,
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
              images:
                existing.images && existing.images.length > 0
                  ? existing.images
                  : draft.images,
              isActive: true,
              updatedAt: new Date(),
            })
            .where(eq(schema.localTourAttractions.id, existing.id));
        }
      } else {
        summary.attractions.created += 1;
        if (!dryRun) {
          const [inserted] = await tx
            .insert(schema.localTourAttractions)
            .values({
              name: draft.name,
              shortDescription: draft.shortDescription,
              images: draft.images,
              destination: catalogue.destination,
              destinationKey: catalogue.destinationKey,
              zone: draft.zone,
              zoneKey,
              estimatedVisitMinutes: draft.estimatedVisitMinutes,
              openingHoursMode: draft.openingHoursMode,
              openingTime: draft.openingTime,
              closingTime: draft.closingTime,
              weeklyClosureDays: draft.weeklyClosureDays,
              indicativeEntryFeePaise: null,
              category: draft.category,
              accessibilityInfo: draft.accessibilityInfo,
              walkingIntensity: draft.walkingIntensity,
              recommendedVisitTime: draft.recommendedVisitTime,
              transportMode: draft.transportMode,
              isActive: true,
            })
            .returning({ id: schema.localTourAttractions.id });
          if (inserted) {
            attractionIdByName.set(draft.name, inserted.id);
          }
        }
      }
    }

    // 2. Directional Zone Travel-Time Matrix (preserving agency_verified rows)
    for (const z of catalogue.zoneTravelTimes) {
      const fromZoneKey = normalizeKey(z.fromZone);
      const toZoneKey = normalizeKey(z.toZone);
      const [existing] = await tx
        .select()
        .from(schema.localTourZoneTravelTimes)
        .where(
          and(
            eq(
              schema.localTourZoneTravelTimes.destinationKey,
              catalogue.destinationKey,
            ),
            eq(schema.localTourZoneTravelTimes.fromZoneKey, fromZoneKey),
            eq(schema.localTourZoneTravelTimes.toZoneKey, toZoneKey),
          ),
        )
        .limit(1);

      if (existing) {
        if (existing.verificationStatus === "agency_verified") {
          summary.zoneTravelTimes.preservedVerified += 1;
          continue;
        }
        summary.zoneTravelTimes.updated += 1;
        if (!dryRun) {
          await tx
            .update(schema.localTourZoneTravelTimes)
            .set({
              destination: catalogue.destination,
              fromZone: z.fromZone,
              toZone: z.toZone,
              estimatedMinutes: z.estimatedMinutes,
              estimatedDistanceKm: z.estimatedDistanceKm ?? null,
              estimateSource: z.estimateSource,
              notes: z.notes ?? null,
              updatedAt: new Date(),
            })
            .where(eq(schema.localTourZoneTravelTimes.id, existing.id));
        }
      } else {
        summary.zoneTravelTimes.created += 1;
        if (!dryRun) {
          await tx.insert(schema.localTourZoneTravelTimes).values({
            destination: catalogue.destination,
            destinationKey: catalogue.destinationKey,
            fromZone: z.fromZone,
            fromZoneKey,
            toZone: z.toZone,
            toZoneKey,
            estimatedMinutes: z.estimatedMinutes,
            estimatedDistanceKm: z.estimatedDistanceKm ?? null,
            estimateSource: z.estimateSource,
            verificationStatus: z.verificationStatus,
            notes: z.notes ?? null,
          });
        }
      }
    }

    // 3. Intercity Travel-Time Corridors (preserving agency_verified rows)
    for (const ic of catalogue.intercityTravelTimes) {
      const originCityKey = normalizeKey(ic.originCity);
      const destinationKey = normalizeKey(ic.destination);
      const entryZoneKey = ic.destinationEntryZone
        ? normalizeKey(ic.destinationEntryZone)
        : "";
      const [existing] = await tx
        .select()
        .from(schema.localTourIntercityTravelTimes)
        .where(
          and(
            eq(schema.localTourIntercityTravelTimes.originCityKey, originCityKey),
            eq(
              schema.localTourIntercityTravelTimes.destinationKey,
              destinationKey,
            ),
            eq(
              schema.localTourIntercityTravelTimes.destinationEntryZoneKey,
              entryZoneKey,
            ),
          ),
        )
        .limit(1);

      if (existing) {
        if (existing.verificationStatus === "agency_verified") {
          summary.intercityTravelTimes.preservedVerified += 1;
          continue;
        }
        summary.intercityTravelTimes.updated += 1;
        if (!dryRun) {
          await tx
            .update(schema.localTourIntercityTravelTimes)
            .set({
              originCity: ic.originCity,
              destination: ic.destination,
              destinationEntryZone: ic.destinationEntryZone,
              estimatedMinutes: ic.estimatedMinutes,
              estimatedDistanceKm: ic.estimatedDistanceKm ?? null,
              estimateSource: ic.estimateSource,
              notes: ic.notes ?? null,
              updatedAt: new Date(),
            })
            .where(eq(schema.localTourIntercityTravelTimes.id, existing.id));
        }
      } else {
        summary.intercityTravelTimes.created += 1;
        if (!dryRun) {
          await tx.insert(schema.localTourIntercityTravelTimes).values({
            originCity: ic.originCity,
            originCityKey,
            destination: ic.destination,
            destinationKey,
            destinationEntryZone: ic.destinationEntryZone,
            destinationEntryZoneKey: entryZoneKey,
            estimatedMinutes: ic.estimatedMinutes,
            estimatedDistanceKm: ic.estimatedDistanceKm ?? null,
            estimateSource: ic.estimateSource,
            verificationStatus: ic.verificationStatus,
            notes: ic.notes ?? null,
          });
        }
      }
    }

    // 4. Package-to-Attraction Mappings
    if (existingPkg) {
      for (let i = 0; i < catalogue.attractions.length; i += 1) {
        const draft = catalogue.attractions[i]!;
        const isDefaultSelected = defaultSelectedSet.has(draft.name);
        const mustInclude = mustIncludeSet.has(draft.name);
        if (isDefaultSelected) {
          summary.packageAttractions.defaultSelectedCount += 1;
        }

        const attractionId = attractionIdByName.get(draft.name);
        if (!attractionId) {
          // Dry-run for newly created attractions
          summary.packageAttractions.linked += 1;
          continue;
        }

        const [existingMap] = await tx
          .select()
          .from(schema.localTourPackageAttractions)
          .where(
            and(
              eq(schema.localTourPackageAttractions.packageId, existingPkg.id),
              eq(schema.localTourPackageAttractions.attractionId, attractionId),
            ),
          )
          .limit(1);

        if (existingMap) {
          summary.packageAttractions.updated += 1;
          if (!dryRun) {
            await tx
              .update(schema.localTourPackageAttractions)
              .set({
                displayOrder: i + 1,
                isDefaultSelected,
                selectionRules: mustInclude
                  ? { mustIncludeByDefault: true }
                  : null,
                updatedAt: new Date(),
              })
              .where(eq(schema.localTourPackageAttractions.id, existingMap.id));
          }
        } else {
          summary.packageAttractions.linked += 1;
          if (!dryRun) {
            await tx.insert(schema.localTourPackageAttractions).values({
              packageId: existingPkg.id,
              attractionId,
              displayOrder: i + 1,
              isDefaultSelected,
              selectionRules: mustInclude
                ? { mustIncludeByDefault: true }
                : null,
            });
          }
        }
      }
    }
  };

  if (dryRun) {
    await runWork(rootDb);
  } else {
    await rootDb.transaction(async (tx) => {
      await runWork(tx as unknown as ReturnType<typeof getDb>);
    });
  }

  return summary;
}

export async function runLocalTourCataloguesImport(options?: {
  dryRun?: boolean;
  destinationKey?: string;
}): Promise<DestinationImportSummary[]> {
  const dryRun = options?.dryRun ?? false;
  const targets = options?.destinationKey
    ? [
        DESTINATION_CATALOGUE_BY_KEY[options.destinationKey] ??
          (() => {
            throw new Error(
              `Unknown destination key "${options.destinationKey}". Valid keys: ${Object.keys(DESTINATION_CATALOGUE_BY_KEY).join(", ")}`,
            );
          })(),
      ]
    : ALL_DESTINATION_CATALOGUES;

  const results: DestinationImportSummary[] = [];
  for (const cat of targets) {
    results.push(await importDestinationCatalogue(cat, { dryRun }));
  }
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const all = args.includes("--all");
  const destArg = args.find((a) => a.startsWith("--destination="));
  const destinationKey = destArg?.split("=")[1]?.trim();

  if (!all && !destinationKey) {
    console.error(
      "Usage: npm run db:import:local-tours -- [--all | --destination=<key>] [--dry-run]",
    );
    process.exitCode = 1;
    return;
  }

  const results = await runLocalTourCataloguesImport({
    dryRun,
    destinationKey,
  });
  console.log(JSON.stringify(results, null, 2));
  process.exit(0);
}

const isCliEntry =
  process.argv[1] &&
  fileURLToPath(import.meta.url).toLowerCase() ===
    process.argv[1].toLowerCase();

if (isCliEntry) {
  main().catch((err) => {
    console.error("Local tour catalogue import failed:", err);
    process.exitCode = 1;
  });
}
