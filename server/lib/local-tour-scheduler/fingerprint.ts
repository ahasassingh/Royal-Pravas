import { createHash } from "node:crypto";
import {
  SCHEDULING_ENGINE_VERSION,
  type FeasibilityInput,
  type ProposedItineraryDay,
} from "../../../contracts/local-tour-customizer.js";
import type { ResolvedEffectivePolicy } from "./types.js";

/**
 * Generates a deterministic SHA-256 fingerprint covering every material
 * planning input, attraction metadata/revision, travel-time estimate,
 * resolved policy, and resulting day-wise itinerary.
 */
export function computeFeasibilityFingerprint(params: {
  input: FeasibilityInput;
  resolvedPolicy: ResolvedEffectivePolicy;
  proposedDays: ProposedItineraryDay[];
  recommendedDays: number;
  overnightNights: number;
}): string {
  const selectedSet = new Set(params.input.selectedAttractionIds);
  const relevantAttractions = params.input.attractions
    .filter((a) => selectedSet.has(a.attractionId))
    .sort((a, b) => a.attractionId - b.attractionId)
    .map((a) => ({
      id: a.attractionId,
      zoneKey: a.zoneKey,
      visitMins: a.visitDurationOverrideMinutes ?? a.estimatedVisitMinutes,
      hoursMode: a.openingHoursMode,
      open: a.openingTime ?? null,
      close: a.closingTime ?? null,
      closures: [...a.weeklyClosureDays].sort(),
      rev: a.revisionToken ?? "",
    }));

  const canonical = JSON.stringify({
    v: SCHEDULING_ENGINE_VERSION,
    pkg: params.input.packageId,
    dest: params.input.destinationKey,
    tz: params.input.destinationTimezone,
    sel: [...params.input.selectedAttractionIds].sort((a, b) => a - b),
    must: [...params.input.mustVisitAttractionIds].sort((a, b) => a - b),
    attrs: relevantAttractions,
    date: params.input.travelDate,
    pickupTime: params.input.preferredPickupTime,
    pickupCity: params.input.pickupCity.trim().toLowerCase(),
    pickupLoc: params.input.pickupLocation.trim().toLowerCase(),
    dropCity: params.input.dropCity.trim().toLowerCase(),
    dropLoc: params.input.dropLocation.trim().toLowerCase(),
    pax: {
      a: params.input.adults,
      c: params.input.children,
      ca: [...(params.input.childAges ?? [])],
      s: params.input.seniorCitizens,
    },
    pace: params.input.travelPace,
    tourMode: params.input.tourMode ?? "auto",
    voluntaryOvernight: Boolean(params.input.preferOvernightStay),
    policy: {
      maxDays: params.resolvedPolicy.maxDurationDays,
      comfort: params.resolvedPolicy.effectiveComfortDailyMinutes,
      hardMax: params.resolvedPolicy.effectiveMaxDailyMinutes,
      comfortLocal: params.resolvedPolicy.effectiveComfortLocalSightseeingMinutes,
      hardLocal: params.resolvedPolicy.effectiveMaxLocalSightseeingMinutes,
      comfortTotal: params.resolvedPolicy.effectiveComfortDayTotalMinutes,
      hardTotal: params.resolvedPolicy.effectiveMaxDayTotalMinutes,
      hotelTarget: params.resolvedPolicy.overnightPreferredHotelArrivalMinute,
      oneDaySightEnd: params.resolvedPolicy.oneDayLatestSightseeingEndMinute,
      oneDayDropEnd: params.resolvedPolicy.oneDayLatestDropoffMinute,
      recAttr: params.resolvedPolicy.effectiveRecommendedAttractionsPerDay,
      maxAttr: params.resolvedPolicy.effectiveMaxAttractionsPerDay,
      lunch: params.resolvedPolicy.rawPolicy.lunchBreakMinutes,
      rest: params.resolvedPolicy.rawPolicy.otherRestMinutes,
      buf: params.resolvedPolicy.rawPolicy.trafficBufferPercent,
      drv: params.resolvedPolicy.rawPolicy.driverConstraints,
    },
    zoneTT: [...params.input.zoneTravelTimes]
      .map((z) => `${z.fromZoneKey}->${z.toZoneKey}:${z.estimatedMinutes}`)
      .sort(),
    intercityTT: [...params.input.intercityTravelTimes]
      .map(
        (ic) =>
          `${ic.originCityKey}->${ic.destinationKey}[${ic.destinationEntryZoneKey}]:${ic.estimatedMinutes}`,
      )
      .sort(),
    hotel: params.input.hotelLocation?.zoneKey ?? "",
    days: params.recommendedDays,
    nights: params.overnightNights,
    plan: params.proposedDays.map((d) => ({
      n: d.dayNumber,
      dt: d.date,
      ids: d.attractionIds,
      blocks: d.blocks.map((b) => [
        b.category,
        b.attractionId,
        b.startMinute,
        b.endMinute,
        b.travelEstimateSource,
      ]),
    })),
  });

  const digest = createHash("sha256").update(canonical).digest("hex");
  return `ltc2_${digest.slice(0, 24)}`;
}
