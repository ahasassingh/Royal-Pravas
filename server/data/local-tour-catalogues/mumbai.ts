import {
  MUMBAI_PILOT_ATTRACTIONS_DRAFT,
  MUMBAI_PILOT_INTERCITY_DRAFT,
  MUMBAI_PILOT_ZONE_TRAVEL_DRAFT,
} from "../../../db/mumbai-pilot-draft.js";
import type { DestinationCatalogue } from "./types.js";

function inferMumbaiCategory(
  name: string,
): DestinationCatalogue["attractions"][number]["category"] {
  const lower = name.toLowerCase();
  if (lower.includes("temple") || lower.includes("dargah") || lower.includes("basilica")) {
    return "spiritual";
  }
  if (lower.includes("museum") || lower.includes("science") || lower.includes("sangrahalaya")) {
    return "museum";
  }
  if (lower.includes("beach") || lower.includes("park") || lower.includes("gardens") || lower.includes("marine")) {
    return "nature";
  }
  if (lower.includes("causeway")) {
    return "shopping";
  }
  return "heritage";
}

export const MUMBAI_CATALOGUE: DestinationCatalogue = {
  destinationKey: "mumbai",
  destination: "Mumbai",
  packageSlug: "pune-to-mumbai-darshan",
  departureCity: "Pune",
  maxDurationDays: 3,
  defaultSelectedNames: [
    "Gateway of India",
    "Marine Drive",
    "Siddhivinayak Temple",
    "Haji Ali Dargah",
    "Bandra Bandstand",
  ],
  mustIncludeNames: ["Gateway of India"],
  planningPolicyOverrides: {
    oneDaySupported: true,
    trafficBufferPercent: 25,
  },
  attractions: MUMBAI_PILOT_ATTRACTIONS_DRAFT.map((a) => ({
    name: a.name,
    shortDescription: a.shortDescription,
    zone: a.zone,
    category: inferMumbaiCategory(a.name),
    estimatedVisitMinutes: a.estimatedVisitMinutes,
    openingHoursMode: a.openingHoursMode,
    openingTime: a.openingTime,
    closingTime: a.closingTime,
    weeklyClosureDays: a.weeklyClosureDays,
    recommendedVisitTime: a.recommendedVisitTime,
    walkingIntensity: a.walkingIntensity,
    accessibilityInfo: a.accessibilityInfo,
    transportMode: a.transportMode,
    images: [],
    planningNotes: a.planningNotes,
    sourceReference: "Existing Mumbai Pilot Draft (db/mumbai-pilot-draft.ts)",
    verificationStatus: a.verificationStatus,
  })),
  zoneTravelTimes: MUMBAI_PILOT_ZONE_TRAVEL_DRAFT.map((z) => ({
    fromZone: z.fromZone,
    toZone: z.toZone,
    estimatedMinutes: z.estimatedMinutes,
    estimatedDistanceKm: null,
    estimateSource: "manual_survey",
    verificationStatus: "unverified",
    notes: "notes" in z && typeof z.notes === "string" ? z.notes : null,
  })),
  intercityTravelTimes: MUMBAI_PILOT_INTERCITY_DRAFT.map((c) => ({
    originCity: c.originCity,
    destination: c.destination,
    destinationEntryZone: c.destinationEntryZone,
    estimatedMinutes: c.estimatedMinutes,
    estimatedDistanceKm:
      c.estimatedDistanceKm != null ? Number(c.estimatedDistanceKm).toFixed(2) : null,
    estimateSource: "manual_survey",
    verificationStatus: "unverified",
    notes: "notes" in c && typeof c.notes === "string" ? c.notes : null,
  })),
};
