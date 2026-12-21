import type {
  NormalizedRouteEndpoint,
  NormalizedRouteEstimate,
} from "../../../../../contracts/location-services.js";
import { getOrsRoutingBaseUrl } from "../../../env.js";
import { LOCATION_SERVICE_CONFIG } from "../../config.js";
import { LocationServiceError } from "../../errors.js";
import { deduplicateRequest } from "../../request-deduplication.js";
import {
  buildRouteCacheKey,
  getCachedRouteEstimate,
  setCachedRouteEstimate,
} from "../../route-cache.js";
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

function isConfirmedSameStop(
  a: NormalizedRouteEndpoint,
  b: NormalizedRouteEndpoint,
): boolean {
  if (
    a.stopGroupKey &&
    b.stopGroupKey &&
    a.stopGroupKey.trim().toLowerCase() === b.stopGroupKey.trim().toLowerCase()
  ) {
    return true;
  }
  if (
    a.sameStopConfirmed &&
    b.sameStopConfirmed &&
    haversineMetres(a, b) <= 5
  ) {
    return true;
  }
  return false;
}

const ORS_MATRIX_MAX_CHUNK_SIDE = 20;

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

    const nowIso = new Date().toISOString();
    const entries: NormalizedRouteEstimate[][] = request.origins.map((origin) =>
      request.destinations.map((dest) => {
        if (isConfirmedSameStop(origin, dest)) {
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
            notes: "Confirmed same physical stop; no vehicle movement required.",
          };
        }
        const cached = getCachedRouteEstimate(
          buildRouteCacheKey({
            provider: "ors",
            profile: "driving-car",
            origin,
            destination: dest,
          }),
        );
        if (cached) {
          return { ...cached, origin, destination: dest };
        }
        return {
          origin,
          destination: dest,
          distanceMetres: null,
          durationSeconds: null,
          profile: "driving-car",
          provider: "ors",
          estimateSource: "unknown",
          confidence: "low",
          retrievedAt: nowIso,
          trafficAware: false,
          status: "unavailable",
          verificationRequired: true,
          notes: "Pending matrix lookup.",
        };
      }),
    );

    // Collect uncached pairs and batch into <=20x20 chunks (<=40 locations per ORS call)
    const missingOriginIndices = new Set<number>();
    const missingDestIndices = new Set<number>();
    for (let r = 0; r < request.origins.length; r++) {
      for (let c = 0; c < request.destinations.length; c++) {
        if (entries[r]![c]!.status === "unavailable") {
          missingOriginIndices.add(r);
          missingDestIndices.add(c);
        }
      }
    }

    if (missingOriginIndices.size === 0 || missingDestIndices.size === 0) {
      return {
        provider: "ors",
        profile: "driving-car",
        retrievedAt: nowIso,
        trafficAware: false,
        entries,
      };
    }

    const origList = [...missingOriginIndices];
    const destList = [...missingDestIndices];

    for (let oStart = 0; oStart < origList.length; oStart += ORS_MATRIX_MAX_CHUNK_SIDE) {
      const oChunk = origList.slice(oStart, oStart + ORS_MATRIX_MAX_CHUNK_SIDE);
      for (let dStart = 0; dStart < destList.length; dStart += ORS_MATRIX_MAX_CHUNK_SIDE) {
        const dChunk = destList.slice(dStart, dStart + ORS_MATRIX_MAX_CHUNK_SIDE);

        // Deduplicate physical coordinates within chunk while maintaining index mappings
        const uniqueCoords: NormalizedRouteEndpoint[] = [];
        const coordKeyToIdx = new Map<string, number>();
        const registerPoint = (pt: NormalizedRouteEndpoint): number => {
          const key = `${pt.latitude.toFixed(6)},${pt.longitude.toFixed(6)}`;
          const existing = coordKeyToIdx.get(key);
          if (existing !== undefined) return existing;
          const idx = uniqueCoords.length;
          uniqueCoords.push(pt);
          coordKeyToIdx.set(key, idx);
          return idx;
        };

        const sourceIndices = oChunk.map((origIdx) =>
          registerPoint(request.origins[origIdx]!),
        );
        const destIndices = dChunk.map((destIdx) =>
          registerPoint(request.destinations[destIdx]!),
        );

        const dedupKey = `matrix:${uniqueCoords
          .map((p) => `${p.latitude.toFixed(4)},${p.longitude.toFixed(4)}`)
          .join("|")}:${sourceIndices.join(",")}:${destIndices.join(",")}`;

        try {
          const chunkResult = await deduplicateRequest(
            dedupKey,
            LOCATION_SERVICE_CONFIG.dedupCacheTtlMs,
            async () => {
              const url = `${getOrsRoutingBaseUrl()}/matrix/driving-car`;
              const raw = await callOrsApi({
                method: "POST",
                url,
                body: {
                  locations: uniqueCoords.map((p) => [p.longitude, p.latitude]),
                  sources: sourceIndices,
                  destinations: destIndices,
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
              return parsed.data;
            },
          );

          for (let rLocal = 0; rLocal < oChunk.length; rLocal++) {
            const rGlobal = oChunk[rLocal]!;
            const origin = request.origins[rGlobal]!;
            for (let cLocal = 0; cLocal < dChunk.length; cLocal++) {
              const cGlobal = dChunk[cLocal]!;
              const dest = request.destinations[cGlobal]!;
              const dur = chunkResult.durations?.[rLocal]?.[cLocal] ?? null;
              const dist = chunkResult.distances?.[rLocal]?.[cLocal] ?? null;

              const cell: NormalizedRouteEstimate =
                dur === null || dur === undefined
                  ? {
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
                    }
                  : {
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
                      notes:
                        "Matrix road estimate via OpenRouteService (non-traffic-aware).",
                    };

              entries[rGlobal]![cGlobal] = cell;
              if (cell.status === "ok") {
                setCachedRouteEstimate(
                  buildRouteCacheKey({
                    provider: "ors",
                    profile: "driving-car",
                    origin,
                    destination: dest,
                  }),
                  cell,
                );
              }
            }
          }
        } catch (err) {
          // Partial matrix failure: only this chunk stays unavailable; preserve other chunks
          const note =
            err instanceof Error
              ? `Matrix chunk unavailable (${err.message}).`
              : "Matrix chunk unavailable.";
          for (const rGlobal of oChunk) {
            for (const cGlobal of dChunk) {
              entries[rGlobal]![cGlobal] = {
                ...entries[rGlobal]![cGlobal]!,
                status: "unavailable",
                verificationRequired: true,
                notes: note,
              };
            }
          }
        }
      }
    }

    return {
      provider: "ors",
      profile: "driving-car",
      retrievedAt: nowIso,
      trafficAware: false,
      entries,
    };
  }
}
