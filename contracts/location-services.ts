import { z } from "zod";

export const LOCATION_SOURCES = [
  "autocomplete",
  "forward_geocode",
  "browser_geolocation",
  "map_pin",
  "manual_confirmed",
  "manual_unverified",
  "agency_confirmed",
] as const;
export type LocationSource = (typeof LOCATION_SOURCES)[number];

export const LOCATION_PRECISIONS = [
  "exact",
  "street",
  "locality",
  "city",
  "approximate",
  "unknown",
] as const;
export type LocationPrecision = (typeof LOCATION_PRECISIONS)[number];

export const LOCATION_CONFIDENCE_LEVELS = ["high", "medium", "low"] as const;
export type LocationConfidenceLevel =
  (typeof LOCATION_CONFIDENCE_LEVELS)[number];

export const ROUTE_STATUSES = [
  "ok",
  "unreachable",
  "unavailable",
  "same_location",
] as const;
export type RouteStatus = (typeof ROUTE_STATUSES)[number];

export const ROUTE_ESTIMATE_SOURCES = [
  "provider_routing",
  "admin_configured",
  "coordinate_estimate",
  "unknown",
] as const;
export type NormalizedRouteEstimateSource =
  (typeof ROUTE_ESTIMATE_SOURCES)[number];

export const normalizedLocationSchema = z
  .object({
    enteredAddress: z.string().trim().min(1).max(300),
    formattedAddress: z.string().trim().max(400).nullable().default(null),
    latitude: z.number().min(-90).max(90).nullable().default(null),
    longitude: z.number().min(-180).max(180).nullable().default(null),
    providerName: z.string().trim().max(60).nullable().default(null),
    providerLocationId: z.string().trim().max(200).nullable().default(null),
    source: z.enum(LOCATION_SOURCES).default("manual_unverified"),
    precision: z.enum(LOCATION_PRECISIONS).default("unknown"),
    confidence: z.enum(LOCATION_CONFIDENCE_LEVELS).default("low"),
    customerConfirmed: z.boolean().default(false),
    accuracyMetres: z.number().min(0).max(500_000).nullable().optional(),
    verificationRequired: z.boolean().optional(),
    resolvedAt: z.string().trim().max(64).nullable().default(null),
    landmark: z.string().trim().max(200).nullable().optional(),
    locality: z.string().trim().max(150).nullable().optional(),
    city: z.string().trim().max(120).nullable().optional(),
    postalCode: z.string().trim().max(20).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    const hasLat = val.latitude !== null && val.latitude !== undefined;
    const hasLon = val.longitude !== null && val.longitude !== undefined;
    if (hasLat !== hasLon) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Both latitude and longitude must be provided together.",
      });
    }
  });

export type NormalizedLocation = z.infer<typeof normalizedLocationSchema>;

export const normalizedRouteEndpointSchema = z.object({
  label: z.string().trim().min(1).max(200),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  stopGroupKey: z.string().trim().max(120).nullable().optional(),
  sameStopConfirmed: z.boolean().optional(),
});

export type NormalizedRouteEndpoint = z.infer<
  typeof normalizedRouteEndpointSchema
>;

export const normalizedRouteEstimateSchema = z.object({
  origin: normalizedRouteEndpointSchema,
  destination: normalizedRouteEndpointSchema,
  distanceMetres: z.number().min(0).nullable(),
  durationSeconds: z.number().min(0).nullable(),
  profile: z.enum(["driving-car"]).default("driving-car"),
  provider: z.string().trim().min(1).max(60),
  estimateSource: z.enum(ROUTE_ESTIMATE_SOURCES),
  confidence: z.enum(LOCATION_CONFIDENCE_LEVELS),
  retrievedAt: z.string().trim().min(1).max(64),
  trafficAware: z.boolean().default(false),
  status: z.enum(ROUTE_STATUSES),
  verificationRequired: z.boolean().default(false),
  notes: z.string().trim().max(400).nullable().default(null),
});

export type NormalizedRouteEstimate = z.infer<
  typeof normalizedRouteEstimateSchema
>;

export function hasConfirmedCoordinates(
  loc: NormalizedLocation | null | undefined,
): loc is NormalizedLocation & { latitude: number; longitude: number } {
  return Boolean(
    loc &&
      loc.customerConfirmed &&
      typeof loc.latitude === "number" &&
      Number.isFinite(loc.latitude) &&
      typeof loc.longitude === "number" &&
      Number.isFinite(loc.longitude),
  );
}
