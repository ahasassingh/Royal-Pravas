import "dotenv/config";
import { and, eq, ne } from "drizzle-orm";
import * as schema from "../db/schema.js";
import { LOCAL_TOUR_ATTRACTION_COORDINATES } from "../server/data/local-tour-attraction-coordinates.js";
import { invalidateSharedRouteCache } from "../server/lib/location-services/route-cache.js";
import { getDb } from "../server/queries/connection.js";

async function main() {
  const args = process.argv.slice(2);
  const dryRun = !args.includes("--apply");
  const missingOnly = args.includes("--missing-only");
  const verifyMode = args.includes("--verify");
  const destArg = args.find((a) => a.startsWith("--dest="))?.split("=")[1];

  const entries = destArg
    ? LOCAL_TOUR_ATTRACTION_COORDINATES.filter(
        (e) => e.destinationKey === destArg,
      )
    : LOCAL_TOUR_ATTRACTION_COORDINATES;

  const db = getDb();
  const existingRows = await db.select().from(schema.localTourAttractions);
  const byId = new Map(existingRows.map((r) => [r.id, r]));

  const stats = {
    dryRun,
    totalInDataset: entries.length,
    updated: 0,
    skippedVerified: 0,
    skippedExisting: 0,
    missingInDb: [] as number[],
  };

  if (!dryRun) {
    await db.transaction(async (tx) => {
      for (const entry of entries) {
        const existing = byId.get(entry.attractionId);
        if (!existing) {
          stats.missingInDb.push(entry.attractionId);
          continue;
        }
        if (existing.coordinateVerificationStatus === "agency_verified") {
          stats.skippedVerified++;
          continue;
        }
        if (
          missingOnly &&
          existing.latitude != null &&
          existing.longitude != null
        ) {
          stats.skippedExisting++;
          continue;
        }

        await tx
          .update(schema.localTourAttractions)
          .set({
            latitude: entry.latitude.toFixed(6),
            longitude: entry.longitude.toFixed(6),
            coordinateSource: entry.coordinateSource,
            coordinateVerificationStatus: verifyMode
              ? "agency_verified"
              : entry.verificationStatus,
            coordinateProviderId: entry.sourceReference,
            coordinateResolvedAt: new Date(),
            roadAccessible: entry.roadAccessible,
            roadAccessLabel: entry.roadAccessLabel ?? null,
            roadAccessLatitude:
              entry.roadAccessLatitude != null
                ? entry.roadAccessLatitude.toFixed(6)
                : null,
            roadAccessLongitude:
              entry.roadAccessLongitude != null
                ? entry.roadAccessLongitude.toFixed(6)
                : null,
            sameStopGroupKey: entry.sameStopGroupKey ?? null,
          })
          .where(
            and(
              eq(schema.localTourAttractions.id, entry.attractionId),
              ne(
                schema.localTourAttractions.coordinateVerificationStatus,
                "agency_verified",
              ),
            ),
          );
        stats.updated++;
      }
    });
    await invalidateSharedRouteCache(db);
  } else {
    for (const entry of entries) {
      const existing = byId.get(entry.attractionId);
      if (!existing) {
        stats.missingInDb.push(entry.attractionId);
        continue;
      }
      if (existing.coordinateVerificationStatus === "agency_verified") {
        stats.skippedVerified++;
        continue;
      }
      if (
        missingOnly &&
        existing.latitude != null &&
        existing.longitude != null
      ) {
        stats.skippedExisting++;
        continue;
      }
      stats.updated++;
    }
  }

  console.log(JSON.stringify(stats, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
