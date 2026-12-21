import "dotenv/config";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  normalizeZoneKey,
  type FeasibilityInput,
} from "../../contracts/local-tour-customizer.js";
import {
  hasConfirmedCoordinates,
  normalizedLocationSchema,
} from "../../contracts/location-services.js";
import { evaluateLocalTourFeasibility } from "../lib/local-tour-scheduler/index.js";
import { computeFeasibilityFingerprint } from "../lib/local-tour-scheduler/fingerprint.js";
import { resolvePlanningPolicy } from "../lib/local-tour-scheduler/policy.js";
import { redactSensitiveText } from "../lib/location-services/errors.js";
import {
  clearLocationDeduplicationCache,
  deduplicateRequest,
} from "../lib/location-services/request-deduplication.js";
import {
  assertCircuitClosed,
  recordProviderFailure,
  recordProviderSuccess,
  resetLocationCircuitBreaker,
} from "../lib/location-services/quota-manager.js";
import { OrsGeocodingProvider } from "../lib/location-services/providers/ors/geocoding.js";
import { OrsRoutingProvider } from "../lib/location-services/providers/ors/routing.js";
import { locationRouter } from "./location.js";
import type { TrpcContext } from "../context.js";

function makePublicCtx(ip = "10.20.30.40"): TrpcContext {
  return {
    req: new Request("http://127.0.0.1:3105/api/trpc", {
      headers: { "x-forwarded-for": ip },
    }),
    resHeaders: new Headers(),
    user: undefined,
  };
}

function buildPuneDarshanInput(
  overrides?: Partial<FeasibilityInput>,
): FeasibilityInput {
  return {
    packageId: 901,
    destination: "Pune",
    destinationKey: "pune",
    destinationTimezone: "Asia/Kolkata",
    maxDurationDays: 2,
    selectedAttractionIds: [101, 102],
    mustVisitAttractionIds: [],
    attractions: [
      {
        attractionId: 101,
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
        attractionId: 102,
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
    pickupLocation: "Kothrud, Pune",
    dropCity: "Pune",
    dropLocation: "Kothrud, Pune",
    adults: 2,
    children: 0,
    childAges: [],
    seniorCitizens: 0,
    travelPace: "balanced",
    tourMode: "one_day",
    planningPolicy: {
      ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
    },
    zoneTravelTimes: [
      {
        fromZoneKey: normalizeZoneKey("Old Pune City"),
        toZoneKey: normalizeZoneKey("Kalyani Nagar & Yerwada"),
        estimatedMinutes: 25,
        estimatedDistanceKm: 8,
        estimateSource: "admin_configured",
        verificationStatus: "agency_verified",
      },
    ],
    attractionTravelTimes: [],
    intercityTravelTimes: [],
    resolvedEndpointRoutes: [],
    hotelLocation: null,
    ...overrides,
  };
}

describe("Phase LT-R1: Location Services & Zero-Minute Travel Bug Fix", () => {
  const originalOrsKey = process.env.ORS_API_KEY;

  beforeEach(() => {
    clearLocationDeduplicationCache();
    resetLocationCircuitBreaker();
  });

  afterEach(() => {
    if (originalOrsKey === undefined) {
      delete process.env.ORS_API_KEY;
    } else {
      process.env.ORS_API_KEY = originalOrsKey;
    }
    vi.restoreAllMocks();
  });

  it("1. validates NormalizedLocation schema & hasConfirmedCoordinates", () => {
    const valid = normalizedLocationSchema.parse({
      enteredAddress: "Kothrud Stand, Pune",
      formattedAddress: "Kothrud Stand, Pune, Maharashtra, India",
      latitude: 18.5074,
      longitude: 73.8077,
      providerName: "ors",
      providerLocationId: "osm:way:123",
      source: "autocomplete",
      precision: "exact",
      confidence: "high",
      customerConfirmed: true,
      resolvedAt: new Date().toISOString(),
      locality: "Kothrud",
      city: "Pune",
      postalCode: "411038",
    });
    expect(hasConfirmedCoordinates(valid)).toBe(true);
    expect(
      hasConfirmedCoordinates({
        ...valid,
        latitude: null,
        longitude: null,
        source: "manual_unverified",
      }),
    ).toBe(false);
    expect(() =>
      normalizedLocationSchema.parse({
        ...valid,
        latitude: 95,
      }),
    ).toThrow();
  });

  it("2. OrsGeocodingProvider parses Pelias [lon, lat] into { latitude, longitude } & respects pickupCity bias", async () => {
    process.env.ORS_API_KEY = "test-ors-secret";
    let capturedUrl = "";
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          features: [
            {
              geometry: { type: "Point", coordinates: [73.8077, 18.5074] },
              properties: {
                gid: "osm:node:111",
                name: "Kothrud",
                label: "Kothrud, Pune, Maharashtra, India",
                locality: "Pune",
                neighbourhood: "Kothrud",
                region: "Maharashtra",
                country: "India",
                postalcode: "411038",
                layer: "neighbourhood",
                confidence: 0.92,
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const provider = new OrsGeocodingProvider({
      fetchImpl: fetchMock,
      skipQuota: true,
    });
    const suggestions = await provider.autocomplete({
      query: "Kothrud",
      pickupCity: "Pune",
      limit: 5,
    });

    expect(capturedUrl).toContain("focus.point.lat=18.5204");
    expect(capturedUrl).toContain("focus.point.lon=73.8567");
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]?.latitude).toBe(18.5074);
    expect(suggestions[0]?.longitude).toBe(73.8077);
  });

  it("3. OrsGeocodingProvider handles empty results & reverse geocoding", async () => {
    process.env.ORS_API_KEY = "test-ors-secret";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ features: [] }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            features: [
              {
                geometry: { type: "Point", coordinates: [73.8553, 18.5195] },
                properties: {
                  gid: "osm:way:222",
                  name: "Shaniwar Wada",
                  label: "Shaniwar Wada, Pune, India",
                  locality: "Pune",
                  layer: "venue",
                  confidence: 0.88,
                },
              },
            ],
          }),
          { status: 200 },
        ),
      ) as unknown as typeof fetch;

    const provider = new OrsGeocodingProvider({
      fetchImpl: fetchMock,
      skipQuota: true,
    });
    const empty = await provider.autocomplete({ query: "zzzzunknown" });
    expect(empty).toEqual([]);

    const rev = await provider.reverseGeocode({
      latitude: 18.5195,
      longitude: 73.8553,
    });
    expect(rev[0]?.latitude).toBe(18.5195);
    expect(rev[0]?.longitude).toBe(73.8553);
    expect(rev[0]?.source).toBe("browser_geolocation");
  });

  it("4. OrsGeocodingProvider handles 401, 429, malformed JSON, and redacts secrets", async () => {
    process.env.ORS_API_KEY = "secret-abc-123";

    const provider401 = new OrsGeocodingProvider({
      fetchImpl: vi.fn(
        async () => new Response("Unauthorized", { status: 401 }),
      ) as unknown as typeof fetch,
      skipQuota: true,
    });
    await expect(
      provider401.geocode({ address: "Kothrud, Pune" }),
    ).rejects.toMatchObject({ code: "AUTH_ERROR" });

    resetLocationCircuitBreaker();

    const provider429 = new OrsGeocodingProvider({
      fetchImpl: vi.fn(
        async () => new Response("Too Many Requests", { status: 429 }),
      ) as unknown as typeof fetch,
      skipQuota: true,
    });
    await expect(
      provider429.geocode({ address: "Kothrud, Pune" }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });

    resetLocationCircuitBreaker();

    const providerBadJson = new OrsGeocodingProvider({
      fetchImpl: vi.fn(
        async () => new Response("{not-json", { status: 200 }),
      ) as unknown as typeof fetch,
      skipQuota: true,
    });
    await expect(
      providerBadJson.geocode({ address: "Kothrud, Pune" }),
    ).rejects.toMatchObject({ code: "PROVIDER_UNAVAILABLE" });

    expect(
      redactSensitiveText("Error with api_key=secret-abc-123 & Authorization=xyz"),
    ).not.toContain("secret-abc-123");
  });

  it("5. OrsRoutingProvider sends [longitude, latitude] order and handles null unreachable cells", async () => {
    process.env.ORS_API_KEY = "test-ors-secret";
    let sentLocations: number[][] | undefined;
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, init?: RequestInit) => {
        const parsed = JSON.parse(String(init?.body ?? "{}")) as {
          locations?: number[][];
        };
        sentLocations = parsed.locations;
        return new Response(
          JSON.stringify({
            durations: [[1320, null]],
            distances: [[8400, null]],
          }),
          { status: 200 },
        );
      },
    ) as unknown as typeof fetch;

    const routing = new OrsRoutingProvider({
      fetchImpl: fetchMock,
      skipQuota: true,
    });
    const matrix = await routing.getMatrix({
      origins: [{ label: "Kothrud", latitude: 18.5074, longitude: 73.8077 }],
      destinations: [
        { label: "Shaniwar Wada", latitude: 18.5195, longitude: 73.8553 },
        { label: "Aga Khan Palace", latitude: 18.5525, longitude: 73.9015 },
      ],
      profile: "driving-car",
    });

    expect(sentLocations).toEqual([
      [73.8077, 18.5074],
      [73.8553, 18.5195],
      [73.9015, 18.5525],
    ]);
    expect(matrix.entries[0]?.[0]?.durationSeconds).toBe(1320);
    expect(matrix.entries[0]?.[0]?.status).toBe("ok");
    expect(matrix.entries[0]?.[1]?.status).toBe("unreachable");
    expect(matrix.entries[0]?.[1]?.durationSeconds).toBeNull();
  });

  it("6. request deduplication shares in-flight promises and circuit breaker trips after failures", async () => {
    let calls = 0;
    const [a, b] = await Promise.all([
      deduplicateRequest("k1", 5000, async () => {
        calls++;
        return "ok";
      }),
      deduplicateRequest("k1", 5000, async () => {
        calls++;
        return "ok";
      }),
    ]);
    expect(a).toBe("ok");
    expect(b).toBe("ok");
    expect(calls).toBe(1);

    for (let i = 0; i < 6; i++) recordProviderFailure();
    expect(() => assertCircuitClosed("ors")).toThrowError(/temporarily paused/i);
    recordProviderSuccess();
    expect(() => assertCircuitClosed("ors")).not.toThrow();
  });

  it("7. locationRouter degrades gracefully when ORS_API_KEY is missing and validates coordinates", async () => {
    delete process.env.ORS_API_KEY;
    const caller = locationRouter.createCaller(makePublicCtx("10.50.60.70"));

    const ac = await caller.autocomplete({
      query: "Kothrud",
      pickupCity: "Pune",
    });
    expect(ac.serviceAvailable).toBe(false);
    expect(ac.suggestions).toEqual([]);
    expect(ac.attribution).toContain("OpenRouteService");

    await expect(
      caller.reverseGeocode({ latitude: 120, longitude: 73.85 }),
    ).rejects.toThrow();
  });

  it("8. ZERO-MINUTE BUG REGRESSION: unknown same-city pickup/drop NEVER produces comfortable 0m", () => {
    const input = buildPuneDarshanInput({
      attractions: buildPuneDarshanInput().attractions.map((a) => ({
        ...a,
        latitude: null,
        longitude: null,
      })),
    });
    const res = evaluateLocalTourFeasibility(input);
    const blocks = res.proposedDays[0]?.blocks ?? [];
    const pickupTransfer = blocks.find(
      (b) => b.category === "local_travel" && b.title.includes("Transfer from"),
    );

    expect(pickupTransfer?.travelEstimateMissing).toBe(true);
    expect(res.agencyVerificationRequired).toBe(true);
    expect(res.feasibilityStatus).toBe("requires_agency_verification");
    expect(res.feasibilityStatus).not.toBe("comfortable");
  });

  it("9. Pune pickup -> Shaniwar Wada & final attraction -> Pune drop resolve > 0m via Haversine fallback when coords exist", () => {
    const input = buildPuneDarshanInput({
      pickupResolvedLocation: {
        enteredAddress: "Kothrud, Pune",
        formattedAddress: "Kothrud, Pune",
        latitude: 18.5074,
        longitude: 73.8077,
        providerName: "ors",
        providerLocationId: "osm:1",
        source: "autocomplete",
        precision: "exact",
        confidence: "high",
        customerConfirmed: true,
        resolvedAt: new Date().toISOString(),
        city: "Pune",
        locality: "Kothrud",
        postalCode: "411038",
      },
      dropResolvedLocation: {
        enteredAddress: "Kothrud, Pune",
        formattedAddress: "Kothrud, Pune",
        latitude: 18.5074,
        longitude: 73.8077,
        providerName: "ors",
        providerLocationId: "osm:1",
        source: "autocomplete",
        precision: "exact",
        confidence: "high",
        customerConfirmed: true,
        resolvedAt: new Date().toISOString(),
        city: "Pune",
        locality: "Kothrud",
        postalCode: "411038",
      },
    });

    const res = evaluateLocalTourFeasibility(input);
    const blocks = res.proposedDays[0]?.blocks ?? [];
    const pickupTransfer = blocks.find(
      (b) =>
        b.category === "local_travel" &&
        b.title.includes("Transfer from Kothrud, Pune"),
    );
    const dropTransfer = blocks.find(
      (b) =>
        b.category === "local_travel" && b.title.includes("to Kothrud, Pune"),
    );

    expect(pickupTransfer).toBeDefined();
    expect(pickupTransfer!.durationMinutes).toBeGreaterThan(0);
    expect(pickupTransfer!.travelEstimateMissing).toBe(false);
    expect(dropTransfer).toBeDefined();
    expect(dropTransfer!.durationMinutes).toBeGreaterThan(0);
    expect(dropTransfer!.travelEstimateMissing).toBe(false);
  });

  it("10. provider_routing resolvedEndpointRoutes resolves > 0m and genuine <=30m same_location resolves 0m", () => {
    const providerInput = buildPuneDarshanInput({
      resolvedEndpointRoutes: [
        {
          direction: "pickup_to_attraction",
          attractionId: 101,
          durationMinutes: 22,
          distanceKm: 8.4,
          estimateSource: "provider_routing",
          status: "ok",
          verificationRequired: false,
          notes: "Road route from Kothrud",
        },
        {
          direction: "attraction_to_drop",
          attractionId: 102,
          durationMinutes: 30,
          distanceKm: 11.2,
          estimateSource: "provider_routing",
          status: "ok",
          verificationRequired: false,
          notes: "Road route to Kothrud",
        },
      ],
    });
    const resProvider = evaluateLocalTourFeasibility(providerInput);
    const firstTravel = resProvider.proposedDays[0]?.blocks.find(
      (b) => b.category === "local_travel",
    );
    expect(firstTravel?.durationMinutes).toBeGreaterThan(0);
    expect(firstTravel?.travelEstimateSource).toBe("provider_routing");
    expect(firstTravel?.travelEstimateMissing).toBe(false);

    // Genuine same-location (within 30m of Shaniwar Wada)
    const sameLocInput = buildPuneDarshanInput({
      selectedAttractionIds: [101],
      pickupResolvedLocation: {
        enteredAddress: "Shaniwar Wada Gate, Pune",
        formattedAddress: "Shaniwar Wada Gate, Pune",
        latitude: 18.5195,
        longitude: 73.8553,
        providerName: "ors",
        providerLocationId: "osm:sw",
        source: "autocomplete",
        precision: "exact",
        confidence: "high",
        customerConfirmed: true,
        resolvedAt: new Date().toISOString(),
        city: "Pune",
        locality: "Shaniwar Peth",
        landmark: "Shaniwar Wada",
        postalCode: "411030",
      },
      dropResolvedLocation: {
        enteredAddress: "Shaniwar Wada Gate, Pune",
        formattedAddress: "Shaniwar Wada Gate, Pune",
        latitude: 18.5195,
        longitude: 73.8553,
        providerName: "ors",
        providerLocationId: "osm:sw",
        source: "autocomplete",
        precision: "exact",
        confidence: "high",
        customerConfirmed: true,
        resolvedAt: new Date().toISOString(),
        city: "Pune",
        locality: "Shaniwar Peth",
        landmark: "Shaniwar Wada",
        postalCode: "411030",
      },
    });
    const resSame = evaluateLocalTourFeasibility(sameLocInput);
    const sameTransfer = resSame.proposedDays[0]?.blocks.find(
      (b) => b.category === "local_travel",
    );
    expect(sameTransfer).toBeUndefined();
    expect(resSame.agencyVerificationRequired).toBe(false);
    expect(resSame.feasibilityStatus).toBe("comfortable");
  });

  it("11. Fingerprint changes when resolved coordinates or endpoint routes change", () => {
    const baseInput = buildPuneDarshanInput();
    const policy = resolvePlanningPolicy({
      planningPolicy: baseInput.planningPolicy,
      maxDurationDays: baseInput.maxDurationDays,
      travelPace: baseInput.travelPace,
      children: baseInput.children,
      seniorCitizens: baseInput.seniorCitizens,
    });
    const baseEval = evaluateLocalTourFeasibility(baseInput);
    const fp1 = computeFeasibilityFingerprint({
      input: baseInput,
      resolvedPolicy: policy,
      proposedDays: baseEval.proposedDays,
      recommendedDays: baseEval.recommendedDays,
      overnightNights: baseEval.overnightNights,
    });
    const fp1Repeat = computeFeasibilityFingerprint({
      input: baseInput,
      resolvedPolicy: policy,
      proposedDays: baseEval.proposedDays,
      recommendedDays: baseEval.recommendedDays,
      overnightNights: baseEval.overnightNights,
    });
    expect(fp1).toBe(fp1Repeat);

    const movedInput = buildPuneDarshanInput({
      pickupResolvedLocation: {
        enteredAddress: "Kothrud, Pune",
        formattedAddress: "Kothrud, Pune",
        latitude: 18.5074,
        longitude: 73.8077,
        providerName: "ors",
        providerLocationId: "osm:1",
        source: "autocomplete",
        precision: "exact",
        confidence: "high",
        customerConfirmed: true,
        resolvedAt: new Date().toISOString(),
        city: "Pune",
        locality: "Kothrud",
        postalCode: "411038",
      },
    });
    const movedEval = evaluateLocalTourFeasibility(movedInput);
    expect(movedEval.itineraryFingerprint).not.toBe(
      baseEval.itineraryFingerprint,
    );
  });

  it("12. Pune-origin outstation tour uses intercity travel without double-counting local endpoint travel", () => {
    const mumbaiInput: FeasibilityInput = {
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
      pickupLocation: "Kothrud, Pune",
      dropCity: "Pune",
      dropLocation: "Kothrud, Pune",
      adults: 2,
      children: 0,
      childAges: [],
      seniorCitizens: 0,
      travelPace: "balanced",
      tourMode: "one_day",
      planningPolicy: DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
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
      resolvedEndpointRoutes: [],
      hotelLocation: null,
    };

    const res = evaluateLocalTourFeasibility(mumbaiInput);
    const intercityBlocks = (res.proposedDays[0]?.blocks ?? []).filter(
      (b) => b.category === "intercity_travel",
    );
    expect(intercityBlocks.length).toBeGreaterThanOrEqual(2);
    expect(intercityBlocks[0]?.durationMinutes).toBe(195);
  });
});
