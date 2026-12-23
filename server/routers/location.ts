import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { LOCATION_SERVICE_CONFIG } from "../lib/location-services/config.js";
import {
  classifyLocationDiagnosticCode,
  LocationServiceError,
} from "../lib/location-services/errors.js";
import {
  createGeocodingProvider,
  isGeocodingProviderConfigured,
} from "../lib/location-services/provider-factory.js";
import {
  checkPublicRateLimit,
  type PublicRateLimitResult,
} from "../lib/public-rate-limit.js";
import { createRouter, publicQuery } from "../middleware.js";

const ATTRIBUTION_TEXT = "OpenStreetMap / OpenRouteService (HeiGIT)";

const autocompleteInputSchema = z.object({
  query: z.string().trim().min(3, "Enter at least 3 characters").max(160),
  pickupCity: z.string().trim().min(1).max(120).optional(),
  limit: z.number().int().min(1).max(8).default(6),
});

const geocodeInputSchema = z.object({
  address: z.string().trim().min(3, "Enter at least 3 characters").max(300),
  pickupCity: z.string().trim().min(1).max(120).optional(),
  limit: z.number().int().min(1).max(5).default(5),
});

const reverseGeocodeInputSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  limit: z.number().int().min(1).max(5).default(3),
});

function handleLocationRateLimitFailure(
  procedure: string,
  rl: PublicRateLimitResult,
  rateLimitMessage: string,
): never {
  console.warn("[LOCATIONS_RATE_LIMIT]", {
    procedure,
    reason: rl.reason ?? "limit_exceeded",
    retryAfterSeconds: rl.retryAfterSeconds,
  });
  if (
    rl.reason === "rate_limiter_misconfigured" ||
    rl.reason === "rate_limiter_unavailable"
  ) {
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message:
        "Location search is temporarily unavailable. You can enter your address manually or pick on the map.",
    });
  }
  throw new TRPCError({
    code: "TOO_MANY_REQUESTS",
    message: rateLimitMessage,
  });
}

function mapLocationErrorToTrpc(procedure: string, err: unknown): never {
  if (err instanceof TRPCError) throw err;
  if (err instanceof LocationServiceError) {
    const diagnosticCode = classifyLocationDiagnosticCode(err);
    console.warn("[LOCATIONS_ERROR]", {
      procedure,
      diagnosticCode,
      httpStatus: err.httpStatus ?? null,
      provider: err.provider ?? null,
    });

    if (
      diagnosticCode === "APPLICATION_RATE_LIMITED" ||
      diagnosticCode === "PROVIDER_RATE_LIMITED"
    ) {
      throw new TRPCError({
        code: "TOO_MANY_REQUESTS",
        message: err.message,
      });
    }
    if (err.code === "INVALID_COORDINATES") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: err.message,
      });
    }
    if (diagnosticCode === "LOCATION_NOT_FOUND") {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "No matching location found. Please refine or pick on the map.",
      });
    }
    if (diagnosticCode === "PROVIDER_TIMEOUT") {
      throw new TRPCError({
        code: "TIMEOUT",
        message:
          "Location lookup timed out. You can enter your address manually or pick on the map.",
      });
    }
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message:
        "Location search is temporarily unavailable. You can enter your address manually or pick on the map.",
    });
  }
  console.warn("[LOCATIONS_ERROR]", {
    procedure,
    diagnosticCode: "UNKNOWN_ERROR",
  });
  throw new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "Unable to resolve location right now. Please enter manually.",
  });
}

export const locationRouter = createRouter({
  autocomplete: publicQuery
    .input(autocompleteInputSchema)
    .query(async ({ input, ctx }) => {
      const rl = await checkPublicRateLimit({
        namespace: "loc_autocomplete",
        req: ctx.req,
        limit: LOCATION_SERVICE_CONFIG.clientAutocompletePerMin,
      });
      if (!rl.allowed) {
        handleLocationRateLimitFailure(
          "autocomplete",
          rl,
          `Too many location searches. Please wait ${rl.retryAfterSeconds}s or enter your address manually.`,
        );
      }

      if (!isGeocodingProviderConfigured()) {
        return {
          suggestions: [],
          serviceAvailable: false,
          attribution: ATTRIBUTION_TEXT,
        };
      }

      try {
        const provider = createGeocodingProvider();
        const suggestions = await provider.autocomplete({
          query: input.query,
          pickupCity: input.pickupCity,
          countryCode: "IN",
          limit: input.limit,
        });
        return {
          suggestions,
          serviceAvailable: true,
          attribution: ATTRIBUTION_TEXT,
        };
      } catch (err) {
        mapLocationErrorToTrpc("autocomplete", err);
      }
    }),

  geocode: publicQuery
    .input(geocodeInputSchema)
    .query(async ({ input, ctx }) => {
      const rl = await checkPublicRateLimit({
        namespace: "loc_geocode",
        req: ctx.req,
        limit: LOCATION_SERVICE_CONFIG.clientGeocodePerMin,
      });
      if (!rl.allowed) {
        handleLocationRateLimitFailure(
          "geocode",
          rl,
          `Too many address lookup requests. Please wait ${rl.retryAfterSeconds}s or enter your address manually.`,
        );
      }

      if (!isGeocodingProviderConfigured()) {
        return {
          candidates: [],
          serviceAvailable: false,
          attribution: ATTRIBUTION_TEXT,
        };
      }

      try {
        const provider = createGeocodingProvider();
        const candidates = await provider.geocode({
          address: input.address,
          pickupCity: input.pickupCity,
          countryCode: "IN",
          limit: input.limit,
        });
        return {
          candidates,
          serviceAvailable: true,
          attribution: ATTRIBUTION_TEXT,
        };
      } catch (err) {
        mapLocationErrorToTrpc("geocode", err);
      }
    }),

  reverseGeocode: publicQuery
    .input(reverseGeocodeInputSchema)
    .query(async ({ input, ctx }) => {
      const rl = await checkPublicRateLimit({
        namespace: "loc_reverse",
        req: ctx.req,
        limit: LOCATION_SERVICE_CONFIG.clientReversePerMin,
      });
      if (!rl.allowed) {
        handleLocationRateLimitFailure(
          "reverseGeocode",
          rl,
          `Too many location requests. Please wait ${rl.retryAfterSeconds}s or enter your address manually.`,
        );
      }

      if (!isGeocodingProviderConfigured()) {
        return {
          candidates: [],
          serviceAvailable: false,
          attribution: ATTRIBUTION_TEXT,
        };
      }

      try {
        const provider = createGeocodingProvider();
        const candidates = await provider.reverseGeocode({
          latitude: input.latitude,
          longitude: input.longitude,
          limit: input.limit,
        });
        return {
          candidates,
          serviceAvailable: true,
          attribution: ATTRIBUTION_TEXT,
        };
      } catch (err) {
        mapLocationErrorToTrpc("reverseGeocode", err);
      }
    }),
});
