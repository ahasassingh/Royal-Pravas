import type {
  LocationConfidenceLevel,
  LocationPrecision,
  LocationSource,
  NormalizedRouteEndpoint,
  NormalizedRouteEstimate,
} from "../../../contracts/location-services.js";

export interface AutocompleteRequest {
  query: string;
  pickupCity?: string;
  countryCode?: string;
  limit?: number;
}

export interface GeocodingRequest {
  address: string;
  pickupCity?: string;
  countryCode?: string;
  limit?: number;
}

export interface ReverseGeocodingRequest {
  latitude: number;
  longitude: number;
  limit?: number;
}

export interface LocationSuggestion {
  providerName: string;
  providerLocationId: string | null;
  label: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  precision: LocationPrecision;
  confidence: LocationConfidenceLevel;
  source: LocationSource;
  locality: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
}

export type LocationCandidate = LocationSuggestion;

export interface RouteRequest {
  origin: NormalizedRouteEndpoint;
  destination: NormalizedRouteEndpoint;
  profile?: "driving-car";
}

export interface RouteMatrixRequest {
  origins: NormalizedRouteEndpoint[];
  destinations: NormalizedRouteEndpoint[];
  profile?: "driving-car";
}

export interface RouteMatrixResult {
  provider: string;
  profile: "driving-car";
  retrievedAt: string;
  trafficAware: boolean;
  /** Row-major [originIdx][destIdx] */
  entries: NormalizedRouteEstimate[][];
}

export interface GeocodingProvider {
  readonly name: string;

  autocomplete(request: AutocompleteRequest): Promise<LocationSuggestion[]>;

  geocode(request: GeocodingRequest): Promise<LocationCandidate[]>;

  reverseGeocode(
    request: ReverseGeocodingRequest,
  ): Promise<LocationCandidate[]>;
}

export interface RoutingProvider {
  readonly name: string;

  getRoute(request: RouteRequest): Promise<NormalizedRouteEstimate>;

  getMatrix(request: RouteMatrixRequest): Promise<RouteMatrixResult>;
}
