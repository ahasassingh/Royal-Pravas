import "dotenv/config";
import { getDb } from "../server/queries/connection.js";
import { OrsGeocodingProvider } from "../server/lib/location-services/providers/ors/geocoding.js";
import {
  auditAttractionCoordinates,
  resetUnverifiedCoordinates,
  resolveAttractionCoordinates,
} from "../server/lib/location-services/attraction-resolver.js";

async function main() {
  const args = process.argv.slice(2);
  const dryRun = !args.includes("--apply");
  const auditOnly = args.includes("--audit");
  const missingOnly = args.includes("--missing-only");
  const multiSource = args.includes("--multi-source");
  const resetUnverified = args.includes("--reset-unverified");
  const destArg = args.find((a) => a.startsWith("--dest="))?.split("=")[1];

  const db = getDb();

  if (resetUnverified) {
    const count = await resetUnverifiedCoordinates(db);
    console.log(JSON.stringify({ resetUnverifiedCount: count }));
  }

  if (auditOnly) {
    const report = await auditAttractionCoordinates(db);
    console.log(
      JSON.stringify(
        {
          totalAttractions: report.totalAttractions,
          testFixturesCount: report.testFixturesCount,
          validCoordinatesCount: report.validCoordinatesCount,
          missingCoordinatesCount: report.missingCoordinatesCount,
          agencyVerifiedCount: report.agencyVerifiedCount,
          needsReviewCount: report.needsReviewCount,
          requiresSeparateRoadAccessCount:
            report.requiresSeparateRoadAccessCount,
          roadAccessResolvedCount: report.roadAccessResolvedCount,
          byDestination: report.byDestination,
        },
        null,
        2,
      ),
    );
    process.exit(0);
  }

  const geocoder = new OrsGeocodingProvider({ skipQuota: true });
  const decisions = await resolveAttractionCoordinates({
    db,
    geocoder,
    dryRun,
    destinationKey: destArg,
    missingOnly,
    multiSource,
    delayMs: 350,
  });

  const summary = decisions.reduce(
    (acc, d) => {
      acc[d.action] = (acc[d.action] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  console.log(
    JSON.stringify({ dryRun, multiSource, missingOnly, summary, total: decisions.length }, null, 2),
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
