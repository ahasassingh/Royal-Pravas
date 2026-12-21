import type {
  NormalizedRouteEndpoint,
  NormalizedRouteEstimate,
} from "../../../../../contracts/location-services.js";
import { getOrsRoutingBaseUrl } from "../../../env.js";
import { LOCATION_SERVICE_CONFIG } from "../../config.js";
import { LocationServiceError } from "../../errors.js";
import { deduplicateRequest } from "../../request-deduplication.js";
import type {
  RouteMatrixRequest,
  RouteMatrixResult,
  RouteRequest,
  RoutingProvider,
} from "../../types.js";
import { callOrsApi } from "./client.js";
import {
  orsDirectionsResponseSchema,
  orsMatrixResponseSchema,
} from "./schemas.js";

function haversineMetres(
  a: NormalizedRouteEndpoint,
  b: NormalizedRouteEndpoint,
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function validateEndpoint(ep: NormalizedRouteEndpoint, role: string) {
  if (
    !Number.isFinite(ep.latitude) ||
    !Number.isFinite(ep.longitude) ||
    ep.latitude < -90 ||
    ep.latitude > 90 ||
    ep.longitude < -180 ||
    ep.longitude > 180
  ) {
    throw new LocationServiceError(
      "INVALID_COORDINATES",
      `Invalid ${role} coordinates.`,
      { provider: "ors" },
    );
  }
}

export class OrsRoutingProvider implements RoutingProvider {
  readonly name = "ors";
  private readonly fetchImpl?: typeof fetch;
  private readonly skipQuota?: boolean;

  constructor(options?: { fetchImpl?: typeof fetch; skipQuota?: boolean }) {
    this.fetchImpl = options?.fetchImpl;
    this.skipQuota = options?.skipQuota;
  }

  async getRoute(request: RouteRequest): Promise<NormalizedRouteEstimate> {
    validateEndpoint(request.origin, "origin");
    validateEndpoint(request.destination, "destination");
    const nowIso = new Date().toISOString();

    if (
      haversineMetres(request.origin, request.destination) <=
      LOCATION_SERVICE_CONFIG.sameLocationThresholdMetres
    ) {
      return {
        origin: request.origin,
        destination: request.destination,
        distanceMetres: 0,
        durationSeconds: 0,
        profile: "driving-car",
        provider: "ors",
        estimateSource: "provider_routing",
        confidence: "high",
        retrievedAt: nowIso,
        trafficAware: false,
        status: "same_location",
        verificationRequired: false,
        notes: "Origin and destination represent the same physical location.",
      };
    }

    const dedupKey = `route:${request.origin.latitude.toFixed(5)},${request.origin.longitude.toFixed(5)}->${request.destination.latitude.toFixed(5)},${request.destination.longitude.toFixed(5)}`;

    return deduplicateRequest(
      dedupKey,
      LOCATION_SERVICE_CONFIG.dedupCacheTtlMs,
      async () => {
        const url = `${getOrsRoutingBaseUrl()}/directions/driving-car/json`;
        const raw = await callOrsApi({
          method: "POST",
          url,
          body: {
            coordinates: [
              [request.origin.longitude, request.origin.latitude],
              [request.destination.longitude, request.destination.latitude],
            ],
          },
          fetchImpl: this.fetchImpl,
          skipQuota: this.skipQuota,
        });

        const parsed = orsDirectionsResponseSchema.safeParse(raw);
        if (!parsed.success) {
          throw new LocationServiceError(
            "MALFORMED_RESPONSE",
            "Malformed directions response from OpenRouteService.",
            { provider: "ors" },
          );
        }

        const summary = parsed.data.routes[0]?.summary;
        if (
          !summary ||
          summary.duration === null ||
          summary.duration === undefined ||
          summary.distance === null ||
          summary.distance === undefined
        ) {
          return {
            origin: request.origin,
            destination: request.destination,
            distanceMetres: null,
            durationSeconds: null,
            profile: "driving-car",
            provider: "ors",
            estimateSource: "unknown",
            confidence: "low",
            retrievedAt: nowIso,
            trafficAware: false,
            status: "unreachable",
            verificationRequired: true,
            notes: "Route could not be resolved by OpenRouteService.",
          };
        }

        return {
          origin: request.origin,
          destination: request.destination,
          distanceMetres: Math.round(summary.distance),
          durationSeconds: Math.round(summary.duration),
          profile: "driving-car",
          provider: "ors",
          estimateSource: "provider_routing",
          confidence: "medium",
          retrievedAt: nowIso,
          trafficAware: false,
          status: "ok",
          verificationRequired: false,
          notes: "Standard road routing via OpenRouteService (non-traffic-aware).",
        };
      },
    );
  }

  async getMatrix(request: RouteMatrixRequest): Promise<RouteMatrixResult> {
    if (request.origins.length === 0 || request.destinations.length === 0) {
      return {
        provider: "ors",
        profile: "driving-car",
        retrievedAt: new Date().toISOString(),
        trafficAware: false,
        entries: [],
      };
    }

    request.origins.forEach((o, i) => validateEndpoint(o, `origin[${i}]`));
    request.destinations.forEach((d, i) =>
      validateEndpoint(d, `destination[${i}]`),
    );

    const allPoints = [...request.origins, ...request.destinations];
    const sources = request.origins.map((_, i) => i);
    const destinations = request.destinations.map(
      (_, i) => request.origins.length + i,
    );
    const nowIso = new Date().toISOString();

    const dedupKey = `matrix:${allPoints
      .map((p) => `${p.latitude.toFixed(4)},${p.longitude.toFixed(4)}`)
      .join("|")}:${sources.length}x${destinations.length}`;

    return deduplicateRequest(
      dedupKey,
      LOCATION_SERVICE_CONFIG.dedupCacheTtlMs,
      async () => {
        const url = `${getOrsRoutingBaseUrl()}/matrix/driving-car`;
        const raw = await callOrsApi({
          method: "POST",
          url,
          body: {
            locations: allPoints.map((p) => [p.longitude, p.latitude]),
            sources,
            destinations,
            metrics: ["distance", "duration"],
          },
          fetchImpl: this.fetchImpl,
          skipQuota: this.skipQuota,
        });

        const parsed = orsMatrixResponseSchema.safeParse(raw);
        if (!parsed.success || !parsed.data.durations) {
          throw new LocationServiceError(
            "MALFORMED_RESPONSE",
            "Malformed matrix response from OpenRouteService.",
            { provider: "ors" },
          );
        }

        const durations = parsed.data.durations;
        const distances = parsed.data.distances;

        const entries: NormalizedRouteEstimate[][] = request.origins.map(
          (origin, rIdx) =>
            request.destinations.map((dest, cIdx) => {
              if (
                haversineMetres(origin, dest) <=
                LOCATION_SERVICE_CONFIG.sameLocationThresholdMetres
              ) {
                return {
                  origin,
                  destination: dest,
                  distanceMetres: 0,
                  durationSeconds: 0,
                  profile: "driving-car",
                  provider: "ors",
                  estimateSource: "provider_routing",
                  confidence: "high",
                  retrievedAt: nowIso,
                  trafficAware: false,
                  status: "same_location",
                  verificationRequired: false,
                  notes: "Same physical location.",
                };
              }

              const dur = durations[rIdx]?.[cIdx] ?? null;
              const dist = distances?.[rIdx]?.[cIdx] ?? null;
              if (dur === null || dur === undefined) {
                return {
                  origin,
                  destination: dest,
                  distanceMetres: dist !== null ? Math.round(dist) : null,
                  durationSeconds: null,
                  profile: "driving-car",
                  provider: "ors",
                  estimateSource: "unknown",
                  confidence: "low",
                  retrievedAt: nowIso,
                  trafficAware: false,
                  status: "unreachable",
                  verificationRequired: true,
                  notes: "Route unreachable or unavailable in ORS matrix.",
                };
              }

              return {
                origin,
                destination: dest,
                distanceMetres: dist !== null ? Math.round(dist) : null,
                durationSeconds: Math.round(dur),
                profile: "driving-car",
                provider: "ors",
                estimateSource: "provider_routing",
                confidence: "medium",
                retrievedAt: nowIso,
                trafficAware: false,
                status: "ok",
                verificationRequired: false,
                notes: "Matrix road estimate via OpenRouteService (non-traffic-aware).",
              };
            }),
        );

        return {
          provider: "ors",
          profile: "driving-car",
          retrievedAt: nowIso,
          trafficAware: false,
          entries,
        };
      },
    );
  }
}
