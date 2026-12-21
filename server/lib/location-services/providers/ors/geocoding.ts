import type {
  LocationConfidenceLevel,
  LocationPrecision,
  LocationSource,
} from "../../../../../contracts/location-services.js";
import { getOrsGeocodingBaseUrl } from "../../../env.js";
import {
  LOCATION_SERVICE_CONFIG,
  resolveCityFocusPoint,
} from "../../config.js";
import { LocationServiceError } from "../../errors.js";
import { deduplicateRequest } from "../../request-deduplication.js";
import type {
  AutocompleteRequest,
  GeocodingProvider,
  GeocodingRequest,
  LocationCandidate,
  LocationSuggestion,
  ReverseGeocodingRequest,
} from "../../types.js";
import { callOrsApi } from "./client.js";
import { peliasGeocodeResponseSchema } from "./schemas.js";

function mapLayerToPrecision(
  layer?: string,
  hasHouseNumber?: boolean,
): LocationPrecision {
  if (hasHouseNumber || layer === "address" || layer === "venue") {
    return "exact";
  }
  if (layer === "street") return "street";
  if (layer === "neighbourhood" || layer === "borough" || layer === "locality") {
    return "locality";
  }
  if (layer === "localadmin" || layer === "county" || layer === "macrocounty") {
    return "city";
  }
  return "approximate";
}

function mapConfidence(
  precision: LocationPrecision,
  score?: number,
): LocationConfidenceLevel {
  if (precision === "exact" || precision === "street") {
    return score !== undefined && score < 0.55 ? "medium" : "high";
  }
  if (precision === "locality") {
    return score !== undefined && score >= 0.75 ? "medium" : "low";
  }
  return "low";
}

function parsePeliasFeatures(
  raw: unknown,
  source: LocationSource,
): LocationCandidate[] {
  const parsed = peliasGeocodeResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new LocationServiceError(
      "MALFORMED_RESPONSE",
      "Malformed geocoding response from OpenRouteService Pelias.",
      { provider: "ors" },
    );
  }

  return parsed.data.features.map((f) => {
    const [longitude, latitude] = f.geometry.coordinates;
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      throw new LocationServiceError(
        "INVALID_COORDINATES",
        "Provider returned out-of-range coordinates.",
        { provider: "ors" },
      );
    }

    const p = f.properties;
    const precision = mapLayerToPrecision(
      p.layer,
      Boolean(p.housenumber && p.street),
    );
    const confidence = mapConfidence(precision, p.confidence);
    const label = p.label || p.name || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;

    return {
      providerName: "ors",
      providerLocationId: p.gid ?? p.id ?? null,
      label,
      formattedAddress: label,
      latitude,
      longitude,
      precision,
      confidence,
      source,
      locality: p.locality ?? p.localadmin ?? null,
      city: p.county ?? p.localadmin ?? p.locality ?? null,
      region: p.region ?? null,
      postalCode: p.postalcode ?? null,
    };
  });
}

export class OrsGeocodingProvider implements GeocodingProvider {
  readonly name = "ors";
  private readonly fetchImpl?: typeof fetch;
  private readonly skipQuota?: boolean;

  constructor(options?: { fetchImpl?: typeof fetch; skipQuota?: boolean }) {
    this.fetchImpl = options?.fetchImpl;
    this.skipQuota = options?.skipQuota;
  }

  async autocomplete(
    request: AutocompleteRequest,
  ): Promise<LocationSuggestion[]> {
    const q = request.query.trim();
    if (q.length < 3) return [];
    const limit = Math.min(8, Math.max(1, request.limit ?? 6));
    const focus = resolveCityFocusPoint(request.pickupCity);
    const dedupKey = `ac:${request.pickupCity?.toLowerCase() ?? "pune"}:${q.toLowerCase()}:${limit}`;

    return deduplicateRequest(
      dedupKey,
      LOCATION_SERVICE_CONFIG.dedupCacheTtlMs,
      async () => {
        const params = new URLSearchParams({
          text: q,
          "boundary.country": request.countryCode ?? "IN",
          "focus.point.lat": String(focus.latitude),
          "focus.point.lon": String(focus.longitude),
          size: String(limit),
        });
        const url = `${getOrsGeocodingBaseUrl()}/autocomplete?${params.toString()}`;
        const raw = await callOrsApi({
          method: "GET",
          url,
          fetchImpl: this.fetchImpl,
          skipQuota: this.skipQuota,
        });
        return parsePeliasFeatures(raw, "autocomplete");
      },
    );
  }

  async geocode(request: GeocodingRequest): Promise<LocationCandidate[]> {
    const addr = request.address.trim();
    if (addr.length < 3) return [];
    const limit = Math.min(8, Math.max(1, request.limit ?? 5));
    const focus = resolveCityFocusPoint(request.pickupCity);
    const dedupKey = `geo:${request.pickupCity?.toLowerCase() ?? "pune"}:${addr.toLowerCase()}:${limit}`;

    return deduplicateRequest(
      dedupKey,
      LOCATION_SERVICE_CONFIG.dedupCacheTtlMs,
      async () => {
        const params = new URLSearchParams({
          text: addr,
          "boundary.country": request.countryCode ?? "IN",
          "focus.point.lat": String(focus.latitude),
          "focus.point.lon": String(focus.longitude),
          size: String(limit),
        });
        const url = `${getOrsGeocodingBaseUrl()}/search?${params.toString()}`;
        const raw = await callOrsApi({
          method: "GET",
          url,
          fetchImpl: this.fetchImpl,
          skipQuota: this.skipQuota,
        });
        return parsePeliasFeatures(raw, "forward_geocode");
      },
    );
  }

  async reverseGeocode(
    request: ReverseGeocodingRequest,
  ): Promise<LocationCandidate[]> {
    const { latitude, longitude } = request;
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      throw new LocationServiceError(
        "INVALID_COORDINATES",
        "Latitude/longitude out of valid range.",
        { provider: "ors" },
      );
    }
    const limit = Math.min(5, Math.max(1, request.limit ?? 3));
    const params = new URLSearchParams({
      "point.lat": String(latitude),
      "point.lon": String(longitude),
      "boundary.country": "IN",
      size: String(limit),
    });
    const url = `${getOrsGeocodingBaseUrl()}/reverse?${params.toString()}`;
    const raw = await callOrsApi({
      method: "GET",
      url,
      fetchImpl: this.fetchImpl,
      skipQuota: this.skipQuota,
    });
    return parsePeliasFeatures(raw, "browser_geolocation");
  }
}
