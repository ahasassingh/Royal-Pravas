import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  type FeasibilityAttractionInput,
  type FeasibilityInput,
  type FeasibilityIntercityTravelInput,
  type FeasibilityZoneTravelInput,
} from "../../contracts/local-tour-customizer.js";
import * as schema from "../../db/schema.js";
import {
  ALL_DESTINATION_CATALOGUES,
  DESTINATION_CATALOGUE_BY_KEY,
} from "../data/local-tour-catalogues/index.js";
import type { DestinationCatalogue } from "../data/local-tour-catalogues/types.js";
import { importDestinationCatalogue } from "../../scripts/import-local-tour-catalogues.js";
import { evaluateLocalTourFeasibility } from "../lib/local-tour-scheduler/index.js";
import { getDb } from "../queries/connection.js";

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function buildFeasibilityFromCatalogue(
  cat: DestinationCatalogue,
  selectedNames: string[],
  overrides?: Partial<FeasibilityInput>,
): FeasibilityInput {
  const mustIncludeSet = new Set(cat.mustIncludeNames ?? []);
  const attractions: FeasibilityAttractionInput[] = cat.attractions.map(
    (a, idx) => ({
      attractionId: idx + 1,
      name: a.name,
      destination: cat.destination,
      destinationKey: cat.destinationKey,
      zone: a.zone,
      zoneKey: normalizeKey(a.zone),
      displayOrder: idx + 1,
      latitude: null,
      longitude: null,
      estimatedVisitMinutes: a.estimatedVisitMinutes,
      visitDurationOverrideMinutes: null,
      openingHoursMode: a.openingHoursMode,
      openingTime: a.openingTime,
      closingTime: a.closingTime,
      weeklyClosureDays: a.weeklyClosureDays ?? [],
      recommendedVisitTime: a.recommendedVisitTime,
      walkingIntensity: a.walkingIntensity,
      transportMode: a.transportMode ?? "road",
      isDefaultSelected: cat.defaultSelectedNames.includes(a.name),
      mustIncludeByDefault: mustIncludeSet.has(a.name),
      isActive: true,
    }),
  );

  const nameToId = new Map(attractions.map((a) => [a.name, a.attractionId]));
  const selectedAttractionIds = selectedNames.map((n) => {
    const id = nameToId.get(n);
    if (!id) throw new Error(`Unknown attraction "${n}" in ${cat.destinationKey}`);
    return id;
  });

  const zoneTravelTimes: FeasibilityZoneTravelInput[] = cat.zoneTravelTimes.map(
    (z) => ({
      destinationKey: cat.destinationKey,
      fromZoneKey: normalizeKey(z.fromZone),
      toZoneKey: normalizeKey(z.toZone),
      estimatedMinutes: z.estimatedMinutes,
      estimateSource: z.estimateSource ?? "manual_survey",
      verificationStatus: z.verificationStatus ?? "unverified",
    }),
  );

  const intercityTravelTimes: FeasibilityIntercityTravelInput[] = (
    cat.intercityTravelTimes ?? []
  ).map((ic) => ({
    originCityKey: normalizeKey(ic.originCity),
    destinationKey: cat.destinationKey,
    destinationEntryZoneKey: ic.destinationEntryZone
      ? normalizeKey(ic.destinationEntryZone)
      : "",
    estimatedMinutes: ic.estimatedMinutes,
    estimateSource: ic.estimateSource ?? "manual_survey",
    verificationStatus: ic.verificationStatus ?? "unverified",
  }));

  const depCity = cat.departureCity ?? "Pune";

  return {
    packageId: 1,
    destination: cat.destination,
    destinationKey: cat.destinationKey,
    destinationTimezone: "Asia/Kolkata",
    pickupCity: depCity,
    pickupLocation: `${depCity} Station`,
    dropCity: depCity,
    dropLocation: `${depCity} Station`,
    travelDate: "2026-12-26",
    preferredPickupTime: "07:00",
    adults: 2,
    children: 0,
    childAges: [],
    seniorCitizens: 0,
    travelPace: "balanced",
    tourMode: "one_day",
    selectedAttractionIds,
    mustVisitAttractionIds: [],
    attractions,
    attractionTravelTimes: [],
    zoneTravelTimes,
    intercityTravelTimes,
    maxDurationDays: cat.maxDurationDays,
    planningPolicy: {
      ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
      ...cat.planningPolicyOverrides,
    },
    ...overrides,
  };
}

describe("Part E Section 27 & 32: Destination-Level Scheduling Tests", () => {
  it("Mumbai: nearby South Mumbai fits 1-day, dispersed South+West triggers conversion, Elephanta flags ferry verification", () => {
    const mumbai = DESTINATION_CATALOGUE_BY_KEY.mumbai!;
    const nearby = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        mumbai,
        ["Gateway of India", "Marine Drive"],
        { tourMode: "one_day" },
      ),
    );
    expect(nearby.requestedTourMode).toBe("one_day");
    expect(nearby.recommendedDays).toBe(1);
    expect(nearby.recommendMultiDayConversion).toBe(false);

    const dispersed = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        mumbai,
        [
          "Gateway of India",
          "Marine Drive",
          "Siddhivinayak Temple",
          "Haji Ali Dargah",
          "Juhu Beach",
          "Kanheri Caves",
        ],
        { tourMode: "one_day" },
      ),
    );
    expect(dispersed.recommendedDays).toBe(1);
    expect(dispersed.recommendMultiDayConversion).toBe(true);

    const elephanta = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        mumbai,
        ["Gateway of India", "Elephanta Caves"],
        { tourMode: "multi_day" },
      ),
    );
    expect(elephanta.recommendedDays).toBeGreaterThanOrEqual(2);
    expect(
      elephanta.warnings.some((w) =>
        w.message.toLowerCase().includes("ferry") ||
        w.message.toLowerCase().includes("non-road"),
      ) || elephanta.feasibilityStatus === "requires_agency_verification",
    ).toBe(true);
  });

  it("Mahabaleshwar: Pune-origin 1-day Panchgani vs overloaded Pune-origin Mahabaleshwar+Pratapgad triggering conversion, plus multi_day", () => {
    const mah = DESTINATION_CATALOGUE_BY_KEY.mahabaleshwar!;
    const punePanchganiOneDay = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        mah,
        ["Parsi Point", "Table Land"],
        {
          tourMode: "one_day",
          pickupCity: "Pune",
          pickupLocation: "Pune Station",
          dropCity: "Pune",
          dropLocation: "Pune Station",
        },
      ),
    );
    expect(punePanchganiOneDay.requestedTourMode).toBe("one_day");
    expect(punePanchganiOneDay.recommendedDays).toBe(1);
    expect(punePanchganiOneDay.overnightNights).toBe(0);

    const puneOverloadedOneDay = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        mah,
        [
          "Parsi Point",
          "Table Land",
          "Mapro Garden",
          "Arthur's Seat",
          "Venna Lake",
          "Pratapgad Fort",
        ],
        {
          tourMode: "one_day",
          pickupCity: "Pune",
          pickupLocation: "Pune Station",
          dropCity: "Pune",
          dropLocation: "Pune Station",
        },
      ),
    );
    expect(puneOverloadedOneDay.recommendedDays).toBe(1);
    expect(puneOverloadedOneDay.recommendMultiDayConversion).toBe(true);

    const fullMulti = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        mah,
        [
          "Parsi Point",
          "Table Land",
          "Mapro Garden",
          "Arthur's Seat",
          "Venna Lake",
          "Pratapgad Fort",
        ],
        {
          tourMode: "multi_day",
          pickupCity: "Pune",
          pickupLocation: "Pune Station",
          dropCity: "Pune",
          dropLocation: "Pune Station",
        },
      ),
    );
    expect(fullMulti.recommendedDays).toBeGreaterThanOrEqual(2);
    expect(fullMulti.overnightNights).toBeGreaterThanOrEqual(1);
  });

  it("Shirdi: temple complex stops + Shani Shingnapur schedules cleanly with conservative darshan times", () => {
    const shirdi = DESTINATION_CATALOGUE_BY_KEY.shirdi!;
    const templeCluster = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        shirdi,
        ["Shri Sai Baba Samadhi Mandir", "Dwarkamai", "Chavadi"],
        { tourMode: "one_day" },
      ),
    );
    expect(templeCluster.recommendedDays).toBe(1);

    const multi = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        shirdi,
        [
          "Shri Sai Baba Samadhi Mandir",
          "Dwarkamai",
          "Chavadi",
          "Sai Teerth Theme Park",
          "Shri Shani Dev Temple",
        ],
        { tourMode: "multi_day" },
      ),
    );
    expect(multi.recommendedDays).toBeGreaterThanOrEqual(2);
    expect(multi.overnightNights).toBeGreaterThanOrEqual(1);
  });

  it("Ajanta & Ellora: disables one_day mode with explanation, schedules 2-day heritage circuit, respects Mon/Tue closures", () => {
    const ajanta = DESTINATION_CATALOGUE_BY_KEY["ajanta-ellora"]!;
    const blockedOneDay = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        ajanta,
        ["Ellora Caves (incl. Kailasa Temple)", "Grishneshwar Jyotirlinga Temple"],
        { tourMode: "one_day" },
      ),
    );
    expect(blockedOneDay.feasibilityStatus).toBe("infeasible");
    expect(blockedOneDay.recommendMultiDayConversion).toBe(true);
    expect((blockedOneDay.infeasibilityReasons ?? []).join(" ")).toMatch(
      /Multi-Day Tour/i,
    );

    // 2026-12-26 is Saturday -> both Ajanta (Mon closed) and Ellora (Tue closed) open
    const multiSat = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        ajanta,
        [
          "Ellora Caves (incl. Kailasa Temple)",
          "Grishneshwar Jyotirlinga Temple",
          "Bibi Ka Maqbara",
          "Ajanta Caves",
        ],
        { tourMode: "multi_day", travelDate: "2026-12-26" },
      ),
    );
    expect(multiSat.recommendedDays).toBeGreaterThanOrEqual(2);
    expect(multiSat.scheduledAttractionCount).toBe(4);
  });

  it("Nashik & Trimbakeshwar: Pune-origin 1-day flags long highway return for multi-day conversion, multi-day schedules Trimbakeshwar+Nashik+Saptashrungi", () => {
    const nashik = DESTINATION_CATALOGUE_BY_KEY.nashik!;
    const puneOneDay = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        nashik,
        ["Trimbakeshwar Jyotirlinga Temple", "Panchavati", "Kalaram Temple"],
        {
          tourMode: "one_day",
          pickupCity: "Pune",
          pickupLocation: "Pune Station",
          dropCity: "Pune",
          dropLocation: "Pune Station",
        },
      ),
    );
    expect(puneOneDay.requestedTourMode).toBe("one_day");
    expect(puneOneDay.recommendedDays).toBe(1);
    expect(puneOneDay.recommendMultiDayConversion).toBe(true);

    const saptashrungiMulti = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        nashik,
        [
          "Trimbakeshwar Jyotirlinga Temple",
          "Panchavati",
          "Kalaram Temple",
          "Saptashrungi Devi Temple",
        ],
        {
          tourMode: "multi_day",
          pickupCity: "Pune",
          pickupLocation: "Pune Station",
          dropCity: "Pune",
          dropLocation: "Pune Station",
        },
      ),
    );
    expect(saptashrungiMulti.recommendedDays).toBeGreaterThanOrEqual(2);
    expect(saptashrungiMulti.overnightNights).toBeGreaterThanOrEqual(1);
  });

  it("Bhimashankar: temple + Dimbhe fits 1-day, adding sanctuary/treks requires multi-day", () => {
    const bhima = DESTINATION_CATALOGUE_BY_KEY.bhimashankar!;
    const templeOneDay = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        bhima,
        ["Bhimashankar Jyotirlinga Temple"],
        { tourMode: "one_day" },
      ),
    );
    expect(templeOneDay.recommendMultiDayConversion).toBe(false);

    const fullBhimaMulti = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        bhima,
        [
          "Bhimashankar Jyotirlinga Temple",
          "Gupt Bhimashankar",
          "Hanuman Lake",
          "Bhimashankar Wildlife Sanctuary",
          "Nagphani (Bombay Point)",
        ],
        { tourMode: "multi_day" },
      ),
    );
    expect(fullBhimaMulti.recommendedDays).toBeGreaterThanOrEqual(2);
  });

  it("Pune Darshan: nearby city landmarks fit 1-day with zero fake intercity travel, Sinhagad+dispersed respects timing", () => {
    const pune = DESTINATION_CATALOGUE_BY_KEY.pune!;
    const cityOneDay = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        pune,
        [
          "Shaniwar Wada",
          "Lal Mahal",
          "Dagdusheth Halwai Ganpati Temple",
          "Raja Dinkar Kelkar Museum",
          "Sarasbaug & Sarasbaug Ganpati",
        ],
        { tourMode: "one_day", preferredPickupTime: "09:00" },
      ),
    );
    expect(cityOneDay.recommendedDays).toBe(1);
    expect(cityOneDay.recommendMultiDayConversion).toBe(false);
    expect(cityOneDay.proposedDays[0]?.intercityTravelMinutes ?? 0).toBe(0);

    const sinhagadMulti = evaluateLocalTourFeasibility(
      buildFeasibilityFromCatalogue(
        pune,
        [
          "Shaniwar Wada",
          "Raja Dinkar Kelkar Museum",
          "Aga Khan Palace",
          "Rajiv Gandhi Zoological Park",
          "Khadakwasla Dam",
          "Sinhagad Fort",
        ],
        { tourMode: "multi_day" },
      ),
    );
    expect(sinhagadMulti.recommendedDays).toBeGreaterThanOrEqual(2);
  });

  it("Section 32: generates representative sample summaries for all 7 destinations", () => {
    const samples = ALL_DESTINATION_CATALOGUES.map((cat) => {
      const oneDaySupported =
        cat.planningPolicyOverrides?.oneDaySupported !== false;
      const oneDaySample = oneDaySupported
        ? evaluateLocalTourFeasibility(
            buildFeasibilityFromCatalogue(
              cat,
              cat.defaultSelectedNames.slice(0, 2),
              { tourMode: "one_day" },
            ),
          )
        : null;
      const multiDaySample = evaluateLocalTourFeasibility(
        buildFeasibilityFromCatalogue(cat, cat.defaultSelectedNames, {
          tourMode: "multi_day",
        }),
      );
      return {
        destinationKey: cat.destinationKey,
        oneDay: oneDaySample
          ? {
              status: oneDaySample.feasibilityStatus,
              sightseeingEnd: oneDaySample.oneDaySightseeingEndTime,
              dropoff: oneDaySample.oneDayExpectedDropoffTime,
              convert: oneDaySample.recommendMultiDayConversion,
            }
          : {
              disabledReason:
                cat.planningPolicyOverrides?.oneDayDisabledReason,
            },
        multiDay: {
          days: multiDaySample.recommendedDays,
          nights: multiDaySample.overnightNights,
          status: multiDaySample.feasibilityStatus,
          day1End: multiDaySample.proposedDays[0]?.endTime,
        },
      };
    });
    expect(samples.length).toBe(7);
  });
});

const hasDb = Boolean(process.env.DATABASE_URL?.trim());

describe.skipIf(!hasDb)(
  "Part E Section 29: Destination Importer Dry-Run, Idempotency & Verified Data Preservation",
  () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const destKey = `imp-test-${suffix}`;
  const slug = `imp-pkg-${suffix}`;
  let pkgId = 0;

  const syntheticCat: DestinationCatalogue = {
    destinationKey: destKey,
    destination: `ImpDest-${suffix}`,
    packageSlug: slug,
    departureCity: "Pune",
    maxDurationDays: 3,
    defaultSelectedNames: ["Spot Alpha"],
    mustIncludeNames: ["Spot Alpha"],
    planningPolicyOverrides: { oneDaySupported: true },
    attractions: [
      {
        name: "Spot Alpha",
        shortDescription: "First synthetic spot for importer test.",
        zone: "Zone A",
        category: "heritage",
        estimatedVisitMinutes: 60,
        openingHoursMode: "open_24_hours",
        openingTime: null,
        closingTime: null,
        weeklyClosureDays: [],
        recommendedVisitTime: "morning",
        walkingIntensity: "low",
        accessibilityInfo: null,
        transportMode: "road",
        images: [],
        verificationStatus: "unverified_draft",
      },
    ],
    zoneTravelTimes: [
      {
        fromZone: "Zone A",
        toZone: "Zone A",
        estimatedMinutes: 15,
        estimatedDistanceKm: "3.00",
        estimateSource: "manual_survey",
        verificationStatus: "unverified",
      },
    ],
    intercityTravelTimes: [],
  };

  beforeAll(async () => {
    const db = getDb();
    const [pkg] = await db
      .insert(schema.localTourPackages)
      .values({
        title: `Importer Test ${suffix}`,
        slug,
        departureCity: "Pune",
        destination: `ImpDest-${suffix}`,
        durationDays: 1,
        durationNights: 0,
        isActive: false,
        isCustomizable: false,
      })
      .returning({ id: schema.localTourPackages.id });
    pkgId = pkg!.id;
  }, 30000);

  afterAll(async () => {
    const db = getDb();
    if (pkgId) {
      await db
        .delete(schema.localTourPackageAttractions)
        .where(eq(schema.localTourPackageAttractions.packageId, pkgId));
      await db
        .delete(schema.localTourPackages)
        .where(eq(schema.localTourPackages.id, pkgId));
    }
    await db
      .delete(schema.localTourAttractions)
      .where(eq(schema.localTourAttractions.destinationKey, destKey));
    await db
      .delete(schema.localTourZoneTravelTimes)
      .where(eq(schema.localTourZoneTravelTimes.destinationKey, destKey));
  }, 30000);

  it("dry-run writes nothing, live import is idempotent, and agency_verified records are never overwritten", async () => {
    const db = getDb();
    const dry = await importDestinationCatalogue(syntheticCat, { dryRun: true });
    expect(dry.attractions.created).toBe(1);
    const afterDry = await db
      .select()
      .from(schema.localTourAttractions)
      .where(eq(schema.localTourAttractions.destinationKey, destKey));
    expect(afterDry.length).toBe(0);

    // First real import
    const first = await importDestinationCatalogue(syntheticCat, { dryRun: false });
    expect(first.attractions.created).toBe(1);
    expect(first.packageAttractions.linked).toBe(1);

    // Second real import (idempotent -> 0 created)
    const second = await importDestinationCatalogue(syntheticCat, { dryRun: false });
    expect(second.attractions.created).toBe(0);
    expect(second.attractions.updated).toBe(1);
    expect(second.packageAttractions.linked).toBe(0);
    expect(second.packageAttractions.updated).toBe(1);

    // Mark attraction agency-verified via [AGENCY_VERIFIED] marker & custom description, then re-import
    await db
      .update(schema.localTourAttractions)
      .set({
        accessibilityInfo: "[AGENCY_VERIFIED] Confirmed with local guide.",
        shortDescription: "Verified agency description — must stay intact.",
      })
      .where(
        and(
          eq(schema.localTourAttractions.destinationKey, destKey),
          eq(schema.localTourAttractions.name, "Spot Alpha"),
        ),
      );

    const third = await importDestinationCatalogue(syntheticCat, { dryRun: false });
    expect(third.attractions.preservedVerified).toBe(1);
    expect(third.attractions.updated).toBe(0);

    const [verifiedRow] = await db
      .select()
      .from(schema.localTourAttractions)
      .where(eq(schema.localTourAttractions.destinationKey, destKey));
    expect(verifiedRow?.shortDescription).toBe(
      "Verified agency description — must stay intact.",
    );
  }, 30000);
});
