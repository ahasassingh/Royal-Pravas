import {
  mergeWithDefaultPlanningPolicy,
  type LocalTourPlanningPolicy,
  type TravelPace,
} from "../../../contracts/local-tour-customizer.js";
import type { ResolvedEffectivePolicy } from "./types.js";

/**
 * Resolves package planning policy + travel pace + traveller composition
 * into deterministic daily comfort and hard operational thresholds.
 *
 * - Balanced: uses package comfortableDailyMinutes & recommendedAttractionsPerDay.
 * - Relaxed: reduces comfortable duration by 12% and recommended attractions by 1
 *   (min 180 mins / 2 attractions) for unhurried pacing.
 * - Fast-paced: allows using up to 92% of maxDailyMinutes as comfort target and
 *   recommendedAttractionsPerDay = maxAttractionsPerDay, but NEVER exceeds
 *   maxDailyMinutes or maxAttractionsPerDay.
 * - Children / Senior Citizens: applies a modest, configurable comfort buffer
 *   (no unsupported medical assumptions) to avoid overly tight back-to-back days.
 */
function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function resolvePlanningPolicy(params: {
  planningPolicy: Partial<LocalTourPlanningPolicy> | null | undefined;
  maxDurationDays: number;
  travelPace: TravelPace;
  children: number;
  seniorCitizens: number;
}): ResolvedEffectivePolicy {
  const raw = mergeWithDefaultPlanningPolicy(params.planningPolicy);
  const notes: string[] = [];

  let comfortMinutes = raw.comfortableDailyMinutes;
  const hardMaxMinutes = raw.maxDailyMinutes;
  let recAttractions = raw.recommendedAttractionsPerDay;
  const hardMaxAttractions = raw.maxAttractionsPerDay;

  let comfortLocalMinutes = raw.comfortableLocalSightseeingMinutes;
  const hardLocalMinutes = raw.maxLocalSightseeingMinutes;
  let comfortDayTotalMinutes = raw.comfortableDayTotalMinutes;
  const hardDayTotalMinutes = raw.maxDayTotalMinutes;

  if (params.travelPace === "relaxed") {
    comfortMinutes = Math.max(
      180,
      Math.min(hardMaxMinutes, Math.round(raw.comfortableDailyMinutes * 0.88)),
    );
    comfortLocalMinutes = Math.max(
      180,
      Math.min(
        hardLocalMinutes,
        Math.round(raw.comfortableLocalSightseeingMinutes * 0.88),
      ),
    );
    comfortDayTotalMinutes = Math.max(
      240,
      Math.min(
        hardDayTotalMinutes,
        Math.round(raw.comfortableDayTotalMinutes * 0.9),
      ),
    );
    recAttractions = Math.max(2, raw.recommendedAttractionsPerDay - 1);
    notes.push(
      `Relaxed pace reduced daily comfort target to ${comfortLocalMinutes} mins local sightseeing.`,
    );
  } else if (params.travelPace === "fast_paced") {
    comfortMinutes = Math.min(
      hardMaxMinutes,
      Math.max(raw.comfortableDailyMinutes, Math.round(hardMaxMinutes * 0.92)),
    );
    comfortLocalMinutes = Math.min(
      hardLocalMinutes,
      Math.max(
        raw.comfortableLocalSightseeingMinutes,
        Math.round(hardLocalMinutes * 0.95),
      ),
    );
    comfortDayTotalMinutes = Math.min(
      hardDayTotalMinutes,
      Math.max(
        raw.comfortableDayTotalMinutes,
        Math.round(hardDayTotalMinutes * 0.94),
      ),
    );
    recAttractions = hardMaxAttractions;
    notes.push(
      `Fast-paced mode allows up to ${comfortLocalMinutes} mins/day local sightseeing while still enforcing hard safety limits.`,
    );
  }

  // Configurable comfort adjustments for families with young children or senior citizens
  let extraGroupBufferMinutes = 0;
  if (params.children > 0) {
    extraGroupBufferMinutes += 20;
  }
  if (params.seniorCitizens > 0) {
    extraGroupBufferMinutes += 25;
  }

  if (extraGroupBufferMinutes > 0 && params.travelPace !== "fast_paced") {
    comfortMinutes = Math.max(
      180,
      comfortMinutes - extraGroupBufferMinutes,
    );
    comfortLocalMinutes = Math.max(
      180,
      comfortLocalMinutes - extraGroupBufferMinutes,
    );
    comfortDayTotalMinutes = Math.max(
      240,
      comfortDayTotalMinutes - extraGroupBufferMinutes,
    );
    notes.push(
      `Applied ${extraGroupBufferMinutes}-min daily pacing buffer for ${params.children > 0 ? "children" : ""}${params.children > 0 && params.seniorCitizens > 0 ? " & " : ""}${params.seniorCitizens > 0 ? "senior citizens" : ""}.`,
    );
  } else if (extraGroupBufferMinutes > 0 && params.travelPace === "fast_paced") {
    // Even in fast_paced mode, cap comfort slightly below hard max when travelling with kids/seniors
    comfortMinutes = Math.min(
      comfortMinutes,
      Math.max(raw.comfortableDailyMinutes, hardMaxMinutes - extraGroupBufferMinutes),
    );
    comfortLocalMinutes = Math.min(
      comfortLocalMinutes,
      Math.max(
        raw.comfortableLocalSightseeingMinutes,
        hardLocalMinutes - extraGroupBufferMinutes,
      ),
    );
    notes.push(
      `Applied ${extraGroupBufferMinutes}-min pacing margin below hard limit for group comfort.`,
    );
  }

  return {
    rawPolicy: raw,
    maxDurationDays: params.maxDurationDays,
    travelPace: params.travelPace,
    effectiveComfortDailyMinutes: Math.min(comfortMinutes, hardMaxMinutes),
    effectiveMaxDailyMinutes: hardMaxMinutes,
    effectiveComfortLocalSightseeingMinutes: Math.min(
      comfortLocalMinutes,
      hardLocalMinutes,
    ),
    effectiveMaxLocalSightseeingMinutes: hardLocalMinutes,
    effectiveComfortDayTotalMinutes: Math.min(
      comfortDayTotalMinutes,
      hardDayTotalMinutes,
    ),
    effectiveMaxDayTotalMinutes: hardDayTotalMinutes,
    targetSightseeingEndMinute: raw.targetSightseeingEndMinute,
    targetHotelArrivalMinute:
      raw.overnightPreferredHotelArrivalTime !== "19:00"
        ? hhmmToMinutes(raw.overnightPreferredHotelArrivalTime)
        : raw.targetHotelArrivalMinute,
    targetSameDayDropOffMinute: hhmmToMinutes(raw.oneDayLatestDropoffTime),
    standardOneDayAttractionThreshold: raw.standardOneDayAttractionThreshold,
    oneDayPreferredSightseeingEndMinute: hhmmToMinutes(
      raw.oneDayPreferredSightseeingEndTime,
    ),
    oneDayLatestSightseeingEndMinute: hhmmToMinutes(
      raw.oneDayLatestSightseeingEndTime,
    ),
    oneDayPreferredDropoffMinute: hhmmToMinutes(raw.oneDayPreferredDropoffTime),
    oneDayLatestDropoffMinute: hhmmToMinutes(raw.oneDayLatestDropoffTime),
    overnightPreferredHotelArrivalMinute: hhmmToMinutes(
      raw.overnightPreferredHotelArrivalTime,
    ),
    effectiveRecommendedAttractionsPerDay: Math.min(
      recAttractions,
      hardMaxAttractions,
    ),
    effectiveMaxAttractionsPerDay: hardMaxAttractions,
    comfortAdjustmentNotes: notes,
  };
}
