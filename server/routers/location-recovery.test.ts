import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizedLocationSchema } from "../../contracts/location-services.js";
import {
  DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  mergeWithDefaultPlanningPolicy,
} from "../../contracts/local-tour-customizer.js";
import { evaluateLocalTourFeasibility } from "../lib/local-tour-scheduler/index.js";
import {
  isLocalTourDynamicRoutingEnabled,
  isLocalTourCustomerPricingEnabled,
} from "../lib/env.js";
import {
  classifyLocationDiagnosticCode,
  extractSanitizedPgErrorDetails,
  LocationServiceError,
} from "../lib/location-services/errors.js";
import { callOrsApi } from "../lib/location-services/providers/ors/client.js";
import {
  isGeocodingProviderConfigured,
  isRoutingProviderConfigured,
} from "../lib/location-services/provider-factory.js";
import { resetLocationCircuitBreaker } from "../lib/location-services/quota-manager.js";

describe("Location Services Recovery & Provisional Timing", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    resetLocationCircuitBreaker();
    vi.restoreAllMocks();
  });

  it("treats LOCAL_TOUR_DYNAMIC_ROUTING_ENABLED case-insensitively and decouples routing from geocoding", () => {
    process.env.LOCAL_TOUR_DYNAMIC_ROUTING_ENABLED = "True";
    process.env.LOCAL_TOUR_CUSTOMER_PRICING_ENABLED = "TRUE";
    process.env.LOCAL_TOUR_ROUTING_PROVIDER = "ors";
    process.env.ORS_API_KEY = "test-key-value";

    expect(isLocalTourDynamicRoutingEnabled()).toBe(true);
    expect(isLocalTourCustomerPricingEnabled()).toBe(true);
    expect(isGeocodingProviderConfigured()).toBe(true);
    expect(isRoutingProviderConfigured()).toBe(true);

    process.env.LOCAL_TOUR_DYNAMIC_ROUTING_ENABLED = "false";
    expect(isRoutingProviderConfigured()).toBe(false);
    expect(isGeocodingProviderConfigured()).toBe(true);
  });

  it("classifies ORS HTTP failures into structured diagnostic codes without exposing secrets", async () => {
    process.env.ORS_API_KEY = "super-secret-ors-key-1234567890";

    const mockFetchStatus = (status: number) =>
      vi.fn(async () => ({
        ok: status >= 200 && status < 300,
        status,
        headers: new Headers({ "retry-after": "30" }),
        json: async () => ({}),
      })) as unknown as typeof fetch;

    await expect(
      callOrsApi({
        method: "GET",
        url: "https://api.heigit.org/pelias/v1/autocomplete?text=Wakad",
        fetchImpl: mockFetchStatus(401),
        skipQuota: true,
      }),
    ).rejects.toMatchObject({
      code: "PROVIDER_AUTHENTICATION_FAILED",
      httpStatus: 401,
    });

    await expect(
      callOrsApi({
        method: "GET",
        url: "https://api.heigit.org/pelias/v1/autocomplete?text=Wakad",
        fetchImpl: mockFetchStatus(410),
        skipQuota: true,
      }),
    ).rejects.toMatchObject({
      code: "PROVIDER_ENDPOINT_INVALID",
      httpStatus: 410,
    });

    await expect(
      callOrsApi({
        method: "GET",
        url: "https://api.heigit.org/pelias/v1/autocomplete?text=Wakad",
        fetchImpl: mockFetchStatus(429),
        skipQuota: true,
      }),
    ).rejects.toMatchObject({
      code: "PROVIDER_RATE_LIMITED",
      httpStatus: 429,
    });

    const missingKeyErr = new LocationServiceError(
      "PROVIDER_NOT_CONFIGURED",
      "Missing key",
    );
    expect(classifyLocationDiagnosticCode(missingKeyErr)).toBe(
      "PROVIDER_NOT_CONFIGURED",
    );
  });

  it("does not fabricate 07:00-07:00 or 150m waiting when pickup travel duration is unknown", () => {
    const policy = mergeWithDefaultPlanningPolicy({
      ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
    });

    const result = evaluateLocalTourFeasibility({
      packageId: 722,
      destination: "Pune",
      destinationKey: "pune",
      destinationTimezone: "Asia/Kolkata",
      pickupCity: "Pune",
      pickupLocation: "Wakad, Pune",
      dropCity: "Pune",
      dropLocation: "Wakad, Pune",
      pickupResolvedLocation: {
        enteredAddress: "Wakad, Pune",
        formattedAddress: "Wakad, Pune",
        latitude: 18.5913,
        longitude: 73.7389,
        providerName: "openstreetmap",
        providerLocationId: null,
        source: "map_pin",
        precision: "exact",
        confidence: "high",
        customerConfirmed: true,
        accuracyMetres: 15,
        verificationRequired: false,
        resolvedAt: new Date().toISOString(),
      },
      dropResolvedLocation: null,
      travelDate: "2026-12-26",
      preferredPickupTime: "07:00",
      adults: 2,
      children: 0,
      tourMode: "one_day",
      maxDurationDays: 1,
      planningPolicy: policy,
      selectedAttractionIds: [1],
      mustVisitAttractionIds: [],
      attractions: [
        {
          attractionId: 1,
          name: "Shaniwar Wada",
          destination: "Pune",
          destinationKey: "pune",
          zone: "Central Pune",
          zoneKey: "central_pune",
          estimatedVisitMinutes: 60,
          visitDurationOverrideMinutes: null,
          openingTime: "09:30",
          closingTime: "17:30",
          openingHoursMode: "fixed_hours",
          weeklyClosureDays: [],
          recommendedVisitTime: "morning",
          walkingIntensity: "low",
          indicativeEntryFeePaise: 2500,
          latitude: null,
          longitude: null,
          roadAccessLatitude: null,
          roadAccessLongitude: null,
          roadAccessLabel: null,
          sameStopGroupKey: null,
          transportMode: "road",
          displayOrder: 1,
          isActive: true,
        },
      ],
      zoneTravelTimes: [],
      attractionTravelTimes: [],
      intercityTravelTimes: [],
      // No resolvedEndpointRoutes -> pickup_to_attraction is missing!
      resolvedEndpointRoutes: [],
    });

    const day1 = result.proposedDays[0];
    expect(day1).toBeDefined();
    const waitBlock = day1!.blocks.find((b) =>
      b.title.includes("Wait for Shaniwar Wada opening"),
    );
    expect(waitBlock).toBeUndefined();
    const pickupBlock = day1!.blocks.find((b) =>
      b.title.includes("Transfer from Wakad, Pune"),
    );
    expect(pickupBlock?.travelEstimateMissing).toBe(true);
    expect(pickupBlock?.timingProvisional).toBe(true);
    expect(
      day1!.warnings.some((w) => w.includes("provisional pending travel-time")),
    ).toBe(true);
  });

  it("validates map_pin normalized locations with accuracyMetres and verificationRequired", () => {
    const parsed = normalizedLocationSchema.parse({
      enteredAddress: "Pinned Location (18.59130, 73.73890)",
      formattedAddress: "Wakad, Pune, MH",
      latitude: 18.5913,
      longitude: 73.7389,
      providerName: "openstreetmap",
      providerLocationId: null,
      source: "map_pin",
      precision: "exact",
      confidence: "high",
      customerConfirmed: true,
      accuracyMetres: 18,
      verificationRequired: false,
      resolvedAt: new Date().toISOString(),
    });
    expect(parsed.source).toBe("map_pin");
    expect(parsed.accuracyMetres).toBe(18);
  });

  it("overrides static 180m Mahabaleshwar corridor with dynamic pickup/drop routes and updates fingerprint", () => {
    const policy = mergeWithDefaultPlanningPolicy(DEFAULT_LOCAL_TOUR_PLANNING_POLICY);

    const buildMahabaleshwarEval = (params: {
      pickupLat: number;
      pickupLon: number;
      outboundMins: number | null;
      outboundKm: number | null;
      returnMins: number | null;
      returnKm: number | null;
      useProviderRouting: boolean;
    }) =>
      evaluateLocalTourFeasibility({
        packageId: 717,
        destination: "Mahabaleshwar & Panchgani",
        destinationKey: "mahabaleshwar",
        destinationTimezone: "Asia/Kolkata",
        pickupCity: "Pune",
        pickupLocation: `Pinned (${params.pickupLat}, ${params.pickupLon})`,
        dropCity: "Pune",
        dropLocation: "Katraj, Pune",
        pickupResolvedLocation: {
          enteredAddress: `Pinned (${params.pickupLat}, ${params.pickupLon})`,
          formattedAddress: `Pinned (${params.pickupLat}, ${params.pickupLon})`,
          latitude: params.pickupLat,
          longitude: params.pickupLon,
          providerName: "openstreetmap",
          providerLocationId: null,
          source: "map_pin",
          precision: "exact",
          confidence: "high",
          customerConfirmed: true,
          accuracyMetres: 12,
          verificationRequired: false,
          resolvedAt: new Date().toISOString(),
        },
        dropResolvedLocation: {
          enteredAddress: "Katraj, Pune",
          formattedAddress: "Katraj, Pune",
          latitude: 18.4575,
          longitude: 73.8677,
          providerName: "openstreetmap",
          providerLocationId: null,
          source: "map_pin",
          precision: "exact",
          confidence: "high",
          customerConfirmed: true,
          accuracyMetres: 15,
          verificationRequired: false,
          resolvedAt: new Date().toISOString(),
        },
        travelDate: "2026-12-28",
        preferredPickupTime: "07:00",
        adults: 2,
        children: 0,
        tourMode: "one_day",
        maxDurationDays: 2,
        planningPolicy: policy,
        selectedAttractionIds: [952],
        mustVisitAttractionIds: [],
        attractions: [
          {
            attractionId: 952,
            name: "Parsi Point",
            destination: "Mahabaleshwar & Panchgani",
            destinationKey: "mahabaleshwar",
            zone: "Panchgani",
            zoneKey: "panchgani",
            estimatedVisitMinutes: 45,
            visitDurationOverrideMinutes: null,
            openingTime: "06:00",
            closingTime: "19:00",
            openingHoursMode: "fixed_hours",
            weeklyClosureDays: [],
            recommendedVisitTime: "morning",
            walkingIntensity: "low",
            indicativeEntryFeePaise: 0,
            latitude: 17.9194,
            longitude: 73.8017,
            roadAccessLatitude: null,
            roadAccessLongitude: null,
            roadAccessLabel: null,
            sameStopGroupKey: null,
            transportMode: "road",
            displayOrder: 1,
            isActive: true,
          },
        ],
        zoneTravelTimes: [],
        attractionTravelTimes: [],
        intercityTravelTimes: [
          {
            originCityKey: "pune",
            destinationKey: "mahabaleshwar",
            destinationEntryZoneKey: "panchgani",
            estimatedMinutes: 180,
            estimatedDistanceKm: 110,
            estimateSource: "admin_configured",
            verificationStatus: "agency_verified",
          },
        ],
        resolvedEndpointRoutes: params.useProviderRouting
          ? [
              {
                direction: "pickup_to_attraction",
                attractionId: 952,
                durationMinutes: params.outboundMins,
                distanceKm: params.outboundKm,
                estimateSource: "provider_routing",
                status: "ok",
                verificationRequired: false,
              },
              {
                direction: "attraction_to_drop",
                attractionId: 952,
                durationMinutes: params.returnMins,
                distanceKm: params.returnKm,
                estimateSource: "provider_routing",
                status: "ok",
                verificationRequired: false,
              },
            ]
          : [],
      });

    const evalWakad = buildMahabaleshwarEval({
      pickupLat: 18.5913,
      pickupLon: 73.7389,
      outboundMins: 123,
      outboundKm: 115,
      returnMins: 96,
      returnKm: 98,
      useProviderRouting: true,
    });
    const evalHadapsar = buildMahabaleshwarEval({
      pickupLat: 18.5089,
      pickupLon: 73.9272,
      outboundMins: 105,
      outboundKm: 107.6,
      returnMins: 96,
      returnKm: 98,
      useProviderRouting: true,
    });
    const evalFallback = buildMahabaleshwarEval({
      pickupLat: 18.5913,
      pickupLon: 73.7389,
      outboundMins: null,
      outboundKm: null,
      returnMins: null,
      returnKm: null,
      useProviderRouting: false,
    });

    const outWakad = evalWakad.proposedDays[0]!.blocks.find((b) =>
      b.category === "intercity_travel" && b.title.includes("Parsi Point"),
    );
    const outHadapsar = evalHadapsar.proposedDays[0]!.blocks.find((b) =>
      b.category === "intercity_travel" && b.title.includes("Parsi Point"),
    );
    const outFallback = evalFallback.proposedDays[0]!.blocks.find((b) =>
      b.category === "intercity_travel" && b.title.includes("Parsi Point"),
    );

    expect(outWakad?.durationMinutes).toBe(148); // 123 * 1.20
    expect(outWakad?.estimatedDistanceKm).toBe(115);
    expect(outWakad?.travelEstimateSource).toBe("provider_routing");
    expect(outHadapsar?.durationMinutes).toBe(126); // 105 * 1.20
    expect(outHadapsar?.estimatedDistanceKm).toBe(107.6);
    expect(evalWakad.itineraryFingerprint).not.toBe(
      evalHadapsar.itineraryFingerprint,
    );
    // Fallback with confirmed coordinates uses coordinate_estimate rather than static 180m
    expect(outFallback?.travelEstimateSource).toBe("coordinate_estimate");
    expect(outFallback?.durationMinutes).not.toBe(180);
  });

  it("extracts sanitized PostgreSQL SQLSTATE details without leaking credentials", () => {
    const pgErr = Object.assign(
      new Error(
        "Failed query: insert into public_rate_limits ... postgresql://user:secretpass@db.example.com:5432/postgres",
      ),
      { code: "42P10" },
    );
    const details = extractSanitizedPgErrorDetails(pgErr);
    expect(details.sqlState).toBe("42P10");
    expect(details.isTimeout).toBe(false);
    expect(details.message).not.toContain("secretpass");
    expect(details.message).toContain("[REDACTED_DSN]");
  });
});
