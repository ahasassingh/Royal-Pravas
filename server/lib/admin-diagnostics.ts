import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { buildDestinationIdentifier } from "../../contracts/admin-destinations.js";
import { normalizeDestinationKey } from "../../contracts/local-tour-customizer.js";
import type { getDb } from "../queries/connection.js";
import {
  env,
  getGeminiApiKey,
  getGeminiModel,
  getLocalTourRoutingProvider,
  getOrsApiKey,
  isEnquiryOnlyModeEnabled,
  isLocalTourCustomerPricingEnabled,
  isLocalTourDynamicRoutingEnabled,
} from "./env.js";
import { checkPublicRateLimit } from "./public-rate-limit.js";
import { OrsGeocodingProvider } from "./location-services/providers/ors/geocoding.js";
import { OrsRoutingProvider } from "./location-services/providers/ors/routing.js";
import {
  isGeocodingProviderConfigured,
  isRoutingProviderConfigured,
} from "./location-services/provider-factory.js";
import {
  classifyLocationDiagnosticCode,
  LocationServiceError,
} from "./location-services/errors.js";

export const DIAGNOSTIC_SERVICE_IDS = [
  "postgresql_database",
  "supabase_auth",
  "ors_geocoding",
  "ors_reverse_geocoding",
  "ors_directions",
  "ors_matrix",
  "dynamic_local_routing",
  "public_rate_limiting",
  "provider_quota_management",
  "gemini_ai",
  "email_smtp",
  "payment_mode",
] as const;

export type DiagnosticServiceId = (typeof DIAGNOSTIC_SERVICE_IDS)[number];

export type DiagnosticStatus =
  | "configured"
  | "operational"
  | "disabled"
  | "not_configured"
  | "degraded"
  | "unavailable"
  | "untested";

export interface ServiceDiagnosticItem {
  id: DiagnosticServiceId;
  name: string;
  category: "Core" | "Routing & Location" | "AI & Notifications" | "Payments";
  status: DiagnosticStatus;
  supportsLiveTest: boolean;
  lastCheckedAt: string | null;
  latencyMs: number | null;
  explanation: string;
  suggestedAction: string | null;
}

export function getServiceDiagnosticsSnapshot(): ServiceDiagnosticItem[] {
  const hasDb = Boolean(env.databaseUrl);
  const hasSupa = Boolean(env.supabaseUrl && env.supabaseAnonKey);
  const hasOrsKey = Boolean(getOrsApiKey());
  const geoCfg = isGeocodingProviderConfigured();
  const routeCfg = isRoutingProviderConfigured();
  const dynEnabled = isLocalTourDynamicRoutingEnabled();
  const hasRateSecret = Boolean(
    process.env.RATE_LIMIT_HMAC_SECRET?.trim() ||
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
  const hasGemini = Boolean(getGeminiApiKey());
  const hasSmtp = Boolean(env.smtpUser && env.smtpPass);
  const enquiryOnly = isEnquiryOnlyModeEnabled();

  return [
    {
      id: "postgresql_database",
      name: "PostgreSQL Database",
      category: "Core",
      status: hasDb ? "configured" : "not_configured",
      supportsLiveTest: true,
      lastCheckedAt: null,
      latencyMs: null,
      explanation: hasDb
        ? "Database connection string is configured. Run a live check to verify query latency."
        : "DATABASE_URL is not configured.",
      suggestedAction: hasDb ? null : "Set DATABASE_URL in server environment.",
    },
    {
      id: "supabase_auth",
      name: "Supabase Authentication",
      category: "Core",
      status: hasSupa ? "configured" : "not_configured",
      supportsLiveTest: true,
      lastCheckedAt: null,
      latencyMs: null,
      explanation: hasSupa
        ? "Supabase Auth project URL and public key are configured."
        : "Supabase Auth environment variables are incomplete.",
      suggestedAction: hasSupa
        ? null
        : "Verify SUPABASE_URL and SUPABASE_ANON_KEY.",
    },
    {
      id: "ors_geocoding",
      name: "OpenRouteService Geocoding",
      category: "Routing & Location",
      status: geoCfg ? "configured" : "not_configured",
      supportsLiveTest: true,
      lastCheckedAt: null,
      latencyMs: null,
      explanation: geoCfg
        ? "Forward address search & autocomplete provider is configured."
        : "ORS_API_KEY is missing or geocoding is disabled.",
      suggestedAction: geoCfg
        ? null
        : "Configure ORS_API_KEY in deployment settings.",
    },
    {
      id: "ors_reverse_geocoding",
      name: "OpenRouteService Reverse Geocoding",
      category: "Routing & Location",
      status: geoCfg ? "configured" : "not_configured",
      supportsLiveTest: true,
      lastCheckedAt: null,
      latencyMs: null,
      explanation: geoCfg
        ? "Map pin and GPS coordinate resolution is configured."
        : "ORS_API_KEY is missing.",
      suggestedAction: geoCfg
        ? null
        : "Configure ORS_API_KEY in deployment settings.",
    },
    {
      id: "ors_directions",
      name: "OpenRouteService Directions",
      category: "Routing & Location",
      status: routeCfg ? "configured" : "not_configured",
      supportsLiveTest: true,
      lastCheckedAt: null,
      latencyMs: null,
      explanation: routeCfg
        ? "Point-to-point road distance & duration provider is configured."
        : "ORS routing provider is not configured.",
      suggestedAction: routeCfg
        ? null
        : "Configure ORS_API_KEY in deployment settings.",
    },
    {
      id: "ors_matrix",
      name: "OpenRouteService Matrix Routing",
      category: "Routing & Location",
      status: routeCfg ? "configured" : "not_configured",
      supportsLiveTest: true,
      lastCheckedAt: null,
      latencyMs: null,
      explanation: routeCfg
        ? "Multi-stop travel-time matrix provider is configured."
        : "ORS routing provider is not configured.",
      suggestedAction: routeCfg
        ? null
        : "Configure ORS_API_KEY in deployment settings.",
    },
    {
      id: "dynamic_local_routing",
      name: "Dynamic Local Tour Routing",
      category: "Routing & Location",
      status: !dynEnabled
        ? "disabled"
        : hasOrsKey
        ? "configured"
        : "degraded",
      supportsLiveTest: false,
      lastCheckedAt: null,
      latencyMs: null,
      explanation: !dynEnabled
        ? "Global dynamic routing flag is disabled; itineraries use configured estimates."
        : hasOrsKey
        ? `Enabled using ${getLocalTourRoutingProvider().toUpperCase()}.`
        : "Global flag is enabled, but ORS_API_KEY is missing.",
      suggestedAction:
        dynEnabled && !hasOrsKey
          ? "Add ORS_API_KEY or disable LOCAL_TOUR_DYNAMIC_ROUTING_ENABLED."
          : null,
    },
    {
      id: "public_rate_limiting",
      name: "Public Rate Limiting",
      category: "Core",
      status: hasRateSecret ? "configured" : "not_configured",
      supportsLiveTest: true,
      lastCheckedAt: null,
      latencyMs: null,
      explanation: hasRateSecret
        ? "PostgreSQL-backed rate limiting secret is configured."
        : "RATE_LIMIT_HMAC_SECRET is missing; public endpoints fail closed in production.",
      suggestedAction: hasRateSecret
        ? null
        : "Configure RATE_LIMIT_HMAC_SECRET in deployment settings.",
    },
    {
      id: "provider_quota_management",
      name: "Provider Quota Management",
      category: "Routing & Location",
      status: hasDb ? "configured" : "not_configured",
      supportsLiveTest: true,
      lastCheckedAt: null,
      latencyMs: null,
      explanation: hasDb
        ? "Shared PostgreSQL daily & monthly routing quota ledger is enabled."
        : "Database unavailable for quota tracking.",
      suggestedAction: null,
    },
    {
      id: "gemini_ai",
      name: "Gemini AI Trip Planner",
      category: "AI & Notifications",
      status: hasGemini ? "configured" : "not_configured",
      supportsLiveTest: false,
      lastCheckedAt: null,
      latencyMs: null,
      explanation: hasGemini
        ? `API key configured for model ${getGeminiModel()}. Live quota is not consumed automatically.`
        : "GEMINI_API_KEY is not configured.",
      suggestedAction: hasGemini
        ? null
        : "Set GEMINI_API_KEY in server environment variables.",
    },
    {
      id: "email_smtp",
      name: "Email / SMTP Notifications",
      category: "AI & Notifications",
      status: hasSmtp ? "configured" : "not_configured",
      supportsLiveTest: false,
      lastCheckedAt: null,
      latencyMs: null,
      explanation: hasSmtp
        ? "SMTP credentials are configured. No test email is sent during diagnostics."
        : "SMTP credentials are not configured.",
      suggestedAction: hasSmtp
        ? null
        : "Configure SMTP_USER and SMTP_PASS in server environment.",
    },
    {
      id: "payment_mode",
      name: "Payment Mode",
      category: "Payments",
      status: enquiryOnly ? "disabled" : "configured",
      supportsLiveTest: false,
      lastCheckedAt: null,
      latencyMs: null,
      explanation: enquiryOnly
        ? "Enquiry-Only Mode is active. Online customer payments are disabled."
        : "Online payments enabled.",
      suggestedAction: null,
    },
  ];
}

export async function runSingleServiceDiagnostic(
  db: ReturnType<typeof getDb>,
  adminUserId: number,
  serviceId: DiagnosticServiceId,
): Promise<ServiceDiagnosticItem> {
  const snapshot = getServiceDiagnosticsSnapshot().find(
    (item) => item.id === serviceId,
  );
  if (!snapshot) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Unknown diagnostic service.",
    });
  }

  const rl = await checkPublicRateLimit({
    namespace: "loc_geocode",
    overrideKey: `admin_diag_single:${adminUserId}`,
    limit: 12,
    windowMs: 60_000,
  });
  if (!rl.allowed && rl.reason !== "rate_limiter_misconfigured") {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: `Rate limit reached. Wait ${rl.retryAfterSeconds}s before testing again.`,
    });
  }

  const nowIso = new Date().toISOString();
  const startedAt = Date.now();

  if (!snapshot.supportsLiveTest) {
    return {
      ...snapshot,
      lastCheckedAt: nowIso,
      latencyMs: 0,
    };
  }

  try {
    if (
      serviceId === "postgresql_database" ||
      serviceId === "public_rate_limiting" ||
      serviceId === "provider_quota_management"
    ) {
      await db.execute(sql`SELECT 1 AS ok`);
      if (
        serviceId === "public_rate_limiting" &&
        snapshot.status === "not_configured"
      ) {
        return {
          ...snapshot,
          status: "degraded",
          lastCheckedAt: nowIso,
          latencyMs: Date.now() - startedAt,
          explanation:
            "Database responded, but RATE_LIMIT_HMAC_SECRET is missing.",
        };
      }
      return {
        ...snapshot,
        status: "operational",
        lastCheckedAt: nowIso,
        latencyMs: Date.now() - startedAt,
        explanation: "Database health check succeeded.",
      };
    }

    if (serviceId === "supabase_auth") {
      if (!env.supabaseUrl || !env.supabaseAnonKey) {
        return {
          ...snapshot,
          status: "not_configured",
          lastCheckedAt: nowIso,
          latencyMs: Date.now() - startedAt,
        };
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      try {
        const res = await fetch(`${env.supabaseUrl}/auth/v1/health`, {
          headers: { apikey: env.supabaseAnonKey },
          signal: ctrl.signal,
        });
        const ok = res.ok;
        return {
          ...snapshot,
          status: ok ? "operational" : "degraded",
          lastCheckedAt: nowIso,
          latencyMs: Date.now() - startedAt,
          explanation: ok
            ? "Supabase Auth health endpoint responded."
            : `Supabase Auth returned HTTP ${res.status}.`,
        };
      } finally {
        clearTimeout(timer);
      }
    }

    // Real quota-backed ORS checks using public landmarks (never skipQuota!)
    const geocoder = new OrsGeocodingProvider();
    const router = new OrsRoutingProvider();
    const wakad = {
      label: "Wakad, Pune",
      latitude: 18.5913,
      longitude: 73.7389,
    };
    const shaniwar = {
      label: "Shaniwar Wada, Pune",
      latitude: 18.5196,
      longitude: 73.8553,
    };

    if (serviceId === "ors_geocoding") {
      const candidates = await geocoder.autocomplete({
        query: "Shaniwar Wada",
        pickupCity: "Pune",
        countryCode: "IN",
        limit: 3,
      });
      return {
        ...snapshot,
        status: "operational",
        lastCheckedAt: nowIso,
        latencyMs: Date.now() - startedAt,
        explanation: `Returned ${candidates.length} public landmark candidate(s) via quota-backed ORS geocoder.`,
      };
    }

    if (serviceId === "ors_reverse_geocoding") {
      const candidates = await geocoder.reverseGeocode({
        latitude: shaniwar.latitude,
        longitude: shaniwar.longitude,
        limit: 2,
      });
      return {
        ...snapshot,
        status: "operational",
        lastCheckedAt: nowIso,
        latencyMs: Date.now() - startedAt,
        explanation: `Resolved ${candidates.length} address candidate(s) for public landmark coordinates.`,
      };
    }

    if (serviceId === "ors_directions") {
      const leg = await router.getRoute({ origin: wakad, destination: shaniwar });
      const km =
        leg.distanceMetres != null
          ? Math.round((leg.distanceMetres / 1000) * 10) / 10
          : "?";
      const mins =
        leg.durationSeconds != null ? Math.round(leg.durationSeconds / 60) : "?";
      return {
        ...snapshot,
        status: leg.status === "ok" ? "operational" : "degraded",
        lastCheckedAt: nowIso,
        latencyMs: Date.now() - startedAt,
        explanation: `Wakad → Shaniwar Wada routed (${km} km, ${mins} min).`,
      };
    }

    if (serviceId === "ors_matrix") {
      const matrix = await router.getMatrix({
        origins: [wakad],
        destinations: [shaniwar],
      });
      const cell = matrix.entries[0]?.[0];
      const km =
        cell?.distanceMetres != null
          ? Math.round((cell.distanceMetres / 1000) * 10) / 10
          : "?";
      const mins =
        cell?.durationSeconds != null
          ? Math.round(cell.durationSeconds / 60)
          : "?";
      return {
        ...snapshot,
        status: cell?.status === "ok" ? "operational" : "degraded",
        lastCheckedAt: nowIso,
        latencyMs: Date.now() - startedAt,
        explanation: cell
          ? `Matrix check succeeded (${km} km, ${mins} min).`
          : "Matrix check succeeded.",
      };
    }

    return snapshot;
  } catch (err) {
    const code =
      err instanceof LocationServiceError
        ? classifyLocationDiagnosticCode(err)
        : "UNAVAILABLE";
    return {
      ...snapshot,
      status: "unavailable",
      lastCheckedAt: nowIso,
      latencyMs: Date.now() - startedAt,
      explanation: `Check failed (${code}). Verify provider key, quota, and network connectivity.`,
      suggestedAction: "Inspect server logs and verify environment variables.",
    };
  }
}

export async function getLocalTourHealthSummary(db: ReturnType<typeof getDb>) {
  const [packages, attractions, vehiclePricing, packageHotels] =
    await Promise.all([
      db.select().from(schema.localTourPackages),
      db.select().from(schema.localTourAttractions),
      db
        .select({
          packageId: schema.localTourVehiclePricing.packageId,
          isActive: schema.localTourVehiclePricing.isActive,
        })
        .from(schema.localTourVehiclePricing),
      db
        .select({
          packageId: schema.localTourPackageHotels.packageId,
        })
        .from(schema.localTourPackageHotels),
    ]);

  const groupMap = new Map<
    string,
    {
      identifier: string;
      title: string;
      departureCity: string;
      destinationKey: string;
      packages: typeof packages;
    }
  >();

  for (const p of packages) {
    const destKey = normalizeDestinationKey(p.destination);
    const identifier = buildDestinationIdentifier(p.departureCity, p.destination);
    const existing = groupMap.get(identifier);
    if (existing) {
      existing.packages.push(p);
    } else {
      groupMap.set(identifier, {
        identifier,
        title: p.destination,
        departureCity: p.departureCity,
        destinationKey: destKey,
        packages: [p],
      });
    }
  }

  const verifiedAttractions = attractions.filter(
    (a) => a.coordinateVerificationStatus === "verified",
  ).length;
  const missingCoordinates = attractions.filter(
    (a) => a.latitude == null || a.longitude == null,
  ).length;
  const roadAccessReviews = attractions.filter(
    (a) =>
      a.roadAccessLatitude != null &&
      a.roadAccessLongitude != null &&
      a.coordinateVerificationStatus !== "verified",
  ).length;
  const missingPhotos = attractions.filter(
    (a) => !a.images || a.images.length === 0,
  ).length;

  const globalDynamic = isLocalTourDynamicRoutingEnabled();
  const providerKeyConfigured = Boolean(getOrsApiKey());
  const effectiveProviderAvailable = globalDynamic && providerKeyConfigured;

  const packagesDynamicEnabled = packages.filter(
    (p) =>
      p.planningPolicy?.dynamicRoutingEnabled !== false &&
      effectiveProviderAvailable,
  ).length;
  const packagesDynamicUnavailable = packages.length - packagesDynamicEnabled;

  const pkgWithActiveRates = new Set(
    vehiclePricing.filter((v) => v.isActive).map((v) => v.packageId),
  );
  const pkgWithHotels = new Set(packageHotels.map((h) => h.packageId));

  const missingVehicleRatesCount = packages.filter(
    (p) => !pkgWithActiveRates.has(p.id),
  ).length;
  const missingHotelAssignmentsCount = packages.filter(
    (p) => p.durationDays > 1 && !pkgWithHotels.has(p.id),
  ).length;

  const destinationBreakdown = Array.from(groupMap.values()).map((g) => {
    const destAttrs = attractions.filter(
      (a) =>
        normalizeDestinationKey(a.destination) === g.destinationKey,
    );
    const missingCoords = destAttrs.filter(
      (a) => a.latitude == null || a.longitude == null,
    ).length;
    const missingImgs = destAttrs.filter(
      (a) => !a.images || a.images.length === 0,
    ).length;
    const missingRates = g.packages.filter(
      (p) => !pkgWithActiveRates.has(p.id),
    ).length;
    return {
      identifier: g.identifier,
      title: g.title,
      departureCity: g.departureCity,
      packageCount: g.packages.length,
      attractionCount: destAttrs.length,
      missingCoords,
      missingImgs,
      missingRates,
    };
  });

  return {
    totalDestinations: groupMap.size,
    totalPackages: packages.length,
    totalAttractions: attractions.length,
    verifiedAttractions,
    missingCoordinates,
    roadAccessReviews,
    missingPhotos,
    packagesDynamicEnabled,
    packagesDynamicUnavailable,
    missingVehicleRatesCount,
    missingHotelAssignmentsCount,
    globalDynamicRoutingEnabled: globalDynamic,
    routingProviderConfigured: providerKeyConfigured,
    routingProviderName: getLocalTourRoutingProvider().toUpperCase(),
    customerPricingEnabled: isLocalTourCustomerPricingEnabled(),
    destinationBreakdown,
  };
}
