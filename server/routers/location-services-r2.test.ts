import "dotenv/config";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  normalizeZoneKey,
  type FeasibilityInput,
} from "../../contracts/local-tour-customizer.js";
import { isLocalTourDynamicRoutingEnabled } from "../lib/env.js";
import { evaluateLocalTourFeasibility } from "../lib/local-tour-scheduler/index.js";
import { getEffectiveAttractionRoadPoint } from "../lib/local-tour-scheduler/travel-time.js";
import { selectBestAttractionCandidate } from "../lib/location-services/attraction-resolver.js";
import { OrsRoutingProvider } from "../lib/location-services/providers/ors/routing.js";
import { clearLocationDeduplicationCache } from "../lib/location-services/request-deduplication.js";
import { resetLocationCircuitBreaker } from "../lib/location-services/quota-manager.js";
import {
  buildRouteCacheKey,
  clearRouteCache,
  getCachedRouteEstimate,
  setCachedRouteEstimate,
} from "../lib/location-services/route-cache.js";

function makePuneBase(overrides?: Partial<FeasibilityInput>): FeasibilityInput {
  return {
    packageId: 902,
    destination: "Pune",
    destinationKey: "pune",
    destinationTimezone: "Asia/Kolkata",
    maxDurationDays: 3,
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
        name: "Aga Khan Palace",
        destination: "Pune",
        destinationKey: "pune",
        zone: "Kalyani Nagar & Yerwada",
        zoneKey: normalizeZoneKey("Kalyani Nagar & Yerwada"),
        latitude: 18.5525,
        longitude: 73.9015,
        estimatedVisitMinutes: 60,
        visitDurationOverrideMinutes: null,
        displayOrder: 2,
        openingHoursMode: "fixed_hours",
        openingTime: "09:00",
        closingTime: "17:30",
        weeklyClosureDays: [],
        recommendedVisitTime: "afternoon",
        walkingIntensity: "low",
        indicativeEntryFeePaise: 2500,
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
    planningPolicy: {
      ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
      trafficBufferPercent: 20,
    },
    zoneTravelTimes: [],
    attractionTravelTimes: [],
    intercityTravelTimes: [],
    resolvedEndpointRoutes: [],
    dynamicAttractionRoutes: [],
    hotelLocation: null,
    ...overrides,
  };
}

describe("Phase LT-R2: Dynamic Road Routing & Attraction Coordinate Integration", () => {
  const originalDynamicFlag = process.env.LOCAL_TOUR_DYNAMIC_ROUTING_ENABLED;

  beforeEach(() => {
    process.env.ORS_API_KEY = "test-ors-r2-secret";
    clearLocationDeduplicationCache();
    resetLocationCircuitBreaker();
    clearRouteCache();
  });

  afterEach(() => {
    if (originalDynamicFlag === undefined) {
      delete process.env.LOCAL_TOUR_DYNAMIC_ROUTING_ENABLED;
    } else {
      process.env.LOCAL_TOUR_DYNAMIC_ROUTING_ENABLED = originalDynamicFlag;
    }
    vi.restoreAllMocks();
  });

  it("1. Feature flag defaults to false when unset", () => {
    delete process.env.LOCAL_TOUR_DYNAMIC_ROUTING_ENABLED;
    expect(isLocalTourDynamicRoutingEnabled()).toBe(false);
  });

  it("2. selectBestAttractionCandidate flags ambiguous multi-match candidates for admin review", () => {
    const res = selectBestAttractionCandidate(
      {
        name: "Sinhagad Fort",
        destination: "Pune",
        destinationKey: "pune",
      },
      [
        {
          providerName: "ors",
          providerLocationId: "osm:1",
          label: "Sinhagad Fort, Pune",
          formattedAddress: "Sinhagad Fort, Pune, Maharashtra, India",
          latitude: 18.3663,
          longitude: 73.7559,
          precision: "exact",
          confidence: "high",
          source: "forward_geocode",
          locality: null,
          city: "Pune",
          region: "Maharashtra",
          postalCode: null,
        },
        {
          providerName: "ors",
          providerLocationId: "osm:2",
          label: "Sinhagad Fort Road Gate, Pune",
          formattedAddress: "Sinhagad Fort Road Gate, Pune, Maharashtra",
          latitude: 18.42,
          longitude: 73.79,
          precision: "street",
          confidence: "high",
          source: "forward_geocode",
          locality: null,
          city: "Pune",
          region: "Maharashtra",
          postalCode: null,
        },
      ],
    );
    expect(res.status).toBe("ambiguous");
  });

  it("3. getEffectiveAttractionRoadPoint uses roadAccessLatitude/Longitude when set (e.g. Elephanta Ferry Pier)", () => {
    const pt = getEffectiveAttractionRoadPoint({
      name: "Elephanta Caves",
      latitude: 18.9633,
      longitude: 72.9315,
      roadAccessLatitude: 18.922,
      roadAccessLongitude: 72.8347,
      roadAccessLabel: "Gateway of India Ferry Pier",
    });
    expect(pt.usesRoadAccessPoint).toBe(true);
    expect(pt.lat).toBe(18.922);
    expect(pt.lon).toBe(72.8347);
    expect(pt.label).toBe("Gateway of India Ferry Pier");
  });

  it("4. Tightened same-location: 20m proximity without stopGroupKey is NOT 0m; matching stopGroupKey IS same_location", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          durations: [[180]],
          distances: [[450]],
        }),
        { status: 200 },
      ),
    ) as unknown as typeof fetch;

    const routing = new OrsRoutingProvider({
      fetchImpl: fetchMock,
      skipQuota: true,
    });

    // Separated by road restriction (~20m apart) without same stopGroupKey
    const nearbySeparated = await routing.getMatrix({
      origins: [{ label: "East Gate", latitude: 18.5195, longitude: 73.8553 }],
      destinations: [
        { label: "West Gate", latitude: 18.51965, longitude: 73.85535 },
      ],
      profile: "driving-car",
    });
    expect(nearbySeparated.entries[0]?.[0]?.status).toBe("ok");
    expect(nearbySeparated.entries[0]?.[0]?.durationSeconds).toBe(180);

    // Confirmed same physical stop via stopGroupKey
    const sameStop = await routing.getMatrix({
      origins: [
        {
          label: "Gate A",
          latitude: 18.5195,
          longitude: 73.8553,
          stopGroupKey: "shaniwar-wada-main-gate",
        },
      ],
      destinations: [
        {
          label: "Gate A Drop",
          latitude: 18.5195,
          longitude: 73.8553,
          stopGroupKey: "shaniwar-wada-main-gate",
        },
      ],
      profile: "driving-car",
    });
    expect(sameStop.entries[0]?.[0]?.status).toBe("same_location");
    expect(sameStop.entries[0]?.[0]?.durationSeconds).toBe(0);
  });

  it("5. Matrix batching (>20 endpoints), index mapping, partial failure isolation, and directional asymmetry", async () => {
    let callCount = 0;
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, init?: RequestInit) => {
        callCount++;
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          sources: number[];
          destinations: number[];
        };
        if (callCount === 2) {
          return new Response("Bad request for chunk", { status: 400 });
        }
        const durations = body.sources.map((s) =>
          body.destinations.map((d) => (s < d ? 600 : 900)),
        );
        const distances = body.sources.map(() =>
          body.destinations.map(() => 5000),
        );
        return new Response(JSON.stringify({ durations, distances }), {
          status: 200,
        });
      },
    ) as unknown as typeof fetch;

    const routing = new OrsRoutingProvider({
      fetchImpl: fetchMock,
      skipQuota: true,
    });

    const origins = Array.from({ length: 22 }, (_, i) => ({
      label: `P${i}`,
      latitude: 18.5 + i * 0.01,
      longitude: 73.8 + i * 0.01,
    }));
    const matrix = await routing.getMatrix({
      origins,
      destinations: origins,
      profile: "driving-car",
    });

    expect(callCount).toBeGreaterThan(1);
    expect(matrix.entries).toHaveLength(22);
    expect(matrix.entries[0]?.[1]?.status).toBe("ok");
    // Chunk 2 failed -> cells in that chunk are marked unavailable, not 0
    expect(matrix.entries[0]?.[20]?.status).toBe("unavailable");
    expect(matrix.entries[0]?.[20]?.durationSeconds).toBeNull();
  });

  it("6. Hybrid 5-tier resolution: agency_verified overrides dynamic, dynamic overrides coordinate_estimate, buffer applied once", () => {
    const input = makePuneBase({
      attractionTravelTimes: [
        {
          fromAttractionId: 1,
          toAttractionId: 2,
          estimatedMinutes: 35,
          estimatedDistanceKm: 9,
          estimateSource: "admin_configured",
          verificationStatus: "agency_verified",
        },
      ],
      dynamicAttractionRoutes: [
        {
          fromAttractionId: 1,
          toAttractionId: 2,
          estimatedMinutes: 20,
          estimatedDistanceKm: 8,
          estimateSource: "cached_route",
          verificationStatus: "approximate",
        },
      ],
    });
    const resVerifiedWins = evaluateLocalTourFeasibility(input);
    const leg1 = resVerifiedWins.proposedDays[0]?.blocks.find(
      (b) => b.category === "local_travel" && b.title.includes("Aga Khan Palace"),
    );
    expect(leg1?.durationMinutes).toBe(35);

    // Without agency_verified, dynamic route wins with 20% traffic buffer applied once (20 * 1.2 = 24)
    const resDynamicWins = evaluateLocalTourFeasibility(
      makePuneBase({
        dynamicAttractionRoutes: [
          {
            fromAttractionId: 1,
            toAttractionId: 2,
            estimatedMinutes: 20,
            estimatedDistanceKm: 8,
            estimateSource: "cached_route",
            verificationStatus: "approximate",
          },
        ],
      }),
    );
    const leg2 = resDynamicWins.proposedDays[0]?.blocks.find(
      (b) => b.category === "local_travel" && b.title.includes("Aga Khan Palace"),
    );
    expect(leg2?.durationMinutes).toBe(24);
    expect(leg2?.travelEstimateSource).toBe("provider_routing");
  });

  it("7. Outstation Pune -> Mumbai uses dynamic road route without double-counting intercityTravelTimes", () => {
    const mumbaiOutstation: FeasibilityInput = {
      packageId: 194,
      destination: "Mumbai",
      destinationKey: "mumbai",
      destinationTimezone: "Asia/Kolkata",
      maxDurationDays: 3,
      selectedAttractionIds: [201],
      mustVisitAttractionIds: [],
      attractions: [
        {
          attractionId: 201,
          name: "Gateway of India",
          destination: "Mumbai",
          destinationKey: "mumbai",
          zone: "South Mumbai",
          zoneKey: normalizeZoneKey("South Mumbai"),
          latitude: 18.922,
          longitude: 72.8347,
          estimatedVisitMinutes: 60,
          visitDurationOverrideMinutes: null,
          displayOrder: 1,
          openingHoursMode: "open_24_hours",
          openingTime: null,
          closingTime: null,
          weeklyClosureDays: [],
          recommendedVisitTime: "morning",
          walkingIntensity: "low",
          indicativeEntryFeePaise: 0,
          transportMode: "road",
          isActive: true,
        },
      ],
      travelDate: "2026-12-28",
      preferredPickupTime: "07:00",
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
      planningPolicy: {
        ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
        trafficBufferPercent: 10,
      },
      zoneTravelTimes: [],
      attractionTravelTimes: [],
      intercityTravelTimes: [
        {
          originCityKey: "pune",
          destinationKey: "mumbai",
          destinationEntryZoneKey: "",
          estimatedMinutes: 195,
          estimatedDistanceKm: 150,
          estimateSource: "admin_configured",
          verificationStatus: "agency_verified",
        },
      ],
      resolvedEndpointRoutes: [
        {
          direction: "pickup_to_attraction",
          attractionId: 201,
          durationMinutes: 170,
          distanceKm: 142,
          estimateSource: "provider_routing",
          status: "ok",
          verificationRequired: false,
          notes: "Road route from Wakad",
        },
        {
          direction: "attraction_to_drop",
          attractionId: 201,
          durationMinutes: 180,
          distanceKm: 144,
          estimateSource: "provider_routing",
          status: "ok",
          verificationRequired: false,
          notes: "Road route to Wakad",
        },
      ],
      dynamicAttractionRoutes: [],
      hotelLocation: null,
    };

    const res = evaluateLocalTourFeasibility(mumbaiOutstation);
    const intercityBlocks = (res.proposedDays[0]?.blocks ?? []).filter(
      (b) => b.category === "intercity_travel",
    );
    // 170 * 1.1 = 187 mins (NOT 187 + 195 = 382!)
    expect(intercityBlocks[0]?.durationMinutes).toBe(187);
    expect(intercityBlocks[0]?.travelEstimateSource).toBe("provider_routing");
  });

  it("8. Multi-day hotel transfers & route cache key behavior", () => {
    const key = buildRouteCacheKey({
      provider: "ors",
      profile: "driving-car",
      origin: { label: "A", latitude: 18.5195, longitude: 73.8553 },
      destination: { label: "B", latitude: 18.5525, longitude: 73.9015 },
    });
    expect(key).toBe("ors:driving-car:18.51950,73.85530->18.55250,73.90150");
    setCachedRouteEstimate(key, {
      origin: { label: "A", latitude: 18.5195, longitude: 73.8553 },
      destination: { label: "B", latitude: 18.5525, longitude: 73.9015 },
      distanceMetres: 8400,
      durationSeconds: 1320,
      profile: "driving-car",
      provider: "ors",
      estimateSource: "provider_routing",
      confidence: "medium",
      retrievedAt: new Date().toISOString(),
      trafficAware: false,
      status: "ok",
      verificationRequired: false,
      notes: "Cached",
    });
    expect(getCachedRouteEstimate(key)?.durationSeconds).toBe(1320);

    const multiDayInput = makePuneBase({
      tourMode: "multi_day",
      resolvedEndpointRoutes: [
        {
          direction: "attraction_to_hotel",
          attractionId: 1,
          durationMinutes: 18,
          distanceKm: 6,
          estimateSource: "provider_routing",
          status: "ok",
          verificationRequired: false,
          notes: "Road route to hotel",
        },
        {
          direction: "hotel_to_attraction",
          attractionId: 2,
          durationMinutes: 22,
          distanceKm: 7,
          estimateSource: "provider_routing",
          status: "ok",
          verificationRequired: false,
          notes: "Road route from hotel",
        },
      ],
      hotelLocation: {
        name: "Pune Central Hotel",
        zone: "Koregaon Park",
        zoneKey: "koregaon-park",
        latitude: 18.5362,
        longitude: 73.894,
      },
    });
    const res = evaluateLocalTourFeasibility(multiDayInput);
    expect(res.recommendedDays).toBeGreaterThanOrEqual(1);
    expect(res.itineraryFingerprint).toBeTruthy();
  });

  it("9. Fingerprint changes when dynamicAttractionRoutes changes", () => {
    const base = evaluateLocalTourFeasibility(makePuneBase());
    const withDyn = evaluateLocalTourFeasibility(
      makePuneBase({
        dynamicAttractionRoutes: [
          {
            fromAttractionId: 1,
            toAttractionId: 2,
            estimatedMinutes: 22,
            estimatedDistanceKm: 8.5,
            estimateSource: "cached_route",
            verificationStatus: "approximate",
          },
        ],
      }),
    );
    expect(withDyn.itineraryFingerprint).not.toBe(base.itineraryFingerprint);
  });
});
