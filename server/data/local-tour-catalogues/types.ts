import { z } from "zod";
import {
  ATTRACTION_CATEGORIES,
  WEEKLY_CLOSURE_DAYS,
  OPENING_HOURS_MODES,
  RECOMMENDED_VISIT_TIMES,
  TRAVEL_ESTIMATE_SOURCES,
  TRAVEL_VERIFICATION_STATUSES,
  WALKING_INTENSITIES,
} from "../../../contracts/local-tour-customizer.js";

export const catalogueAttractionSchema = z.object({
  name: z.string().trim().min(2).max(160),
  shortDescription: z.string().trim().min(5).max(500),
  zone: z.string().trim().min(2).max(100),
  category: z.enum(ATTRACTION_CATEGORIES),
  estimatedVisitMinutes: z.number().int().min(10).max(480),
  openingHoursMode: z.enum(OPENING_HOURS_MODES),
  openingTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
  closingTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
  weeklyClosureDays: z.array(z.enum(WEEKLY_CLOSURE_DAYS)).default([]),
  recommendedVisitTime: z.enum(RECOMMENDED_VISIT_TIMES),
  walkingIntensity: z.enum(WALKING_INTENSITIES),
  accessibilityInfo: z.string().trim().max(400).nullable(),
  transportMode: z.enum(["road", "ferry_or_non_road"]).default("road"),
  images: z.array(z.string().trim().min(1)).default([]),
  planningNotes: z.string().trim().max(500).nullable().optional(),
  sourceReference: z.string().trim().max(300).optional(),
  verificationStatus: z
    .enum(["unverified_draft", "agency_verified"])
    .default("unverified_draft"),
});

export const catalogueZoneTravelSchema = z.object({
  fromZone: z.string().trim().min(2).max(100),
  toZone: z.string().trim().min(2).max(100),
  estimatedMinutes: z.number().int().min(1).max(480),
  estimatedDistanceKm: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .nullable()
    .optional(),
  estimateSource: z.enum(TRAVEL_ESTIMATE_SOURCES).default("manual_survey"),
  verificationStatus: z
    .enum(TRAVEL_VERIFICATION_STATUSES)
    .default("unverified"),
  notes: z.string().trim().max(400).nullable().optional(),
});

export const catalogueIntercityTravelSchema = z.object({
  originCity: z.string().trim().min(2).max(100),
  destination: z.string().trim().min(2).max(120),
  destinationEntryZone: z.string().trim().min(2).max(100).nullable(),
  estimatedMinutes: z.number().int().min(1).max(960),
  estimatedDistanceKm: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .nullable()
    .optional(),
  estimateSource: z.enum(TRAVEL_ESTIMATE_SOURCES).default("manual_survey"),
  verificationStatus: z
    .enum(TRAVEL_VERIFICATION_STATUSES)
    .default("unverified"),
  notes: z.string().trim().max(400).nullable().optional(),
});

export const destinationCatalogueSchema = z.object({
  destinationKey: z.string().trim().min(2).max(80),
  destination: z.string().trim().min(2).max(120),
  packageSlug: z.string().trim().min(2).max(160),
  departureCity: z.string().trim().min(2).max(100).default("Pune"),
  maxDurationDays: z.number().int().min(1).max(10),
  defaultSelectedNames: z.array(z.string().trim().min(1)).min(1),
  mustIncludeNames: z.array(z.string().trim().min(1)).default([]),
  planningPolicyOverrides: z.record(z.string(), z.unknown()).default({}),
  attractions: z.array(catalogueAttractionSchema).min(1),
  zoneTravelTimes: z.array(catalogueZoneTravelSchema),
  intercityTravelTimes: z.array(catalogueIntercityTravelSchema).default([]),
});

export type CatalogueAttraction = z.infer<typeof catalogueAttractionSchema>;
export type CatalogueZoneTravel = z.infer<typeof catalogueZoneTravelSchema>;
export type CatalogueIntercityTravel = z.infer<
  typeof catalogueIntercityTravelSchema
>;
export type DestinationCatalogue = z.input<typeof destinationCatalogueSchema>;
