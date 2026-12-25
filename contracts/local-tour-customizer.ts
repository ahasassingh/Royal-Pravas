import { z } from "zod";
import { normalizedLocationSchema } from "./location-services.js";

export const WALKING_INTENSITIES = ["low", "moderate", "high"] as const;
export type WalkingIntensity = (typeof WALKING_INTENSITIES)[number];

export const RECOMMENDED_VISIT_TIMES = [
  "morning",
  "afternoon",
  "evening",
  "anytime",
] as const;
export type RecommendedVisitTime = (typeof RECOMMENDED_VISIT_TIMES)[number];

export const WEEKLY_CLOSURE_DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;
export type WeeklyClosureDay = (typeof WEEKLY_CLOSURE_DAYS)[number];

export const ATTRACTION_CATEGORIES = [
  "heritage",
  "spiritual",
  "nature",
  "beach",
  "hill_station",
  "museum",
  "shopping",
  "food_culture",
  "adventure",
  "family",
  "other",
] as const;
export type AttractionCategory = (typeof ATTRACTION_CATEGORIES)[number];

export const OPENING_HOURS_MODES = [
  "fixed_hours",
  "open_24_hours",
  "unknown",
] as const;
export type OpeningHoursMode = (typeof OPENING_HOURS_MODES)[number];

export const TRAVEL_PACES = ["relaxed", "balanced", "fast_paced"] as const;
export type TravelPace = (typeof TRAVEL_PACES)[number];

export const TRAVEL_ESTIMATE_SOURCES = [
  "admin_configured",
  "cached_route",
  "coordinate_estimate",
  "manual_survey",
] as const;
export type TravelEstimateSource = (typeof TRAVEL_ESTIMATE_SOURCES)[number];

export const TRAVEL_VERIFICATION_STATUSES = [
  "unverified",
  "agency_verified",
  "approximate",
] as const;
export type TravelVerificationStatus =
  (typeof TRAVEL_VERIFICATION_STATUSES)[number];

export const FEASIBILITY_STATUSES = [
  "comfortable",
  "overloaded_requires_extension",
  "infeasible",
  "requires_agency_verification",
  "custom_planning_required",
] as const;
export type FeasibilityStatus = (typeof FEASIBILITY_STATUSES)[number];

export const ESTIMATION_CONFIDENCE_LEVELS = ["high", "medium", "low"] as const;
export type EstimationConfidence =
  (typeof ESTIMATION_CONFIDENCE_LEVELS)[number];

export function normalizeDestinationKey(destination: string): string {
  return destination
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function normalizeZoneKey(zone: string): string {
  return zone
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

const TIME_24H_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValid24HourTime(value: string): boolean {
  return TIME_24H_RE.test(value.trim());
}

export const driverConstraintsSchema = z
  .object({
    maxDriverDutyMinutes: z.number().int().min(120).max(960).default(660),
    maxDrivingMinutes: z.number().int().min(60).max(720).default(480),
    continuousDrivingLimitMinutes: z.number().int().min(60).max(480).default(240),
    requiredDriverRestMinutes: z.number().int().min(15).max(180).default(45),
    minOvernightRestMinutes: z.number().int().min(360).max(720).default(480),
    additionalDriverThresholdMinutes: z.number().int().min(240).max(960).default(600),
    requireAdditionalDriverOnExceed: z.boolean().default(true),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.maxDrivingMinutes > data.maxDriverDutyMinutes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maxDrivingMinutes"],
        message:
          "Maximum driving duration cannot exceed maximum driver duty duration.",
      });
    }
    if (data.continuousDrivingLimitMinutes > data.maxDrivingMinutes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["continuousDrivingLimitMinutes"],
        message:
          "Continuous driving limit cannot exceed maximum daily driving duration.",
      });
    }
  });

export type DriverConstraints = z.infer<typeof driverConstraintsSchema>;

export const DEFAULT_MAX_DURATION_DAYS = 5;

export const TOUR_MODES = ["one_day", "multi_day"] as const;
export type TourMode = (typeof TOUR_MODES)[number];

export const localTourPlanningPolicySchema = z
  .object({
    comfortableDailyMinutes: z.number().int().min(120).max(840).default(480),
    maxDailyMinutes: z.number().int().min(180).max(960).default(600),
    comfortableLocalSightseeingMinutes: z
      .number()
      .int()
      .min(120)
      .max(840)
      .default(480),
    maxLocalSightseeingMinutes: z
      .number()
      .int()
      .min(180)
      .max(960)
      .default(600),
    comfortableDayTotalMinutes: z
      .number()
      .int()
      .min(180)
      .max(1080)
      .default(930),
    maxDayTotalMinutes: z.number().int().min(240).max(1200).default(1020),
    targetSightseeingEndMinute: z
      .number()
      .int()
      .min(720)
      .max(1380)
      .default(1140),
    targetHotelArrivalMinute: z
      .number()
      .int()
      .min(960)
      .max(1320)
      .default(1140),
    targetSameDayDropOffMinute: z
      .number()
      .int()
      .min(1080)
      .max(1439)
      .default(1350),
    standardOneDayAttractionThreshold: z
      .number()
      .int()
      .min(1)
      .max(12)
      .default(5),
    oneDayPreferredSightseeingEndTime: z
      .string()
      .regex(TIME_24H_RE, "Preferred sightseeing end time must be HH:MM")
      .default("16:30"),
    oneDayLatestSightseeingEndTime: z
      .string()
      .regex(TIME_24H_RE, "Latest sightseeing end time must be HH:MM")
      .default("17:00"),
    oneDayPreferredDropoffTime: z
      .string()
      .regex(TIME_24H_RE, "Preferred drop-off time must be HH:MM")
      .default("19:00"),
    oneDayLatestDropoffTime: z
      .string()
      .regex(TIME_24H_RE, "Latest drop-off time must be HH:MM")
      .default("20:00"),
    overnightPreferredHotelArrivalTime: z
      .string()
      .regex(TIME_24H_RE, "Overnight hotel arrival time must be HH:MM")
      .default("19:00"),
    recommendedAttractionsPerDay: z.number().int().min(1).max(12).default(5),
    maxAttractionsPerDay: z.number().int().min(1).max(15).default(8),
    lunchBreakMinutes: z.number().int().min(0).max(180).default(60),
    otherRestMinutes: z.number().int().min(0).max(180).default(30),
    trafficBufferPercent: z.number().int().min(0).max(100).default(20),
    defaultTravelPace: z.enum(TRAVEL_PACES).default("balanced"),
    requireOvernightHotel: z.boolean().default(true),
    oneDaySupported: z.boolean().default(true),
    oneDayDisabledReason: z.string().trim().max(400).nullable().optional(),
    dynamicRoutingEnabled: z.boolean().default(false),
    driverConstraints: driverConstraintsSchema.default({
      maxDriverDutyMinutes: 660,
      maxDrivingMinutes: 480,
      continuousDrivingLimitMinutes: 240,
      requiredDriverRestMinutes: 45,
      minOvernightRestMinutes: 480,
      additionalDriverThresholdMinutes: 600,
      requireAdditionalDriverOnExceed: true,
    }),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.comfortableDailyMinutes > data.maxDailyMinutes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["comfortableDailyMinutes"],
        message:
          "Comfortable daily duration cannot exceed maximum daily duration.",
      });
    }
    if (data.recommendedAttractionsPerDay > data.maxAttractionsPerDay) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recommendedAttractionsPerDay"],
        message:
          "Recommended attractions per day cannot exceed maximum attractions per day.",
      });
    }
    if (
      data.oneDayPreferredSightseeingEndTime >
      data.oneDayLatestSightseeingEndTime
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["oneDayPreferredSightseeingEndTime"],
        message:
          "Preferred sightseeing completion time cannot exceed latest sightseeing completion time.",
      });
    }
    if (data.oneDayPreferredDropoffTime > data.oneDayLatestDropoffTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["oneDayPreferredDropoffTime"],
        message:
          "Preferred home arrival time cannot exceed latest home arrival time.",
      });
    }
    if (data.oneDayLatestSightseeingEndTime > data.oneDayLatestDropoffTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["oneDayLatestSightseeingEndTime"],
        message:
          "Latest sightseeing completion time cannot exceed latest home arrival time.",
      });
    }
  });

export type LocalTourPlanningPolicy = z.infer<
  typeof localTourPlanningPolicySchema
>;

export const DEFAULT_LOCAL_TOUR_PLANNING_POLICY: LocalTourPlanningPolicy =
  localTourPlanningPolicySchema.parse({});

export function mergeWithDefaultPlanningPolicy(
  partial?: Partial<LocalTourPlanningPolicy> | null,
): LocalTourPlanningPolicy {
  if (!partial) return DEFAULT_LOCAL_TOUR_PLANNING_POLICY;
  return localTourPlanningPolicySchema.parse({
    ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
    ...partial,
    driverConstraints: {
      ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY.driverConstraints,
      ...(partial.driverConstraints ?? {}),
    },
  });
}

// Pickup & intercity travel foundations (used in LT-C2..LT-C4)
export const localTourPickupDropSpecSchema = z.object({
  pickupCity: z.string().trim().min(1).max(120),
  pickupLocation: z.string().trim().min(1).max(500),
  dropCity: z.string().trim().min(1).max(120),
  dropLocation: z.string().trim().min(1).max(500),
  isIntercityPickup: z.boolean(),
  outboundJourneyMinutes: z.number().int().min(0).nullable(),
  returnJourneyMinutes: z.number().int().min(0).nullable(),
  overnightHotelZone: z.string().trim().max(120).nullable().optional(),
});
export type LocalTourPickupDropSpec = z.infer<
  typeof localTourPickupDropSpecSchema
>;

// Enquiry confirmation & snapshot foundations (Sections 5 & 6)
export interface LocalTourAttractionSnapshotItem {
  attractionId: number;
  name: string;
  destination: string;
  zone: string;
  estimatedVisitMinutes: number;
  isMustVisit: boolean;
  indicativeEntryFeePaise: number | null;
}

export interface LocalTourFeasibilitySnapshot {
  feasibilityStatus: FeasibilityStatus;
  recommendedDays: number;
  overnightNights: number;
  autoRecommendedDays?: number;
  minimumFeasibleDays?: number;
  canUpgradeToTwoDays?: boolean;
  exceedsOneDayAttractionThreshold?: boolean;
  overnightSelectionReason?:
    | "not_required"
    | "voluntary"
    | "attraction_threshold"
    | "operational_constraint";
  requestedTourMode?: TourMode;
  oneDaySightseeingEndTime?: string | null;
  oneDayLatestSightseeingDeadline?: string | null;
  oneDayExpectedDropoffTime?: string | null;
  oneDayLatestDropoffDeadline?: string | null;
  oneDayTimingOverrunMinutes?: number;
  recommendMultiDayConversion?: boolean;
  infeasibilityReasons?: string[];
  totalVisitMinutes: number;
  totalTravelMinutes: number;
  totalBreakMinutes: number;
  estimationConfidence: EstimationConfidence;
  agencyVerificationRequired: boolean;
  warnings: string[];
  reasonsForAdditionalDays: string[];
  pickupDrop: LocalTourPickupDropSpec;
  confirmedItineraryRevision: string;
  customerDurationConfirmed: boolean;
  customerConfirmedAt: string | null;
}

export function computeCustomItineraryFingerprint(input: {
  packageId: number;
  selectedAttractionIds: number[];
  mustVisitAttractionIds: number[];
  travelDate?: string | null;
  pickupLocation?: string | null;
  dropLocation?: string | null;
  adults: number;
  children: number;
  travelPace: TravelPace;
  recommendedDays: number;
}): string {
  const canonical = JSON.stringify({
    p: input.packageId,
    a: [...input.selectedAttractionIds].sort((x, y) => x - y),
    m: [...input.mustVisitAttractionIds].sort((x, y) => x - y),
    d: input.travelDate ?? "",
    pu: (input.pickupLocation ?? "").trim().toLowerCase(),
    dr: (input.dropLocation ?? "").trim().toLowerCase(),
    ad: input.adults,
    ch: input.children,
    tp: input.travelPace,
    rd: input.recommendedDays,
  });
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `rev_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

// =============================================================================
// ADMIN CRUD ZOD SCHEMAS (LT-C1)
// =============================================================================

const attractionBaseSchema = z.object({
  destination: z.string().trim().min(1, "Destination is required").max(150),
  name: z.string().trim().min(1, "Attraction name is required").max(255),
  shortDescription: z
    .string()
    .trim()
    .min(1, "Short description is required")
    .max(2000),
  images: z.array(z.string().trim().min(1).max(500)).max(10).default([]),
  zone: z.string().trim().min(1, "Geographical zone is required").max(120),
  latitude: z
    .number()
    .min(-90, "Latitude must be >= -90")
    .max(90, "Latitude must be <= 90")
    .nullable()
    .optional(),
  longitude: z
    .number()
    .min(-180, "Longitude must be >= -180")
    .max(180, "Longitude must be <= 180")
    .nullable()
    .optional(),
  estimatedVisitMinutes: z
    .number()
    .int()
    .min(5, "Estimated visit duration must be at least 5 minutes")
    .max(1440, "Estimated visit duration cannot exceed 1440 minutes"),
  openingHoursMode: z.enum(OPENING_HOURS_MODES).default("unknown"),
  openingTime: z
    .string()
    .trim()
    .regex(TIME_24H_RE, "Opening time must be HH:MM (24-hour)")
    .nullable()
    .optional(),
  closingTime: z
    .string()
    .trim()
    .regex(TIME_24H_RE, "Closing time must be HH:MM (24-hour)")
    .nullable()
    .optional(),
  weeklyClosureDays: z.array(z.enum(WEEKLY_CLOSURE_DAYS)).max(7).default([]),
  indicativeEntryFeePaise: z
    .number()
    .int()
    .min(0, "Entry fee cannot be negative")
    .nullable()
    .optional(),
  category: z.enum(ATTRACTION_CATEGORIES).default("other"),
  accessibilityInfo: z.string().trim().max(1000).nullable().optional(),
  walkingIntensity: z.enum(WALKING_INTENSITIES).default("moderate"),
  recommendedVisitTime: z.enum(RECOMMENDED_VISIT_TIMES).default("anytime"),
  isActive: z.boolean().default(true),
});

function validateAttractionTiming(
  data: z.infer<typeof attractionBaseSchema>,
  ctx: z.RefinementCtx,
) {
  if (
    (data.latitude != null && data.longitude == null) ||
    (data.latitude == null && data.longitude != null)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["latitude"],
      message: "Provide both latitude and longitude, or leave both empty.",
    });
  }

  if (data.openingHoursMode === "fixed_hours") {
    if (!data.openingTime || !data.closingTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["openingTime"],
        message:
          "Opening and closing times are required when mode is fixed_hours.",
      });
    } else if (data.closingTime <= data.openingTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["closingTime"],
        message: "Closing time must be after opening time.",
      });
    }
  }
}

export const createAttractionSchema = attractionBaseSchema.superRefine(
  validateAttractionTiming,
);

export const updateAttractionSchema = attractionBaseSchema
  .extend({
    id: z.number().int().positive(),
  })
  .superRefine(validateAttractionTiming);

export const packageAttractionSelectionRulesSchema = z
  .object({
    mustIncludeByDefault: z.boolean().optional(),
    maxPerDayGroupHint: z.string().trim().max(100).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict()
  .nullable()
  .optional();

export const assignAttractionToPackageSchema = z.object({
  packageId: z.number().int().positive(),
  attractionId: z.number().int().positive(),
  displayOrder: z.number().int().min(0).optional(),
  isDefaultSelected: z.boolean().default(false),
  visitDurationOverrideMinutes: z
    .number()
    .int()
    .min(5)
    .max(1440)
    .nullable()
    .optional(),
  selectionRules: packageAttractionSelectionRulesSchema,
});

export const updatePackageAttractionSchema = z.object({
  id: z.number().int().positive(),
  isDefaultSelected: z.boolean().optional(),
  visitDurationOverrideMinutes: z
    .number()
    .int()
    .min(5)
    .max(1440)
    .nullable()
    .optional(),
  selectionRules: packageAttractionSelectionRulesSchema,
});

export const reorderPackageAttractionsSchema = z.object({
  packageId: z.number().int().positive(),
  mappingIds: z.array(z.number().int().positive()).min(1),
});

export const upsertZoneTravelTimeSchema = z.object({
  destination: z.string().trim().min(1, "Destination is required").max(150),
  fromZone: z.string().trim().min(1, "Origin zone is required").max(120),
  toZone: z.string().trim().min(1, "Destination zone is required").max(120),
  estimatedMinutes: z
    .number()
    .int()
    .min(0, "Estimated travel minutes cannot be negative")
    .max(1440),
  estimatedDistanceKm: z
    .number()
    .min(0, "Estimated distance cannot be negative")
    .max(2000)
    .nullable()
    .optional(),
  estimateSource: z.enum(TRAVEL_ESTIMATE_SOURCES).default("admin_configured"),
  verificationStatus: z
    .enum(TRAVEL_VERIFICATION_STATUSES)
    .default("unverified"),
  lastVerifiedAt: z
    .string()
    .regex(ISO_DATE_RE, "Last verified date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const updatePackagePlanningConfigSchema = z.object({
  packageId: z.number().int().positive(),
  isCustomizable: z.boolean(),
  maxDurationDays: z.number().int().min(1).max(14),
  planningPolicy: localTourPlanningPolicySchema,
});

export const upsertIntercityTravelTimeSchema = z.object({
  originCity: z.string().trim().min(1, "Origin city is required").max(150),
  destination: z.string().trim().min(1, "Destination is required").max(150),
  destinationEntryZone: z.string().trim().max(120).nullable().optional(),
  estimatedMinutes: z
    .number()
    .int()
    .min(1, "Intercity travel minutes must be positive")
    .max(2880),
  estimatedDistanceKm: z
    .number()
    .min(0, "Estimated distance cannot be negative")
    .max(5000)
    .nullable()
    .optional(),
  estimateSource: z.enum(TRAVEL_ESTIMATE_SOURCES).default("admin_configured"),
  verificationStatus: z
    .enum(TRAVEL_VERIFICATION_STATUSES)
    .default("unverified"),
  lastVerifiedAt: z
    .string()
    .regex(ISO_DATE_RE, "Last verified date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const deleteIntercityTravelTimeSchema = z.object({
  id: z.number().int().positive(),
});

// =============================================================================
// PHASE LT-C2: FEASIBILITY & DAY-WISE SCHEDULING CONTRACTS
// =============================================================================

export const SCHEDULING_ENGINE_VERSION = "lt-c7-v1" as const;
export const DEFAULT_DESTINATION_TIMEZONE = "Asia/Kolkata" as const;
export const MAX_CUSTOM_ATTRACTIONS_PER_SIMULATION = 40 as const;

export const childAgeArraySchema = z
  .array(
    z
      .number()
      .int()
      .min(0, "Child age must be 0 or above.")
      .max(
        9,
        "Children aged 10 years and above must be counted as adults.",
      ),
  )
  .max(50)
  .optional();

export const ITINERARY_BLOCK_CATEGORIES = [
  "pickup",
  "intercity_travel",
  "local_travel",
  "sightseeing",
  "meal_break",
  "rest_break",
  "hotel_checkin",
  "hotel_checkout",
  "drop_off",
] as const;
export type ItineraryBlockCategory =
  (typeof ITINERARY_BLOCK_CATEGORIES)[number];

export const RESOLVED_TRAVEL_SOURCES = [
  ...TRAVEL_ESTIMATE_SOURCES,
  "attraction_specific",
  "provider_routing",
  "same_location",
  "unknown",
] as const;
export type ResolvedTravelSource = (typeof RESOLVED_TRAVEL_SOURCES)[number];

export const feasibilityAttractionInputSchema = z.object({
  attractionId: z.number().int().positive(),
  name: z.string().trim().min(1).max(255),
  destination: z.string().trim().min(1).max(150),
  destinationKey: z.string().trim().min(1).max(120),
  zone: z.string().trim().min(1).max(120),
  zoneKey: z.string().trim().min(1).max(120),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  roadAccessible: z.boolean().optional(),
  roadAccessLabel: z.string().trim().max(255).nullable().optional(),
  roadAccessLatitude: z.number().min(-90).max(90).nullable().optional(),
  roadAccessLongitude: z.number().min(-180).max(180).nullable().optional(),
  sameStopGroupKey: z.string().trim().max(120).nullable().optional(),
  estimatedVisitMinutes: z.number().int().min(1).max(1440),
  visitDurationOverrideMinutes: z
    .number()
    .int()
    .min(1)
    .max(1440)
    .nullable()
    .optional(),
  displayOrder: z.number().int().min(0).default(0),
  openingHoursMode: z.enum(OPENING_HOURS_MODES).default("unknown"),
  openingTime: z
    .string()
    .regex(TIME_24H_RE)
    .nullable()
    .optional(),
  closingTime: z
    .string()
    .regex(TIME_24H_RE)
    .nullable()
    .optional(),
  weeklyClosureDays: z.array(z.enum(WEEKLY_CLOSURE_DAYS)).default([]),
  recommendedVisitTime: z.enum(RECOMMENDED_VISIT_TIMES).default("anytime"),
  walkingIntensity: z.enum(WALKING_INTENSITIES).default("moderate"),
  indicativeEntryFeePaise: z.number().int().min(0).nullable().optional(),
  transportMode: z.enum(["road", "ferry_or_non_road"]).default("road"),
  isActive: z.boolean().default(true),
  revisionToken: z.string().trim().max(128).optional(),
});
export type FeasibilityAttractionInput = z.infer<
  typeof feasibilityAttractionInputSchema
>;

export const feasibilityZoneTravelInputSchema = z.object({
  fromZoneKey: z.string().trim().min(1).max(120),
  toZoneKey: z.string().trim().min(1).max(120),
  estimatedMinutes: z.number().int().min(0).max(1440),
  estimatedDistanceKm: z.number().min(0).max(2000).nullable().optional(),
  estimateSource: z.enum(TRAVEL_ESTIMATE_SOURCES).default("admin_configured"),
  verificationStatus: z
    .enum(TRAVEL_VERIFICATION_STATUSES)
    .default("unverified"),
});
export type FeasibilityZoneTravelInput = z.infer<
  typeof feasibilityZoneTravelInputSchema
>;

export const feasibilityAttractionTravelInputSchema = z.object({
  fromAttractionId: z.number().int().positive(),
  toAttractionId: z.number().int().positive(),
  estimatedMinutes: z.number().int().min(0).max(1440),
  estimatedDistanceKm: z.number().min(0).max(2000).nullable().optional(),
  estimateSource: z.enum(TRAVEL_ESTIMATE_SOURCES).default("admin_configured"),
  verificationStatus: z
    .enum(TRAVEL_VERIFICATION_STATUSES)
    .default("unverified"),
});
export type FeasibilityAttractionTravelInput = z.infer<
  typeof feasibilityAttractionTravelInputSchema
>;

export const feasibilityIntercityTravelInputSchema = z.object({
  originCityKey: z.string().trim().min(1).max(120),
  destinationKey: z.string().trim().min(1).max(120),
  destinationEntryZoneKey: z.string().trim().max(120).default(""),
  estimatedMinutes: z.number().int().min(1).max(2880),
  estimatedDistanceKm: z.number().min(0).max(5000).nullable().optional(),
  estimateSource: z.enum(TRAVEL_ESTIMATE_SOURCES).default("admin_configured"),
  verificationStatus: z
    .enum(TRAVEL_VERIFICATION_STATUSES)
    .default("unverified"),
});
export type FeasibilityIntercityTravelInput = z.infer<
  typeof feasibilityIntercityTravelInputSchema
>;

export const feasibilityHotelLocationInputSchema = z
  .object({
    name: z.string().trim().max(255).nullable().optional(),
    zone: z.string().trim().max(120).nullable().optional(),
    zoneKey: z.string().trim().max(120).nullable().optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
  })
  .nullable()
  .optional();

export const resolvedEndpointRouteInputSchema = z.object({
  direction: z.enum([
    "pickup_to_attraction",
    "attraction_to_drop",
    "attraction_to_hotel",
    "hotel_to_attraction",
    "hotel_to_drop",
  ]),
  attractionId: z.number().int().positive(),
  durationMinutes: z.number().int().min(0).nullable(),
  distanceKm: z.number().min(0).nullable(),
  estimateSource: z.enum([
    "provider_routing",
    "admin_configured",
    "coordinate_estimate",
    "unknown",
  ]),
  status: z.enum(["ok", "unreachable", "unavailable", "same_location"]),
  verificationRequired: z.boolean().default(false),
  notes: z.string().trim().max(400).nullable().optional(),
});
export type ResolvedEndpointRouteInput = z.infer<
  typeof resolvedEndpointRouteInputSchema
>;

export const feasibilityInputSchema = z
  .object({
    packageId: z.number().int().positive(),
    destination: z.string().trim().min(1).max(150),
    destinationKey: z.string().trim().min(1).max(120),
    destinationTimezone: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .default(DEFAULT_DESTINATION_TIMEZONE),
    maxDurationDays: z.number().int().min(1).max(14),
    selectedAttractionIds: z
      .array(z.number().int().positive())
      .min(1, "Select at least one attraction")
      .max(MAX_CUSTOM_ATTRACTIONS_PER_SIMULATION),
    mustVisitAttractionIds: z.array(z.number().int().positive()).default([]),
    attractions: z.array(feasibilityAttractionInputSchema).min(1),
    travelDate: z.string().regex(ISO_DATE_RE, "Travel date must be YYYY-MM-DD"),
    preferredPickupTime: z
      .string()
      .regex(TIME_24H_RE, "Pickup time must be HH:MM")
      .default("07:00"),
    pickupCity: z.string().trim().min(1).max(120),
    pickupLocation: z.string().trim().min(1).max(500),
    pickupResolvedLocation: normalizedLocationSchema.nullable().optional(),
    dropCity: z.string().trim().min(1).max(120),
    dropLocation: z.string().trim().min(1).max(500),
    dropResolvedLocation: normalizedLocationSchema.nullable().optional(),
    adults: z.number().int().min(1).max(50),
    children: z.number().int().min(0).max(50).default(0),
    childAges: childAgeArraySchema,
    seniorCitizens: z.number().int().min(0).max(50).default(0),
    travelPace: z.enum(TRAVEL_PACES).default("balanced"),
    preferOvernightStay: z.boolean().optional(),
    tourMode: z.enum(TOUR_MODES).optional(),
    planningPolicy: localTourPlanningPolicySchema,
    zoneTravelTimes: z.array(feasibilityZoneTravelInputSchema).default([]),
    attractionTravelTimes: z
      .array(feasibilityAttractionTravelInputSchema)
      .default([]),
    intercityTravelTimes: z
      .array(feasibilityIntercityTravelInputSchema)
      .default([]),
    resolvedEndpointRoutes: z
      .array(resolvedEndpointRouteInputSchema)
      .optional(),
    dynamicAttractionRoutes: z
      .array(feasibilityAttractionTravelInputSchema)
      .optional(),
    hotelLocation: feasibilityHotelLocationInputSchema,
  })
  .superRefine((data, ctx) => {
    const uniqueSelected = new Set(data.selectedAttractionIds);
    if (uniqueSelected.size !== data.selectedAttractionIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["selectedAttractionIds"],
        message: "Duplicate attractions are not allowed in selectedAttractionIds.",
      });
    }
    const mustSet = new Set(data.mustVisitAttractionIds);
    for (const id of mustSet) {
      if (!uniqueSelected.has(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["mustVisitAttractionIds"],
          message: `Must-visit attraction #${id} must be included in selectedAttractionIds.`,
        });
      }
    }
    const attractionMap = new Map(
      data.attractions.map((a) => [a.attractionId, a]),
    );
    for (const id of uniqueSelected) {
      const attr = attractionMap.get(id);
      if (!attr) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["selectedAttractionIds"],
          message: `Selected attraction #${id} does not belong to this package.`,
        });
      } else if (!attr.isActive) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["selectedAttractionIds"],
          message: `Selected attraction "${attr.name}" is inactive.`,
        });
      }
    }
  });
export type FeasibilityInput = z.infer<typeof feasibilityInputSchema>;

export interface ScheduledItineraryBlock {
  order: number;
  category: ItineraryBlockCategory;
  title: string;
  startTime: string;
  endTime: string;
  startMinute: number;
  endMinute: number;
  durationMinutes: number;
  attractionId: number | null;
  fromZone: string | null;
  toZone: string | null;
  travelEstimateSource: ResolvedTravelSource | null;
  travelEstimateMissing: boolean;
  estimatedDistanceKm?: number | null;
  timingProvisional?: boolean;
  driverDrivingMinutes: number;
  driverDutyMinutes: number;
  isQualifyingDriverRest: boolean;
  notes: string | null;
}

export interface DayConstraintValidationResult {
  withinComfortDuration: boolean;
  withinMaxDuration: boolean;
  withinRecommendedAttractions: boolean;
  withinMaxAttractions: boolean;
  withinDriverDutyLimit: boolean;
  withinDriverDrivingLimit: boolean;
  withinContinuousDrivingLimit: boolean;
  hasQualifyingDriverRest: boolean;
  meetsOvernightRestRequirement: boolean;
  violations: string[];
}

export interface ProposedItineraryDay {
  dayNumber: number;
  date: string;
  title: string;
  startTime: string;
  endTime: string;
  attractionIds: number[];
  attractionCount: number;
  blocks: ScheduledItineraryBlock[];
  visitMinutes: number;
  travelMinutes: number;
  breakMinutes: number;
  localTravelMinutes?: number;
  intercityTravelMinutes?: number;
  localWorkloadMinutes?: number;
  startingLocationLabel?: string;
  endingLocationLabel?: string;
  customerDurationMinutes: number;
  driverDutyMinutes: number;
  driverDrivingMinutes: number;
  maxContinuousDrivingMinutes: number;
  qualifyingDriverRestMinutes: number;
  overnightStayRequired: boolean;
  overnightZone: string | null;
  warnings: string[];
  constraintValidation: DayConstraintValidationResult;
}

export interface UnscheduledAttractionReason {
  attractionId: number;
  name: string;
  isMustVisit: boolean;
  reasonCode:
    | "closed_on_all_candidate_days"
    | "opening_window_conflict"
    | "max_duration_exceeded"
    | "driver_constraint_infeasible"
    | "unknown_travel_blocking";
  reason: string;
}

export interface FeasibilityWarning {
  code: string;
  severity: "info" | "warning" | "error";
  message: string;
  dayNumber?: number;
  attractionId?: number;
}

export interface FeasibilityEvaluationResult {
  engineVersion: typeof SCHEDULING_ENGINE_VERSION;
  feasibilityStatus: FeasibilityStatus;
  recommendedDays: number;
  overnightNights: number;
  autoRecommendedDays?: number;
  minimumFeasibleDays?: number;
  canUpgradeToTwoDays?: boolean;
  exceedsOneDayAttractionThreshold?: boolean;
  overnightSelectionReason?:
    | "not_required"
    | "voluntary"
    | "attraction_threshold"
    | "operational_constraint";
  requestedTourMode?: TourMode;
  oneDaySightseeingEndTime?: string | null;
  oneDayLatestSightseeingDeadline?: string | null;
  oneDayExpectedDropoffTime?: string | null;
  oneDayLatestDropoffDeadline?: string | null;
  oneDayTimingOverrunMinutes?: number;
  recommendMultiDayConversion?: boolean;
  infeasibilityReasons?: string[];
  selectedAttractionCount: number;
  scheduledAttractionCount: number;
  unscheduledAttractions: UnscheduledAttractionReason[];
  totalVisitMinutes: number;
  totalTravelMinutes: number;
  totalBreakMinutes: number;
  totalCustomerDurationMinutes: number;
  totalDriverDutyMinutes: number;
  totalDriverDrivingMinutes: number;
  requiresAdditionalDriver: boolean;
  estimationConfidence: EstimationConfidence;
  agencyVerificationRequired: boolean;
  reasonsForAdditionalDays: string[];
  warnings: FeasibilityWarning[];
  resolvedPlanningPolicy: LocalTourPlanningPolicy & {
    maxDurationDays: number;
    effectiveComfortDailyMinutes: number;
    effectiveMaxDailyMinutes: number;
    effectiveRecommendedAttractionsPerDay: number;
    effectiveMaxAttractionsPerDay: number;
    comfortAdjustmentNotes: string[];
  };
  proposedDays: ProposedItineraryDay[];
  itineraryFingerprint: string;
  executionTimeMs: number;
}

export const simulateFeasibilityInputSchema = z.object({
  packageId: z.number().int().positive(),
  selectedAttractionIds: z
    .array(z.number().int().positive())
    .min(1, "Select at least one attraction")
    .max(MAX_CUSTOM_ATTRACTIONS_PER_SIMULATION),
  mustVisitAttractionIds: z.array(z.number().int().positive()).default([]),
  travelDate: z.string().regex(ISO_DATE_RE, "Travel date must be YYYY-MM-DD"),
  preferredPickupTime: z
    .string()
    .regex(TIME_24H_RE, "Pickup time must be HH:MM")
    .default("07:00"),
  pickupCity: z.string().trim().min(1).max(120),
  pickupLocation: z.string().trim().min(1).max(500),
  dropCity: z.string().trim().min(1).max(120),
  dropLocation: z.string().trim().min(1).max(500),
  adults: z.number().int().min(1).max(50),
  children: z.number().int().min(0).max(50).default(0),
  childAges: childAgeArraySchema,
  seniorCitizens: z.number().int().min(0).max(50).default(0),
  travelPace: z.enum(TRAVEL_PACES).default("balanced"),
  preferOvernightStay: z.boolean().optional(),
  tourMode: z.enum(TOUR_MODES).optional(),
  pickupResolvedLocation: z
    .object({
      formattedAddress: z.string().optional(),
      city: z.string().nullable().optional(),
      latitude: z.number(),
      longitude: z.number(),
      provider: z.string().optional(),
      precision: z
        .enum(["exact", "street", "locality", "city", "approximate", "unknown"])
        .optional(),
    })
    .passthrough()
    .nullable()
    .optional(),
  dropResolvedLocation: z
    .object({
      formattedAddress: z.string().optional(),
      city: z.string().nullable().optional(),
      latitude: z.number(),
      longitude: z.number(),
      provider: z.string().optional(),
      precision: z
        .enum(["exact", "street", "locality", "city", "approximate", "unknown"])
        .optional(),
    })
    .passthrough()
    .nullable()
    .optional(),
});
export type SimulateFeasibilityInput = z.infer<
  typeof simulateFeasibilityInputSchema
>;

// =============================================================================
// PHASE LT-C3: CUSTOMER ATTRACTION SELECTION & PUBLIC EVALUATION CONTRACTS
// =============================================================================

export interface PublicPackageAttractionItem {
  attractionId: number;
  name: string;
  shortDescription: string;
  images: string[];
  destination: string;
  zone: string;
  estimatedVisitMinutes: number;
  openingHoursMode: OpeningHoursMode;
  openingTime: string | null;
  closingTime: string | null;
  weeklyClosureDays: WeeklyClosureDay[];
  indicativeEntryFeePaise: number | null;
  category: AttractionCategory;
  accessibilityInfo: string | null;
  walkingIntensity: WalkingIntensity;
  recommendedVisitTime: RecommendedVisitTime;
  displayOrder: number;
  isDefaultSelected: boolean;
  selectionRules: {
    mustIncludeByDefault?: boolean;
    maxPerDayGroupHint?: string;
    notes?: string;
  } | null;
}

export const evaluateCustomItineraryInputSchema = z
  .object({
    packageId: z.number().int().positive(),
    selectedAttractionIds: z
      .array(z.number().int().positive())
      .min(1, "Please select at least one attraction.")
      .max(MAX_CUSTOM_ATTRACTIONS_PER_SIMULATION),
    mustVisitAttractionIds: z
      .array(z.number().int().positive())
      .max(MAX_CUSTOM_ATTRACTIONS_PER_SIMULATION)
      .default([]),
    travelDate: z
      .string()
      .trim()
      .regex(ISO_DATE_RE, "Travel date must be in YYYY-MM-DD format."),
    preferredPickupTime: z
      .string()
      .trim()
      .regex(TIME_24H_RE, "Pickup time must be HH:MM")
      .default("07:00"),
    pickupCity: z.string().trim().min(1, "Pickup city is required").max(120),
    pickupLocation: z
      .string()
      .trim()
      .min(1, "Pickup location is required")
      .max(300),
    pickupResolvedLocation: normalizedLocationSchema.nullable().optional(),
    dropCity: z.string().trim().min(1, "Drop city is required").max(120),
    dropLocation: z
      .string()
      .trim()
      .min(1, "Drop location is required")
      .max(300),
    dropResolvedLocation: normalizedLocationSchema.nullable().optional(),
    adults: z.number().int().min(1, "At least 1 adult is required").max(50),
    children: z.number().int().min(0).max(50).default(0),
    childAges: childAgeArraySchema,
    seniorCitizens: z.number().int().min(0).max(50).default(0),
    travelPace: z.enum(TRAVEL_PACES).default("balanced"),
    preferOvernightStay: z.boolean().optional(),
    tourMode: z.enum(TOUR_MODES).optional(),
    preferredHotelCategory: z.string().trim().max(100).nullable().optional(),
    preferredHotelZone: z.string().trim().max(120).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const selectedSet = new Set(data.selectedAttractionIds);
    if (selectedSet.size !== data.selectedAttractionIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["selectedAttractionIds"],
        message: "Duplicate attractions are not allowed.",
      });
    }
    for (const id of data.mustVisitAttractionIds) {
      if (!selectedSet.has(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["mustVisitAttractionIds"],
          message: `Must-visit attraction #${id} must also be selected.`,
        });
      }
    }
  });
export type EvaluateCustomItineraryInput = z.infer<
  typeof evaluateCustomItineraryInputSchema
>;

export interface PublicItineraryBlock {
  order: number;
  category: ItineraryBlockCategory;
  title: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  attractionId: number | null;
  fromZone: string | null;
  toZone: string | null;
  travelEstimateMissing: boolean;
  travelEstimateSource?: ResolvedTravelSource | null;
  estimatedDistanceKm?: number | null;
  timingProvisional?: boolean;
  isIndicative: boolean;
  notes: string | null;
}

export interface PublicProposedDay {
  dayNumber: number;
  date: string;
  title: string;
  startTime: string;
  endTime: string;
  attractionIds: number[];
  attractionCount: number;
  blocks: PublicItineraryBlock[];
  visitMinutes: number;
  travelMinutes: number;
  breakMinutes: number;
  localTravelMinutes?: number;
  intercityTravelMinutes?: number;
  localWorkloadMinutes?: number;
  startingLocationLabel?: string;
  endingLocationLabel?: string;
  customerDurationMinutes: number;
  overnightStayRequired: boolean;
  overnightZone: string | null;
  warnings: string[];
}

export interface PublicRemovalSuggestion {
  attractionId: number;
  name: string;
  estimatedVisitMinutes: number;
  resultingDays: number;
  summary: string;
}

export interface PublicAccommodationPreview {
  requiredNights: number;
  hotelZoneAssumption: string | null;
  isProvisionalHotelZone: boolean;
  availabilityMessage: string;
}

export interface PublicFeasibilityResult {
  engineVersion: typeof SCHEDULING_ENGINE_VERSION;
  packageId: number;
  maxDurationDays: number;
  feasibilityStatus: FeasibilityStatus;
  recommendedDays: number;
  overnightNights: number;
  autoRecommendedDays?: number;
  minimumFeasibleDays?: number;
  canUpgradeToTwoDays?: boolean;
  exceedsOneDayAttractionThreshold?: boolean;
  overnightSelectionReason?:
    | "not_required"
    | "voluntary"
    | "attraction_threshold"
    | "operational_constraint";
  requestedTourMode?: TourMode;
  oneDaySightseeingEndTime?: string | null;
  oneDayLatestSightseeingDeadline?: string | null;
  oneDayExpectedDropoffTime?: string | null;
  oneDayLatestDropoffDeadline?: string | null;
  oneDayTimingOverrunMinutes?: number;
  recommendMultiDayConversion?: boolean;
  infeasibilityReasons?: string[];
  selectedAttractionCount: number;
  scheduledAttractionCount: number;
  unscheduledAttractions: UnscheduledAttractionReason[];
  totalVisitMinutes: number;
  totalTravelMinutes: number;
  totalBreakMinutes: number;
  totalCustomerDurationMinutes: number;
  estimationConfidence: EstimationConfidence;
  agencyVerificationRequired: boolean;
  reasonsForAdditionalDays: string[];
  warnings: FeasibilityWarning[];
  travelPace: TravelPace;
  proposedDays: PublicProposedDay[];
  itineraryFingerprint: string;
  accommodationPreview: PublicAccommodationPreview | null;
  removalSuggestions: PublicRemovalSuggestion[];
  canRetainOneDayByRemovingOptional: boolean;
  oneDayRetainExplanation: string | null;
  timings: {
    dbLoadMs: number;
    engineMs: number;
    totalMs: number;
  };
}

export interface CustomerDurationConfirmationState {
  confirmedFingerprint: string;
  confirmedDays: number;
  confirmedNights: number;
  confirmedAt: string;
}

// =============================================================================
// PHASE LT-C4: MULTI-DAY PRICING, ACCOMMODATION & CUSTOM ENQUIRY CONTRACTS
// =============================================================================

export const CUSTOM_PRICING_ENGINE_VERSION = "lt-c4-v1" as const;

export const VEHICLE_PRICING_MODELS = [
  "fixed_package",
  "per_day",
  "fixed_duration",
  "distance_based",
] as const;
export type VehiclePricingModel = (typeof VEHICLE_PRICING_MODELS)[number];

export const ACCOMMODATION_ARRANGEMENTS = [
  "agency_arranged",
  "customer_arranged",
  "not_required",
] as const;
export type AccommodationArrangement =
  (typeof ACCOMMODATION_ARRANGEMENTS)[number];

export const HOTEL_MEAL_PLANS = [
  "room_only",
  "breakfast",
  "half_board",
  "full_board",
] as const;
export type HotelMealPlan = (typeof HOTEL_MEAL_PLANS)[number];

export const HOTEL_PRICING_STATUSES = [
  "configured",
  "pending_quotation",
  "unavailable",
] as const;
export type HotelPricingStatus = (typeof HOTEL_PRICING_STATUSES)[number];

export const PRICING_COMPLETENESS_STATUSES = [
  "complete_indicative",
  "partial_estimate",
  "quotation_required",
] as const;
export type PricingCompletenessStatus =
  (typeof PRICING_COMPLETENESS_STATUSES)[number];

export const CHARGE_LINE_STATUSES = [
  "included",
  "excluded",
  "estimated",
  "configured",
  "pending",
  "not_applicable",
] as const;
export type ChargeLineStatus = (typeof CHARGE_LINE_STATUSES)[number];

export const customAddonSelectionSchema = z.object({
  addonId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(20).default(1),
});

export const calculateCustomPriceInputSchema = z.object({
  packageId: z.number().int().positive(),
  selectedAttractionIds: z
    .array(z.number().int().positive())
    .min(1)
    .max(MAX_CUSTOM_ATTRACTIONS_PER_SIMULATION),
  mustVisitAttractionIds: z
    .array(z.number().int().positive())
    .max(MAX_CUSTOM_ATTRACTIONS_PER_SIMULATION)
    .default([]),
  travelDate: z.string().trim().regex(ISO_DATE_RE),
  preferredPickupTime: z.string().trim().regex(TIME_24H_RE).default("07:00"),
  pickupCity: z.string().trim().min(1).max(120),
  pickupLocation: z.string().trim().min(1).max(300),
  pickupResolvedLocation: normalizedLocationSchema.nullable().optional(),
  dropCity: z.string().trim().min(1).max(120),
  dropLocation: z.string().trim().min(1).max(300),
  dropResolvedLocation: normalizedLocationSchema.nullable().optional(),
  adults: z.number().int().min(1).max(50),
  children: z.number().int().min(0).max(50).default(0),
  childAges: childAgeArraySchema,
  seniorCitizens: z.number().int().min(0).max(50).default(0),
  travelPace: z.enum(TRAVEL_PACES).default("balanced"),
  preferOvernightStay: z.boolean().optional(),
  tourMode: z.enum(TOUR_MODES).optional(),
  vehicleId: z.number().int().positive().nullable().optional(),
  accommodationArrangement: z
    .enum(ACCOMMODATION_ARRANGEMENTS)
    .default("not_required"),
  preferredHotelId: z.number().int().positive().nullable().optional(),
  preferredHotelCategory: z.string().trim().max(100).nullable().optional(),
  preferredHotelZone: z.string().trim().max(120).nullable().optional(),
  roomsRequested: z.number().int().min(1).max(20).nullable().optional(),
  extraBedsRequested: z.number().int().min(0).max(20).nullable().optional(),
  selectedAddons: z.array(customAddonSelectionSchema).max(20).default([]),
  confirmedItineraryFingerprint: z.string().trim().max(128).nullable().optional(),
});
export type CalculateCustomPriceInput = z.infer<
  typeof calculateCustomPriceInputSchema
>;

export const submitCustomEnquiryInputSchema = calculateCustomPriceInputSchema.extend(
  {
    customerName: z.string().trim().min(2, "Full name is required").max(150),
    phone: z
      .string()
      .trim()
      .regex(/^[+\d][\d\s-]{7,19}$/, "Valid contact phone number is required"),
    email: z
      .string()
      .trim()
      .email("Valid email address is required")
      .max(255)
      .nullable()
      .optional(),
    message: z.string().trim().max(2000).nullable().optional(),
    confirmedItineraryFingerprint: z
      .string()
      .trim()
      .min(4, "Please confirm your recommended tour duration first.")
      .max(128),
    acknowledgedPricingFingerprint: z
      .string()
      .trim()
      .max(128)
      .nullable()
      .optional(),
    idempotencyKey: z.string().trim().min(8).max(128),
  },
);
export type SubmitCustomEnquiryInput = z.infer<
  typeof submitCustomEnquiryInputSchema
>;

export interface CustomPriceLineItem {
  key: string;
  label: string;
  amountPaise: number | null;
  status: ChargeLineStatus;
  notes: string | null;
}

export interface CustomPendingChargeItem {
  key: string;
  label: string;
  reason: string;
}

export interface CustomPricingResult {
  customerPricingHidden?: boolean;
  pricingEngineVersion: typeof CUSTOM_PRICING_ENGINE_VERSION;
  currency: "INR";
  itineraryFingerprint: string;
  pricingFingerprint: string;
  staleItinerary: boolean;
  updatedFeasibility: PublicFeasibilityResult | null;
  recommendedDays: number;
  overnightNights: number;
  autoRecommendedDays?: number;
  minimumFeasibleDays?: number;
  canUpgradeToTwoDays?: boolean;
  exceedsOneDayAttractionThreshold?: boolean;
  overnightSelectionReason?:
    | "not_required"
    | "voluntary"
    | "attraction_threshold"
    | "operational_constraint";
  requestedTourMode?: TourMode;
  oneDaySightseeingEndTime?: string | null;
  oneDayLatestSightseeingDeadline?: string | null;
  oneDayExpectedDropoffTime?: string | null;
  oneDayLatestDropoffDeadline?: string | null;
  oneDayTimingOverrunMinutes?: number;
  recommendMultiDayConversion?: boolean;
  infeasibilityReasons?: string[];
  vehicleId: number | null;
  vehicleName: string | null;
  vehiclePricingModel: VehiclePricingModel | null;
  vehicleChargePaise: number | null;
  driverAllowancePaise: number | null;
  overnightChargesPaise: number | null;
  accommodationChargePaise: number | null;
  addonsTotalPaise: number;
  entryFeeEstimatePaise: number | null;
  seasonalAdjustmentPaise: number;
  otherConfiguredChargesPaise: number;
  knownSubtotalPaise: number;
  completeIndicativeTotalPaise: number | null;
  perPersonEstimatePaise: number | null;
  pricingCompletenessStatus: PricingCompletenessStatus;
  statusBannerMessage: string;
  lineItems: CustomPriceLineItem[];
  pendingCharges: CustomPendingChargeItem[];
  inclusions: string[];
  exclusions: string[];
  pricingWarnings: string[];
  appliedSeasonalRuleIds: number[];
  agencyVerificationRequired: boolean;
  timings: {
    dbLoadMs: number;
    engineMs: number;
    totalMs: number;
  };
}

export interface PublicPackageHotelOption {
  packageHotelId: number;
  hotelId: number;
  name: string;
  location: string;
  hotelCategory: string | null;
  roomInformation: string | null;
  roomCategory: string | null;
  perRoomPerNightPaise: number | null;
  maxOccupancyPerRoom: number;
  extraBedChargePaise: number | null;
  mealPlan: string | null;
  mealPlanChargePerPersonPaise: number | null;
  pricingAvailabilityStatus: HotelPricingStatus;
}
