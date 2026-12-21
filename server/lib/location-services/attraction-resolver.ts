import { and, eq, ne } from "drizzle-orm";
import * as schema from "../../../db/schema.js";
import type { getDb } from "../../queries/connection.js";
import { resolveCityFocusPoint } from "./config.js";
import {
  gatherOrsCandidates,
  searchNominatimAttractions,
  searchOverpassAttractions,
  searchWikidataAttractions,
  type MultiSourceCandidate,
} from "./multi-source-geocoder.js";
import type { GeocodingProvider, LocationCandidate } from "./types.js";

export type CoordinateAuditItem = {
  id: number;
  name: string;
  destination: string;
  destinationKey: string;
  zone: string;
  latitude: number | null;
  longitude: number | null;
  hasValidCoordinates: boolean;
  coordinateSource: string;
  coordinateVerificationStatus: string;
  roadAccessible: boolean;
  transportMode: string;
  requiresSeparateRoadAccessPoint: boolean;
  hasRoadAccessCoordinates: boolean;
};

export interface AttractionCoordinateAuditReport {
  totalAttractions: number;
  testFixturesCount: number;
  validCoordinatesCount: number;
  missingCoordinatesCount: number;
  agencyVerifiedCount: number;
  needsReviewCount: number;
  requiresSeparateRoadAccessCount: number;
  roadAccessResolvedCount: number;
  byDestination: Record<
    string,
    { total: number; resolved: number; missing: number; verified: number }
  >;
  items: CoordinateAuditItem[];
}

export function isSyntheticTestAttraction(attr: {
  name: string;
  destinationKey: string;
}): boolean {
  return /1797\d+|closeoutdest|modedest|\be2e\b/i.test(
    `${attr.destinationKey} ${attr.name}`,
  );
}

export interface AttractionResolutionDecision {
  attractionId: number;
  name: string;
  destinationKey: string;
  action:
    | "preserved_verified"
    | "resolved_needs_review"
    | "ambiguous_needs_review"
    | "unresolved";
  reason: string;
  candidate?: {
    label: string;
    latitude: number;
    longitude: number;
    confidence: string;
    providerLocationId: string | null;
  };
}

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isValidCoordPair(lat: number | null, lon: number | null): boolean {
  return (
    lat !== null &&
    lon !== null &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

function requiresSeparateVehicleAccess(attr: {
  name: string;
  transportMode: string;
  walkingIntensity: string;
}): boolean {
  if (attr.transportMode === "ferry_or_non_road") return true;
  return /\b(fort|caves|sanctuary|wildlife|waterfall|trek|peak|island)\b/i.test(
    attr.name,
  );
}

function tokenOverlapScore(name: string, candidateLabel: string): number {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3);
  const aTokens = clean(name);
  if (aTokens.length === 0) return 0;
  const bSet = new Set(clean(candidateLabel));
  const matches = aTokens.filter((t) => bSet.has(t)).length;
  return matches / aTokens.length;
}

export async function auditAttractionCoordinates(
  db: ReturnType<typeof getDb>,
): Promise<AttractionCoordinateAuditReport> {
  const rows = await db.select().from(schema.localTourAttractions);
  const items: CoordinateAuditItem[] = [];
  const byDestination: AttractionCoordinateAuditReport["byDestination"] = {};

  let testFixturesCount = 0;
  let validCoordinatesCount = 0;
  let agencyVerifiedCount = 0;
  let needsReviewCount = 0;
  let requiresSeparateRoadAccessCount = 0;
  let roadAccessResolvedCount = 0;

  for (const r of rows) {
    if (isSyntheticTestAttraction(r)) {
      testFixturesCount++;
      continue;
    }
    const lat = r.latitude != null ? Number(r.latitude) : null;
    const lon = r.longitude != null ? Number(r.longitude) : null;
    const hasValid = isValidCoordPair(lat, lon);
    const sepAccess = requiresSeparateVehicleAccess(r);
    const hasRoadAccess = isValidCoordPair(
      r.roadAccessLatitude != null ? Number(r.roadAccessLatitude) : null,
      r.roadAccessLongitude != null ? Number(r.roadAccessLongitude) : null,
    );

    if (hasValid) validCoordinatesCount++;
    if (r.coordinateVerificationStatus === "agency_verified") {
      agencyVerifiedCount++;
    } else if (r.coordinateVerificationStatus === "needs_review") {
      needsReviewCount++;
    }
    if (sepAccess) requiresSeparateRoadAccessCount++;
    if (hasRoadAccess) roadAccessResolvedCount++;

    const bucket = (byDestination[r.destinationKey] ??= {
      total: 0,
      resolved: 0,
      missing: 0,
      verified: 0,
    });
    bucket.total++;
    if (hasValid) bucket.resolved++;
    else bucket.missing++;
    if (r.coordinateVerificationStatus === "agency_verified") bucket.verified++;

    items.push({
      id: r.id,
      name: r.name,
      destination: r.destination,
      destinationKey: r.destinationKey,
      zone: r.zone,
      latitude: lat,
      longitude: lon,
      hasValidCoordinates: hasValid,
      coordinateSource: r.coordinateSource,
      coordinateVerificationStatus: r.coordinateVerificationStatus,
      roadAccessible: r.roadAccessible,
      transportMode: r.transportMode,
      requiresSeparateRoadAccessPoint: sepAccess,
      hasRoadAccessCoordinates: hasRoadAccess,
    });
  }

  const realCount = rows.length - testFixturesCount;
  return {
    totalAttractions: realCount,
    testFixturesCount,
    validCoordinatesCount,
    missingCoordinatesCount: realCount - validCoordinatesCount,
    agencyVerifiedCount,
    needsReviewCount,
    requiresSeparateRoadAccessCount,
    roadAccessResolvedCount,
    byDestination,
    items,
  };
}

export function selectBestAttractionCandidate(
  attraction: { name: string; destination: string; destinationKey: string },
  candidates: LocationCandidate[],
): {
  status: "resolved" | "ambiguous" | "unresolved";
  chosen: LocationCandidate | null;
  reason: string;
} {
  if (candidates.length === 0) {
    return {
      status: "unresolved",
      chosen: null,
      reason: "No geocoding candidates returned.",
    };
  }

  const focus = resolveCityFocusPoint(attraction.destinationKey);
  const maxRadiusKm = focus.radiusKm;

  const plausible = candidates
    .map((c) => {
      const distKm = haversineKm(
        focus.latitude,
        focus.longitude,
        c.latitude,
        c.longitude,
      );
      const overlap = tokenOverlapScore(
        attraction.name,
        `${c.label} ${c.formattedAddress}`,
      );
      return { candidate: c, distKm, overlap };
    })
    .filter((entry) => entry.distKm <= maxRadiusKm && entry.overlap >= 0.34);

  if (plausible.length === 0) {
    return {
      status: "unresolved",
      chosen: null,
      reason: `No candidates within ${maxRadiusKm} km of ${attraction.destination} with sufficient name match.`,
    };
  }

  plausible.sort((a, b) => b.overlap - a.overlap || a.distKm - b.distKm);
  const top = plausible[0]!;
  const runnerUp = plausible[1];

  if (
    runnerUp &&
    runnerUp.overlap >= top.overlap - 0.15 &&
    haversineKm(
      top.candidate.latitude,
      top.candidate.longitude,
      runnerUp.candidate.latitude,
      runnerUp.candidate.longitude,
    ) > 2.5
  ) {
    return {
      status: "ambiguous",
      chosen: top.candidate,
      reason: `Multiple plausible locations found (${top.candidate.label} vs ${runnerUp.candidate.label}); requires admin review.`,
    };
  }

  return {
    status: "resolved",
    chosen: top.candidate,
    reason: `Matched "${top.candidate.label}" (${top.distKm.toFixed(1)} km from ${attraction.destination}, overlap ${(top.overlap * 100).toFixed(0)}%).`,
  };
}

export function selectBestMultiSourceCandidate(
  attraction: { name: string; destination: string; destinationKey: string },
  candidates: MultiSourceCandidate[],
): {
  status: "resolved" | "ambiguous" | "unresolved";
  chosen: MultiSourceCandidate | null;
  corroboratedByWikidata: boolean;
  reason: string;
} {
  if (candidates.length === 0) {
    return {
      status: "unresolved",
      chosen: null,
      corroboratedByWikidata: false,
      reason: "No candidates returned from any discovery source.",
    };
  }
  const focus = resolveCityFocusPoint(attraction.destinationKey);
  const maxRadiusKm = focus.radiusKm;

  const scored = candidates
    .map((c) => {
      const distKm = haversineKm(
        focus.latitude,
        focus.longitude,
        c.latitude,
        c.longitude,
      );
      const overlap = tokenOverlapScore(attraction.name, c.label);
      return { candidate: c, distKm, overlap };
    })
    .filter((entry) => entry.distKm <= maxRadiusKm && entry.overlap >= 0.34);

  if (scored.length === 0) {
    return {
      status: "unresolved",
      chosen: null,
      corroboratedByWikidata: false,
      reason: `No candidates within ${maxRadiusKm} km of ${attraction.destinationKey} with sufficient name match.`,
    };
  }

  // Prefer Wikidata + OSM corroboration (independent datasets; never treat 2 OSM sources as independent)
  const wikidataOnes = scored.filter(
    (s) => s.candidate.underlyingDataset === "wikidata",
  );
  const osmOnes = scored.filter((s) => s.candidate.underlyingDataset === "osm");

  let corroboratedBest: (typeof scored)[number] | null = null;
  let bestCorroboratedDist = Infinity;
  for (const osm of osmOnes) {
    for (const w of wikidataOnes) {
      const d = haversineKm(
        osm.candidate.latitude,
        osm.candidate.longitude,
        w.candidate.latitude,
        w.candidate.longitude,
      );
      if (d <= 2.5 && d < bestCorroboratedDist) {
        bestCorroboratedDist = d;
        corroboratedBest = osm;
      }
    }
  }

  if (corroboratedBest) {
    return {
      status: "resolved",
      chosen: corroboratedBest.candidate,
      corroboratedByWikidata: true,
      reason: `Matched "${corroboratedBest.candidate.label}" (${corroboratedBest.distKm.toFixed(1)} km, corroborated by independent Wikidata + OSM).`,
    };
  }

  scored.sort(
    (a, b) =>
      b.overlap - a.overlap ||
      Number(b.candidate.categoryMatch) - Number(a.candidate.categoryMatch) ||
      a.distKm - b.distKm,
  );
  const top = scored[0]!;
  const distinctDistant = scored.find(
    (s) =>
      s.overlap >= top.overlap - 0.15 &&
      haversineKm(
        top.candidate.latitude,
        top.candidate.longitude,
        s.candidate.latitude,
        s.candidate.longitude,
      ) > 3.5,
  );

  if (distinctDistant) {
    return {
      status: "ambiguous",
      chosen: top.candidate,
      corroboratedByWikidata: false,
      reason: `Multiple plausible locations (${top.candidate.label} vs ${distinctDistant.candidate.label}); requires admin review.`,
    };
  }

  return {
    status: "resolved",
    chosen: top.candidate,
    corroboratedByWikidata: false,
    reason: `Matched "${top.candidate.label}" via ${top.candidate.source} (${top.distKm.toFixed(1)} km, overlap ${(top.overlap * 100).toFixed(0)}%).`,
  };
}

export async function resetUnverifiedCoordinates(
  db: ReturnType<typeof getDb>,
): Promise<number> {
  const updated = await db
    .update(schema.localTourAttractions)
    .set({
      latitude: null,
      longitude: null,
      coordinateSource: "unknown",
      coordinateVerificationStatus: "unverified",
      coordinateProviderId: null,
      coordinateResolvedAt: null,
    })
    .where(
      ne(schema.localTourAttractions.coordinateVerificationStatus, "agency_verified"),
    )
    .returning({ id: schema.localTourAttractions.id });
  return updated.length;
}

export async function resolveAttractionCoordinates(params: {
  db: ReturnType<typeof getDb>;
  geocoder: GeocodingProvider;
  dryRun: boolean;
  destinationKey?: string;
  missingOnly?: boolean;
  multiSource?: boolean;
  limit?: number;
  delayMs?: number;
}): Promise<AttractionResolutionDecision[]> {
  const rows = await params.db.select().from(schema.localTourAttractions);
  const filtered = rows
    .filter((r) => !isSyntheticTestAttraction(r))
    .filter((r) =>
      params.destinationKey ? r.destinationKey === params.destinationKey : true,
    )
    .filter((r) =>
      params.missingOnly ? r.latitude == null || r.longitude == null : true,
    );
  const targets =
    params.limit != null ? filtered.slice(0, params.limit) : filtered;

  const decisions: AttractionResolutionDecision[] = [];

  for (const attr of targets) {
    const lat = attr.latitude != null ? Number(attr.latitude) : null;
    const lon = attr.longitude != null ? Number(attr.longitude) : null;

    if (
      attr.coordinateVerificationStatus === "agency_verified" &&
      isValidCoordPair(lat, lon)
    ) {
      decisions.push({
        attractionId: attr.id,
        name: attr.name,
        destinationKey: attr.destinationKey,
        action: "preserved_verified",
        reason: "Existing agency-verified coordinates preserved.",
      });
      continue;
    }

    if (params.delayMs && params.delayMs > 0) {
      await new Promise((r) => setTimeout(r, params.delayMs));
    }

    if (params.multiSource) {
      const [orsCands, overpassCands, wikiCands] = await Promise.all([
        gatherOrsCandidates({
          name: attr.name,
          zone: attr.zone,
          destination: attr.destination,
          geocoder: params.geocoder,
        }),
        searchOverpassAttractions({
          name: attr.name,
          destinationKey: attr.destinationKey,
        }),
        searchWikidataAttractions({
          name: attr.name,
          destination: attr.destination,
        }),
      ]);

      let allCands = [...orsCands, ...overpassCands, ...wikiCands];
      if (allCands.length === 0) {
        const nomCands = await searchNominatimAttractions({
          name: attr.name,
          destination: attr.destination,
          destinationKey: attr.destinationKey,
        });
        allCands = [...allCands, ...nomCands];
      }

      const sel = selectBestMultiSourceCandidate(attr, allCands);
      if (sel.status === "unresolved" || !sel.chosen) {
        decisions.push({
          attractionId: attr.id,
          name: attr.name,
          destinationKey: attr.destinationKey,
          action: "unresolved",
          reason: sel.reason,
        });
        continue;
      }

      const chosen = sel.chosen;
      if (sel.status === "ambiguous") {
        decisions.push({
          attractionId: attr.id,
          name: attr.name,
          destinationKey: attr.destinationKey,
          action: "ambiguous_needs_review",
          reason: sel.reason,
          candidate: {
            label: chosen.label,
            latitude: chosen.latitude,
            longitude: chosen.longitude,
            confidence: sel.corroboratedByWikidata ? "high" : "medium",
            providerLocationId: chosen.providerId,
          },
        });
        continue;
      }

      if (!params.dryRun) {
        await params.db
          .update(schema.localTourAttractions)
          .set({
            latitude: chosen.latitude.toFixed(6),
            longitude: chosen.longitude.toFixed(6),
            coordinateSource: chosen.source,
            coordinateVerificationStatus: "needs_review",
            coordinateProviderId: chosen.providerId,
            coordinateResolvedAt: new Date(),
          })
          .where(
            and(
              eq(schema.localTourAttractions.id, attr.id),
              ne(
                schema.localTourAttractions.coordinateVerificationStatus,
                "agency_verified",
              ),
            ),
          );
      }

      decisions.push({
        attractionId: attr.id,
        name: attr.name,
        destinationKey: attr.destinationKey,
        action: "resolved_needs_review",
        reason: sel.reason,
        candidate: {
          label: chosen.label,
          latitude: chosen.latitude,
          longitude: chosen.longitude,
          confidence: sel.corroboratedByWikidata ? "high" : "medium",
          providerLocationId: chosen.providerId,
        },
      });
      continue;
    }

    const query = `${attr.name}, ${attr.zone}, ${attr.destination}, Maharashtra, India`;
    if (params.delayMs && params.delayMs > 0) {
      await new Promise((r) => setTimeout(r, params.delayMs));
    }
    let candidates: LocationCandidate[] = [];
    try {
      candidates = await params.geocoder.geocode({
        address: query,
        pickupCity: attr.destination,
        countryCode: "IN",
        limit: 5,
      });
    } catch (err) {
      decisions.push({
        attractionId: attr.id,
        name: attr.name,
        destinationKey: attr.destinationKey,
        action: "unresolved",
        reason:
          err instanceof Error ? err.message : "Geocoding request failed.",
      });
      continue;
    }

    const selection = selectBestAttractionCandidate(attr, candidates);
    if (selection.status === "unresolved" || !selection.chosen) {
      decisions.push({
        attractionId: attr.id,
        name: attr.name,
        destinationKey: attr.destinationKey,
        action: "unresolved",
        reason: selection.reason,
      });
      continue;
    }

    const chosen = selection.chosen;
    if (selection.status === "ambiguous") {
      decisions.push({
        attractionId: attr.id,
        name: attr.name,
        destinationKey: attr.destinationKey,
        action: "ambiguous_needs_review",
        reason: selection.reason,
        candidate: {
          label: chosen.label,
          latitude: chosen.latitude,
          longitude: chosen.longitude,
          confidence: chosen.confidence,
          providerLocationId: chosen.providerLocationId,
        },
      });
      continue;
    }

    if (!params.dryRun) {
      await params.db
        .update(schema.localTourAttractions)
        .set({
          latitude: chosen.latitude.toFixed(6),
          longitude: chosen.longitude.toFixed(6),
          coordinateSource: "ors_geocoded",
          coordinateVerificationStatus: "needs_review",
          coordinateProviderId: chosen.providerLocationId,
          coordinateResolvedAt: new Date(),
        })
        .where(eq(schema.localTourAttractions.id, attr.id));
    }

    decisions.push({
      attractionId: attr.id,
      name: attr.name,
      destinationKey: attr.destinationKey,
      action: "resolved_needs_review",
      reason: selection.reason,
      candidate: {
        label: chosen.label,
        latitude: chosen.latitude,
        longitude: chosen.longitude,
        confidence: chosen.confidence,
        providerLocationId: chosen.providerLocationId,
      },
    });
  }

  return decisions;
}
