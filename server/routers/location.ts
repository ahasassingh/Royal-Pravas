import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { LOCATION_SERVICE_CONFIG } from "../lib/location-services/config.js";
import { LocationServiceError } from "../lib/location-services/errors.js";
import {
  createGeocodingProvider,
  isGeocodingProviderConfigured,
} from "../lib/location-services/provider-factory.js";
import { checkPublicRateLimit } from "../lib/public-rate-limit.js";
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

function mapLocationErrorToTrpc(err: unknown): never {
  if (err instanceof TRPCError) throw err;
  if (err instanceof LocationServiceError) {
    if (err.code === "RATE_LIMITED" || err.code === "QUOTA_EXHAUSTED") {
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
    if (err.code === "TIMEOUT") {
      throw new TRPCError({
        code: "TIMEOUT",
        message:
          "Location lookup timed out. You can enter your address manually.",
      });
    }
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message:
        "Location search is temporarily unavailable. You can enter your address manually.",
    });
  }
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
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `Too many location searches. Please wait ${rl.retryAfterSeconds}s or enter your address manually.`,
        });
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
        mapLocationErrorToTrpc(err);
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
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `Too many address lookup requests. Please wait ${rl.retryAfterSeconds}s or enter your address manually.`,
        });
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
        mapLocationErrorToTrpc(err);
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
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `Too many location requests. Please wait ${rl.retryAfterSeconds}s or enter your address manually.`,
        });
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
        mapLocationErrorToTrpc(err);
      }
    }),
});
