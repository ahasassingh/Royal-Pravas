import "dotenv/config";
import { describe, expect, it } from "vitest";
import {
  isSyntheticTestAttraction,
  selectBestMultiSourceCandidate,
} from "../lib/location-services/attraction-resolver.js";
import { buildAttractionSearchVariants } from "../lib/location-services/multi-source-geocoder.js";
import { buildRouteCacheKey } from "../lib/location-services/route-cache.js";
import {
  DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  normalizeZoneKey,
} from "../../contracts/local-tour-customizer.js";
import { evaluateLocalTourFeasibility } from "../lib/local-tour-scheduler/index.js";

describe("Phase LT-R3: Attraction Catalogue, Multi-Source Matching & Cache Optimization", () => {
  it("1. excludes synthetic test fixtures from real production catalogue counts", () => {
    expect(
      isSyntheticTestAttraction({
        name: "Closeout Spot 1 1797702962929-3060",
        destinationKey: "closeoutdest-1797702962929-3060",
      }),
    ).toBe(true);
    expect(
      isSyntheticTestAttraction({
        name: "Gateway of India 1797736441003-2674",
        destinationKey: "mumbai",
      }),
    ).toBe(true);
    expect(
      isSyntheticTestAttraction({
        name: "Shaniwar Wada",
        destinationKey: "pune",
      }),
    ).toBe(false);
  });

  it("2. generates transliteration & alias search variants cleanly", () => {
    const grish = buildAttractionSearchVariants("Grishneshwar Jyotirlinga Temple");
    expect(grish.some((v) => /Ghrishneshwar/i.test(v))).toBe(true);

    const trimb = buildAttractionSearchVariants("Trimbakeshwar Jyotirlinga");
    expect(trimb.some((v) => /Tryambakeshwar/i.test(v))).toBe(true);
  });

  it("3. rejects candidates outside destination radius (e.g. Pune match for Shirdi attraction)", () => {
    const res = selectBestMultiSourceCandidate(
      {
        name: "Sai Heritage Village",
        destination: "Shirdi & Shani Shingnapur",
        destinationKey: "shirdi",
      },
      [
        {
          source: "ors_geocoded",
          underlyingDataset: "osm",
          label: "Sai Heritage Village, Pune",
          latitude: 18.565221,
          longitude: 73.801065,
          providerId: "osm:1",
          categoryMatch: true,
        },
      ],
    );
    expect(res.status).toBe("unresolved");
    expect(res.chosen).toBeNull();
  });

  it("4. corroborates independent Wikidata + OSM match while NOT treating two OSM sources as independent", () => {
    const res = selectBestMultiSourceCandidate(
      {
        name: "Shaniwar Wada",
        destination: "Pune",
        destinationKey: "pune",
      },
      [
        {
          source: "ors_geocoded",
          underlyingDataset: "osm",
          label: "Shaniwar Wada, Pune",
          latitude: 18.519479,
          longitude: 73.870703, // 1.6km off!
          providerId: "osm:wrong",
          categoryMatch: false,
        },
        {
          source: "osm_overpass",
          underlyingDataset: "osm",
          label: "Shaniwar Wada",
          latitude: 18.5195,
          longitude: 73.8553,
          providerId: "osm:way:123",
          categoryMatch: true,
        },
        {
          source: "wikidata",
          underlyingDataset: "wikidata",
          label: "Shaniwar Wada",
          latitude: 18.519444,
          longitude: 73.855278,
          providerId: "wikidata:Q2274931",
          categoryMatch: true,
        },
      ],
    );
    expect(res.status).toBe("resolved");
    expect(res.corroboratedByWikidata).toBe(true);
    expect(res.chosen?.longitude).toBeCloseTo(73.8553, 3);
  });

  it("5. builds directional, coordinate-versioned cache keys (A->B != B->A)", () => {
    const a = { label: "A", latitude: 18.5195, longitude: 73.8553 };
    const b = { label: "B", latitude: 18.5525, longitude: 73.9015 };
    const kAB = buildRouteCacheKey({
      provider: "ors",
      profile: "driving-car",
      origin: a,
      destination: b,
      coordinateVersion: "100_200",
    });
    const kBA = buildRouteCacheKey({
      provider: "ors",
      profile: "driving-car",
      origin: b,
      destination: a,
      coordinateVersion: "200_100",
    });
    const kUpdated = buildRouteCacheKey({
      provider: "ors",
      profile: "driving-car",
      origin: a,
      destination: b,
      coordinateVersion: "101_200",
    });
    expect(kAB).not.toBe(kBA);
    expect(kAB).not.toBe(kUpdated);
  });

  it("6. flags partial/unresolved segments without double-counting buffers or violating driver limits", () => {
    const res = evaluateLocalTourFeasibility({
      packageId: 722,
      destination: "Pune",
      destinationKey: "pune",
      destinationTimezone: "Asia/Kolkata",
      maxDurationDays: 2,
      selectedAttractionIds: [1, 2],
      mustVisitAttractionIds: [],
      attractions: [
        {
          attractionId: 1,
          name: "Shaniwar Wada",
          destination: "Pune",
          destinationKey: "pune",
          zone: "Old Pune City",
          zoneKey: normalizeZoneKey("Old Pune City"),
          latitude: 18.5195,
          longitude: 73.8553,
          estimatedVisitMinutes: 60,
          visitDurationOverrideMinutes: null,
          displayOrder: 1,
          openingHoursMode: "fixed_hours",
          openingTime: "09:00",
          closingTime: "18:00",
          weeklyClosureDays: [],
          recommendedVisitTime: "morning",
          walkingIntensity: "low",
          indicativeEntryFeePaise: 2500,
          transportMode: "road",
          isActive: true,
        },
        {
          attractionId: 2,
          name: "Unresolved Spot",
          destination: "Pune",
          destinationKey: "pune",
          zone: "Unknown Zone",
          zoneKey: normalizeZoneKey("Unknown Zone"),
          latitude: null,
          longitude: null,
          estimatedVisitMinutes: 60,
          visitDurationOverrideMinutes: null,
          displayOrder: 2,
          openingHoursMode: "open_24_hours",
          openingTime: null,
          closingTime: null,
          weeklyClosureDays: [],
          recommendedVisitTime: "anytime",
          walkingIntensity: "low",
          indicativeEntryFeePaise: 0,
          transportMode: "road",
          isActive: true,
        },
      ],
      travelDate: "2026-12-28",
      preferredPickupTime: "08:30",
      pickupCity: "Pune",
      pickupLocation: "Wakad, Pune",
      dropCity: "Pune",
      dropLocation: "Wakad, Pune",
      adults: 2,
      children: 0,
      childAges: [],
      seniorCitizens: 0,
      travelPace: "balanced",
      tourMode: "one_day",
      planningPolicy: DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
      zoneTravelTimes: [],
      attractionTravelTimes: [],
      intercityTravelTimes: [],
      dynamicAttractionRoutes: [],
      hotelLocation: null,
    });

    expect(res.agencyVerificationRequired).toBe(true);
    expect(res.feasibilityStatus).toBe("requires_agency_verification");
    expect(
      res.proposedDays[0]?.blocks.some((b) => b.travelEstimateMissing),
    ).toBe(true);
  });
});
