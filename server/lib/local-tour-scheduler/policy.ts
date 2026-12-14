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

  if (params.travelPace === "relaxed") {
    comfortMinutes = Math.max(
      180,
      Math.min(hardMaxMinutes, Math.round(raw.comfortableDailyMinutes * 0.88)),
    );
    recAttractions = Math.max(2, raw.recommendedAttractionsPerDay - 1);
    notes.push(
      `Relaxed pace reduced daily comfort target to ${comfortMinutes} mins and ${recAttractions} attractions/day.`,
    );
  } else if (params.travelPace === "fast_paced") {
    comfortMinutes = Math.min(
      hardMaxMinutes,
      Math.max(raw.comfortableDailyMinutes, Math.round(hardMaxMinutes * 0.92)),
    );
    recAttractions = hardMaxAttractions;
    notes.push(
      `Fast-paced mode allows up to ${comfortMinutes} mins/day while still enforcing the ${hardMaxMinutes}-min hard limit.`,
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
    notes.push(
      `Applied ${extraGroupBufferMinutes}-min daily pacing buffer for ${params.children > 0 ? "children" : ""}${params.children > 0 && params.seniorCitizens > 0 ? " & " : ""}${params.seniorCitizens > 0 ? "senior citizens" : ""}.`,
    );
  } else if (extraGroupBufferMinutes > 0 && params.travelPace === "fast_paced") {
    // Even in fast_paced mode, cap comfort slightly below hard max when travelling with kids/seniors
    comfortMinutes = Math.min(
      comfortMinutes,
      Math.max(raw.comfortableDailyMinutes, hardMaxMinutes - extraGroupBufferMinutes),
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
    effectiveRecommendedAttractionsPerDay: Math.min(
      recAttractions,
      hardMaxAttractions,
    ),
    effectiveMaxAttractionsPerDay: hardMaxAttractions,
    comfortAdjustmentNotes: notes,
  };
}
