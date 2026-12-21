import {
  normalizeDestinationKey,
  normalizeZoneKey,
  type EstimationConfidence,
  type FeasibilityAttractionTravelInput,
  type FeasibilityIntercityTravelInput,
  type FeasibilityZoneTravelInput,
  type ResolvedEndpointRouteInput,
  type ResolvedTravelSource,
} from "../../../contracts/local-tour-customizer.js";
import {
  hasConfirmedCoordinates,
  type NormalizedLocation,
} from "../../../contracts/location-services.js";
import type { NormalizedAttraction, TravelLookupContext } from "./types.js";

const EARTH_RADIUS_KM = 6371;
const ROAD_DETOUR_FACTOR = 1.35;
const CONSERVATIVE_LOCAL_SPEED_KMH = 24;
const CONSERVATIVE_INTERCITY_SPEED_KMH = 48;
const MIN_COORDINATE_TRAVEL_MINUTES = 10;
const SAME_LOCATION_THRESHOLD_KM = 0.03; // 30 metres

export interface TravelTimeResolution {
  estimatedMinutes: number | null;
  straightLineKm: number | null;
  estimatedRoadKm: number | null;
  source: ResolvedTravelSource;
  confidence: EstimationConfidence;
  agencyVerificationRequired: boolean;
  isMissing: boolean;
  note: string | null;
}

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function buildTravelLookupContext(params: {
  attractions: NormalizedAttraction[];
  attractionTravelTimes: FeasibilityAttractionTravelInput[];
  zoneTravelTimes: FeasibilityZoneTravelInput[];
  intercityTravelTimes: FeasibilityIntercityTravelInput[];
  resolvedEndpointRoutes?: ResolvedEndpointRouteInput[];
  trafficBufferPercent: number;
}): TravelLookupContext {
  const attractionMap = new Map(
    params.attractions.map((a) => [a.attractionId, a]),
  );

  const attractionTravelMap = new Map<
    string,
    {
      estimatedMinutes: number;
      estimateSource: FeasibilityZoneTravelInput["estimateSource"];
      verificationStatus: FeasibilityZoneTravelInput["verificationStatus"];
    }
  >();
  for (const row of params.attractionTravelTimes) {
    attractionTravelMap.set(
      `${row.fromAttractionId}->${row.toAttractionId}`,
      {
        estimatedMinutes: row.estimatedMinutes,
        estimateSource: row.estimateSource,
        verificationStatus: row.verificationStatus,
      },
    );
  }

  const zoneTravelMap = new Map<string, FeasibilityZoneTravelInput>();
  for (const row of params.zoneTravelTimes) {
    zoneTravelMap.set(
      `${normalizeZoneKey(row.fromZoneKey)}->${normalizeZoneKey(row.toZoneKey)}`,
      row,
    );
  }

  const resolvedEndpointRouteMap = new Map<string, ResolvedEndpointRouteInput>();
  for (const route of params.resolvedEndpointRoutes ?? []) {
    resolvedEndpointRouteMap.set(
      `${route.direction}:${route.attractionId}`,
      route,
    );
  }

  return {
    attractionMap,
    attractionTravelMap,
    zoneTravelMap,
    intercityTravelList: params.intercityTravelTimes,
    resolvedEndpointRouteMap,
    trafficBufferPercent: params.trafficBufferPercent,
  };
}

function applyTrafficBufferOnce(
  baseMinutes: number,
  trafficBufferPercent: number,
  source: ResolvedTravelSource,
): number {
  // Admin-configured/manual-survey/cached-route already include expected road conditions
  // unless we only apply traffic buffer to raw coordinate estimates.
  // Applying buffer ONLY on coordinate_estimate ensures we never double-count.
  if (source !== "coordinate_estimate") {
    return baseMinutes;
  }
  return Math.max(
    MIN_COORDINATE_TRAVEL_MINUTES,
    Math.round(baseMinutes * (1 + trafficBufferPercent / 100)),
  );
}

/**
 * Resolves travel time between two points (attractions, zones, or hotel) using strict precedence:
 * 1. Attraction-to-attraction estimate (when both attractionIds are known)
 * 2. Directional zone-to-zone estimate (never auto-reversed)
 * 3. Conservative Haversine coordinate fallback (single traffic buffer, marked low confidence)
 * 4. Unknown (returns null minutes + agencyVerificationRequired: true; never substitutes 0)
 */
export function resolveLocalTravelTime(
  ctx: TravelLookupContext,
  params: {
    fromAttractionId?: number | null;
    toAttractionId?: number | null;
    fromZoneKey?: string | null;
    toZoneKey?: string | null;
    fromLat?: number | null;
    fromLon?: number | null;
    toLat?: number | null;
    toLon?: number | null;
  },
): TravelTimeResolution {
  // 1. Attraction-to-attraction estimate
  if (params.fromAttractionId && params.toAttractionId) {
    const direct = ctx.attractionTravelMap.get(
      `${params.fromAttractionId}->${params.toAttractionId}`,
    );
    if (direct) {
      return {
        estimatedMinutes: direct.estimatedMinutes,
        straightLineKm: null,
        estimatedRoadKm: null,
        source: "attraction_specific",
        confidence:
          direct.verificationStatus === "agency_verified" ? "high" : "medium",
        agencyVerificationRequired:
          direct.verificationStatus !== "agency_verified",
        isMissing: false,
        note: "Point-to-point attraction travel estimate.",
      };
    }
  }

  // 2. Directional zone-to-zone estimate (A->B only; NEVER reverse B->A)
  const fromKey = params.fromZoneKey
    ? normalizeZoneKey(params.fromZoneKey)
    : null;
  const toKey = params.toZoneKey ? normalizeZoneKey(params.toZoneKey) : null;
  if (fromKey && toKey) {
    const zoneMatch = ctx.zoneTravelMap.get(`${fromKey}->${toKey}`);
    if (zoneMatch) {
      return {
        estimatedMinutes: zoneMatch.estimatedMinutes,
        straightLineKm: null,
        estimatedRoadKm: zoneMatch.estimatedDistanceKm ?? null,
        source: zoneMatch.estimateSource,
        confidence:
          zoneMatch.verificationStatus === "agency_verified" ? "high" : "medium",
        agencyVerificationRequired:
          zoneMatch.verificationStatus !== "agency_verified",
        isMissing: false,
        note: `Directional zone estimate (${fromKey} -> ${toKey}).`,
      };
    }
  }

  // 3. Conservative coordinate-based fallback
  if (
    params.fromLat != null &&
    params.fromLon != null &&
    params.toLat != null &&
    params.toLon != null
  ) {
    const straightKm = haversineKm(
      params.fromLat,
      params.fromLon,
      params.toLat,
      params.toLon,
    );
    if (straightKm <= SAME_LOCATION_THRESHOLD_KM) {
      return {
        estimatedMinutes: 0,
        straightLineKm: 0,
        estimatedRoadKm: 0,
        source: "same_location",
        confidence: "high",
        agencyVerificationRequired: false,
        isMissing: false,
        note: "Origin and destination are at the same location (<= 30m).",
      };
    }
    const roadKm = Math.round(straightKm * ROAD_DETOUR_FACTOR * 10) / 10;
    const rawMins = Math.max(
      MIN_COORDINATE_TRAVEL_MINUTES,
      Math.round((roadKm / CONSERVATIVE_LOCAL_SPEED_KMH) * 60),
    );
    const bufferedMins = applyTrafficBufferOnce(
      rawMins,
      ctx.trafficBufferPercent,
      "coordinate_estimate",
    );
    return {
      estimatedMinutes: bufferedMins,
      straightLineKm: Math.round(straightKm * 10) / 10,
      estimatedRoadKm: roadKm,
      source: "coordinate_estimate",
      confidence: "low",
      agencyVerificationRequired: true,
      isMissing: false,
      note: `Approximate road estimate (~${roadKm} km from coordinates + ${ctx.trafficBufferPercent}% traffic buffer); agency verification required.`,
    };
  }

  // 4. Unknown — never silently substitute 0
  return {
    estimatedMinutes: null,
    straightLineKm: null,
    estimatedRoadKm: null,
    source: "unknown",
    confidence: "low",
    agencyVerificationRequired: true,
    isMissing: true,
    note: `Missing travel-time estimate (${fromKey ?? "origin"} -> ${toKey ?? "destination"}); agency verification required.`,
  };
}

/**
 * Resolves same-city endpoint travel (`pickup -> first attraction` or `last attraction -> drop`)
 * using pre-resolved provider routing first, then genuine same-location check (<= 30m),
 * then zone/coordinate fallback. Never coerces unknown travel time into 0 minutes.
 */
export function resolveEndpointTravelTime(
  ctx: TravelLookupContext,
  params: {
    direction: "pickup_to_attraction" | "attraction_to_drop";
    attraction: NormalizedAttraction;
    endpointCity: string;
    endpointResolvedLocation?: NormalizedLocation | null;
  },
): TravelTimeResolution {
  const preResolved = ctx.resolvedEndpointRouteMap.get(
    `${params.direction}:${params.attraction.attractionId}`,
  );
  if (preResolved) {
    if (preResolved.status === "same_location") {
      return {
        estimatedMinutes: 0,
        straightLineKm: 0,
        estimatedRoadKm: 0,
        source: "same_location",
        confidence: "high",
        agencyVerificationRequired: false,
        isMissing: false,
        note: preResolved.notes ?? "Pickup/drop is at the same location as the attraction.",
      };
    }
    if (preResolved.status === "ok" && preResolved.durationMinutes != null) {
      const buffered =
        preResolved.estimateSource === "provider_routing"
          ? Math.max(
              1,
              Math.round(
                preResolved.durationMinutes * (1 + ctx.trafficBufferPercent / 100),
              ),
            )
          : preResolved.durationMinutes;
      return {
        estimatedMinutes: buffered,
        straightLineKm: null,
        estimatedRoadKm: preResolved.distanceKm,
        source:
          preResolved.estimateSource === "provider_routing"
            ? "provider_routing"
            : "coordinate_estimate",
        confidence:
          preResolved.estimateSource === "provider_routing" ? "high" : "medium",
        agencyVerificationRequired: preResolved.verificationRequired,
        isMissing: false,
        note:
          preResolved.notes ??
          `Road route estimate (${buffered} mins incl. ${ctx.trafficBufferPercent}% buffer).`,
      };
    }
  }

  const endpointCoords = hasConfirmedCoordinates(params.endpointResolvedLocation)
    ? params.endpointResolvedLocation
    : null;
  const endpointLat = endpointCoords ? endpointCoords.latitude : null;
  const endpointLon = endpointCoords ? endpointCoords.longitude : null;

  return resolveLocalTravelTime(
    ctx,
    params.direction === "pickup_to_attraction"
      ? {
          fromZoneKey: params.endpointCity,
          toZoneKey: params.attraction.zoneKey,
          fromLat: endpointLat,
          fromLon: endpointLon,
          toLat: params.attraction.latitude,
          toLon: params.attraction.longitude,
        }
      : {
          fromZoneKey: params.attraction.zoneKey,
          toZoneKey: params.endpointCity,
          fromLat: params.attraction.latitude,
          fromLon: params.attraction.longitude,
          toLat: endpointLat,
          toLon: endpointLon,
        },
  );
}

/**
 * Resolves intercity outbound or return journey duration (e.g. Pune <-> Mumbai).
 * Supports entry-zone-specific match first, then city-level default (""),
 * and never assumes 0 when pickup/drop city differs from destination.
 */
export function resolveIntercityTravelTime(
  ctx: TravelLookupContext,
  params: {
    originCity: string;
    destination: string;
    destinationKey?: string;
    entryZoneKey?: string | null;
    direction: "outbound" | "return";
  },
): TravelTimeResolution & { isIntercity: boolean } {
  const originKey = normalizeDestinationKey(params.originCity);
  const destKey = normalizeDestinationKey(params.destination);
  const canonicalDestKey = params.destinationKey
    ? normalizeDestinationKey(params.destinationKey)
    : destKey;

  if (originKey === destKey || originKey === canonicalDestKey) {
    return {
      isIntercity: false,
      estimatedMinutes: 0,
      straightLineKm: 0,
      estimatedRoadKm: 0,
      source: "admin_configured",
      confidence: "high",
      agencyVerificationRequired: false,
      isMissing: false,
      note: null,
    };
  }

  const normalizedZone = params.entryZoneKey
    ? normalizeZoneKey(params.entryZoneKey)
    : "";

  // For outbound: originCity -> destination; for return: check originCity -> destination or reverse
  // Match entry zone first, then city-level default ("")
  const candidates = ctx.intercityTravelList.filter(
    (row) =>
      row.originCityKey === originKey &&
      (row.destinationKey === destKey ||
        row.destinationKey === canonicalDestKey),
  );
  const exactZoneMatch = normalizedZone
    ? candidates.find((c) => c.destinationEntryZoneKey === normalizedZone)
    : undefined;
  const cityDefaultMatch = candidates.find(
    (c) => c.destinationEntryZoneKey === "",
  );
  const match = exactZoneMatch ?? cityDefaultMatch;

  if (match) {
    return {
      isIntercity: true,
      estimatedMinutes: match.estimatedMinutes,
      straightLineKm: null,
      estimatedRoadKm: match.estimatedDistanceKm ?? null,
      source: match.estimateSource,
      confidence:
        match.verificationStatus === "agency_verified" ? "high" : "medium",
      agencyVerificationRequired:
        match.verificationStatus !== "agency_verified",
      isMissing: false,
      note: `Intercity ${params.direction} (${params.originCity} -> ${params.destination}${exactZoneMatch ? ` [${params.entryZoneKey}]` : ""}).`,
    };
  }

  // Fallback conservative intercity estimate if missing: do NOT substitute 0!
  return {
    isIntercity: true,
    estimatedMinutes: null,
    straightLineKm: null,
    estimatedRoadKm: null,
    source: "unknown",
    confidence: "low",
    agencyVerificationRequired: true,
    isMissing: true,
    note: `Missing intercity ${params.direction} travel estimate (${params.originCity} -> ${params.destination}); agency verification required.`,
  };
}

export { CONSERVATIVE_INTERCITY_SPEED_KMH };
