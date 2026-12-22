import "dotenv/config";
import { inArray, or } from "drizzle-orm";
import * as schema from "../db/schema.js";
import { getDb } from "../server/queries/connection.js";

const CONFIRMED_TEST_ATTRACTION_IDS = [861, 862, 863, 916, 917, 918, 1295, 1296];
const CONFIRMED_TEST_PACKAGE_IDS = [97, 98, 348, 369, 934, 935, 936];
const CONFIRMED_TEST_VEHICLE_IDS = [86, 296, 308];
const CONFIRMED_TEST_ENQUIRY_IDS = [270, 306];
const CONFIRMED_TEST_DEST_KEYS = [
  "modedest-1797702043432-7543",
  "closeoutdest-1797702962929-3060",
];

async function main() {
  const dryRun = !process.argv.includes("--apply");
  const db = getDb();

  const existingAttrs = await db
    .select({
      id: schema.localTourAttractions.id,
      name: schema.localTourAttractions.name,
      destinationKey: schema.localTourAttractions.destinationKey,
    })
    .from(schema.localTourAttractions)
    .where(inArray(schema.localTourAttractions.id, CONFIRMED_TEST_ATTRACTION_IDS));

  const existingPkgs = await db
    .select({
      id: schema.localTourPackages.id,
      slug: schema.localTourPackages.slug,
      isActive: schema.localTourPackages.isActive,
    })
    .from(schema.localTourPackages)
    .where(inArray(schema.localTourPackages.id, CONFIRMED_TEST_PACKAGE_IDS));

  const existingVehs = await db
    .select({
      id: schema.localTourVehicles.id,
      name: schema.localTourVehicles.name,
    })
    .from(schema.localTourVehicles)
    .where(inArray(schema.localTourVehicles.id, CONFIRMED_TEST_VEHICLE_IDS));

  const existingEnqs = await db
    .select({
      id: schema.localTourEnquiries.id,
      packageId: schema.localTourEnquiries.packageId,
      customerName: schema.localTourEnquiries.customerName,
    })
    .from(schema.localTourEnquiries)
    .where(
      or(
        inArray(schema.localTourEnquiries.id, CONFIRMED_TEST_ENQUIRY_IDS),
        inArray(schema.localTourEnquiries.packageId, CONFIRMED_TEST_PACKAGE_IDS),
      ),
    );

  const existingMaps = await db
    .select({ id: schema.localTourPackageAttractions.id })
    .from(schema.localTourPackageAttractions)
    .where(
      or(
        inArray(
          schema.localTourPackageAttractions.attractionId,
          CONFIRMED_TEST_ATTRACTION_IDS,
        ),
        inArray(
          schema.localTourPackageAttractions.packageId,
          CONFIRMED_TEST_PACKAGE_IDS,
        ),
      ),
    );

  const existingZones = await db
    .select({ id: schema.localTourZoneTravelTimes.id })
    .from(schema.localTourZoneTravelTimes)
    .where(
      inArray(
        schema.localTourZoneTravelTimes.destinationKey,
        CONFIRMED_TEST_DEST_KEYS,
      ),
    );

  const existingBookings = await db
    .select({ id: schema.localTourBookings.id })
    .from(schema.localTourBookings)
    .where(inArray(schema.localTourBookings.packageId, CONFIRMED_TEST_PACKAGE_IDS));

  if (existingBookings.length > 0) {
    throw new Error(
      `Aborting cleanup: found ${existingBookings.length} bookings tied to test packages.`,
    );
  }

  const report = {
    dryRun,
    targets: {
      attractions: existingAttrs,
      packages: existingPkgs,
      vehicles: existingVehs,
      enquiries: existingEnqs,
      packageAttractionMappings: existingMaps.length,
      zoneTravelTimes: existingZones.length,
    },
  };

  if (dryRun) {
    console.log(JSON.stringify(report, null, 2));
    process.exit(0);
  }

  const deletedCounts = await db.transaction(async (tx) => {
    const delEnq = await tx
      .delete(schema.localTourEnquiries)
      .where(
        or(
          inArray(schema.localTourEnquiries.id, CONFIRMED_TEST_ENQUIRY_IDS),
          inArray(schema.localTourEnquiries.packageId, CONFIRMED_TEST_PACKAGE_IDS),
        ),
      )
      .returning({ id: schema.localTourEnquiries.id });

    const delMaps = await tx
      .delete(schema.localTourPackageAttractions)
      .where(
        or(
          inArray(
            schema.localTourPackageAttractions.attractionId,
            CONFIRMED_TEST_ATTRACTION_IDS,
          ),
          inArray(
            schema.localTourPackageAttractions.packageId,
            CONFIRMED_TEST_PACKAGE_IDS,
          ),
        ),
      )
      .returning({ id: schema.localTourPackageAttractions.id });

    const delVP = await tx
      .delete(schema.localTourVehiclePricing)
      .where(
        or(
          inArray(
            schema.localTourVehiclePricing.packageId,
            CONFIRMED_TEST_PACKAGE_IDS,
          ),
          inArray(
            schema.localTourVehiclePricing.vehicleId,
            CONFIRMED_TEST_VEHICLE_IDS,
          ),
        ),
      )
      .returning({ id: schema.localTourVehiclePricing.id });

    await tx
      .delete(schema.localTourPackageHotels)
      .where(
        inArray(schema.localTourPackageHotels.packageId, CONFIRMED_TEST_PACKAGE_IDS),
      );

    await tx
      .delete(schema.localTourSeasonalPricing)
      .where(
        inArray(
          schema.localTourSeasonalPricing.packageId,
          CONFIRMED_TEST_PACKAGE_IDS,
        ),
      );

    await tx
      .delete(schema.localTourAddons)
      .where(inArray(schema.localTourAddons.packageId, CONFIRMED_TEST_PACKAGE_IDS));

    await tx
      .delete(schema.localTourItineraryDays)
      .where(
        inArray(
          schema.localTourItineraryDays.packageId,
          CONFIRMED_TEST_PACKAGE_IDS,
        ),
      );

    const delPkgs = await tx
      .delete(schema.localTourPackages)
      .where(inArray(schema.localTourPackages.id, CONFIRMED_TEST_PACKAGE_IDS))
      .returning({ id: schema.localTourPackages.id });

    const delAttrs = await tx
      .delete(schema.localTourAttractions)
      .where(
        inArray(schema.localTourAttractions.id, CONFIRMED_TEST_ATTRACTION_IDS),
      )
      .returning({ id: schema.localTourAttractions.id });

    const delVehs = await tx
      .delete(schema.localTourVehicles)
      .where(inArray(schema.localTourVehicles.id, CONFIRMED_TEST_VEHICLE_IDS))
      .returning({ id: schema.localTourVehicles.id });

    const delZones = await tx
      .delete(schema.localTourZoneTravelTimes)
      .where(
        inArray(
          schema.localTourZoneTravelTimes.destinationKey,
          CONFIRMED_TEST_DEST_KEYS,
        ),
      )
      .returning({ id: schema.localTourZoneTravelTimes.id });

    return {
      enquiriesDeleted: delEnq.length,
      mappingsDeleted: delMaps.length,
      vehiclePricingDeleted: delVP.length,
      packagesDeleted: delPkgs.length,
      attractionsDeleted: delAttrs.length,
      vehiclesDeleted: delVehs.length,
      zoneTravelTimesDeleted: delZones.length,
    };
  });

  console.log(JSON.stringify({ ...report, deletedCounts }, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
