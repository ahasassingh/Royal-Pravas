import {
  getLocalTourRoutingProvider,
  getOrsApiKey,
  isLocalTourDynamicRoutingEnabled,
} from "../env.js";
import { LocationServiceError } from "./errors.js";
import { OrsGeocodingProvider } from "./providers/ors/geocoding.js";
import { OrsRoutingProvider } from "./providers/ors/routing.js";
import type { GeocodingProvider, RoutingProvider } from "./types.js";

export function isGeocodingProviderConfigured(): boolean {
  const provider = getLocalTourRoutingProvider();
  if (provider === "ors") {
    return Boolean(getOrsApiKey());
  }
  return false;
}

export function isRoutingProviderConfigured(): boolean {
  if (!isLocalTourDynamicRoutingEnabled()) return false;
  const provider = getLocalTourRoutingProvider();
  if (provider === "ors") {
    return Boolean(getOrsApiKey());
  }
  return false;
}

export function createGeocodingProvider(options?: {
  fetchImpl?: typeof fetch;
  skipQuota?: boolean;
}): GeocodingProvider {
  const provider = getLocalTourRoutingProvider();
  if (provider === "ors") {
    if (!getOrsApiKey()) {
      throw new LocationServiceError(
        "PROVIDER_NOT_CONFIGURED",
        "OpenRouteService API key is not configured.",
        { provider: "ors" },
      );
    }
    return new OrsGeocodingProvider(options);
  }
  throw new LocationServiceError(
    "PROVIDER_NOT_CONFIGURED",
    `Unsupported location provider: ${provider}`,
    { provider },
  );
}

export function createRoutingProvider(options?: {
  fetchImpl?: typeof fetch;
  skipQuota?: boolean;
}): RoutingProvider {
  if (!isLocalTourDynamicRoutingEnabled()) {
    throw new LocationServiceError(
      "PROVIDER_NOT_CONFIGURED",
      "Dynamic road routing is disabled by configuration.",
    );
  }
  const provider = getLocalTourRoutingProvider();
  if (provider === "ors") {
    if (!getOrsApiKey()) {
      throw new LocationServiceError(
        "PROVIDER_NOT_CONFIGURED",
        "OpenRouteService API key is not configured.",
        { provider: "ors" },
      );
    }
    return new OrsRoutingProvider(options);
  }
  throw new LocationServiceError(
    "PROVIDER_NOT_CONFIGURED",
    `Unsupported routing provider: ${provider}`,
    { provider },
  );
}
