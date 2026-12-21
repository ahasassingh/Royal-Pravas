import type {
  FeasibilityAttractionInput,
  FeasibilityIntercityTravelInput,
  FeasibilityZoneTravelInput,
  LocalTourPlanningPolicy,
  ResolvedEndpointRouteInput,
  TravelPace,
} from "../../../contracts/local-tour-customizer.js";

export interface NormalizedAttraction extends FeasibilityAttractionInput {
  effectiveVisitMinutes: number;
  isMustVisit: boolean;
}

export interface ResolvedEffectivePolicy {
  rawPolicy: LocalTourPlanningPolicy;
  maxDurationDays: number;
  travelPace: TravelPace;
  effectiveComfortDailyMinutes: number;
  effectiveMaxDailyMinutes: number;
  effectiveComfortLocalSightseeingMinutes: number;
  effectiveMaxLocalSightseeingMinutes: number;
  effectiveComfortDayTotalMinutes: number;
  effectiveMaxDayTotalMinutes: number;
  targetSightseeingEndMinute: number;
  targetHotelArrivalMinute: number;
  targetSameDayDropOffMinute: number;
  standardOneDayAttractionThreshold: number;
  oneDayPreferredSightseeingEndMinute: number;
  oneDayLatestSightseeingEndMinute: number;
  oneDayPreferredDropoffMinute: number;
  oneDayLatestDropoffMinute: number;
  overnightPreferredHotelArrivalMinute: number;
  effectiveRecommendedAttractionsPerDay: number;
  effectiveMaxAttractionsPerDay: number;
  comfortAdjustmentNotes: string[];
}

export interface TravelLookupContext {
  attractionMap: Map<number, NormalizedAttraction>;
  attractionTravelMap: Map<
    string,
    {
      estimatedMinutes: number;
      estimateSource: FeasibilityZoneTravelInput["estimateSource"];
      verificationStatus: FeasibilityZoneTravelInput["verificationStatus"];
    }
  >;
  zoneTravelMap: Map<string, FeasibilityZoneTravelInput>;
  intercityTravelList: FeasibilityIntercityTravelInput[];
  resolvedEndpointRouteMap: Map<string, ResolvedEndpointRouteInput>;
  dynamicAttractionTravelMap: Map<
    string,
    {
      estimatedMinutes: number;
      estimatedDistanceKm: number | null;
    }
  >;
  trafficBufferPercent: number;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  return Number(hStr) * 60 + Number(mStr);
}

export function formatMinutesToTime(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function addDaysToIsoDate(isoDate: string, daysToAdd: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + daysToAdd));
  return dt.toISOString().slice(0, 10);
}
