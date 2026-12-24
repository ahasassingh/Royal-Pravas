import type { z } from "zod";
import {
  DEFAULT_DESTINATION_TIMEZONE,
  SCHEDULING_ENGINE_VERSION,
  feasibilityInputSchema,
  type DayConstraintValidationResult,
  type EstimationConfidence,
  type FeasibilityEvaluationResult,
  type FeasibilityInput,
  type FeasibilityStatus,
  type FeasibilityWarning,
  type ProposedItineraryDay,
  type ScheduledItineraryBlock,
  type UnscheduledAttractionReason,
} from "../../../contracts/local-tour-customizer.js";
import { hasConfirmedCoordinates } from "../../../contracts/location-services.js";
import { evaluateAttractionAvailability } from "./availability.js";
import { evaluateDayDriverWorkload } from "./driver-workload.js";
import { computeFeasibilityFingerprint } from "./fingerprint.js";
import { resolvePlanningPolicy } from "./policy.js";
import {
  buildTravelLookupContext,
  getEffectiveAttractionRoadPoint,
  resolveEndpointTravelTime,
  resolveIntercityTravelTime,
  resolveLocalTravelTime,
} from "./travel-time.js";
import {
  addDaysToIsoDate,
  formatMinutesToTime,
  parseTimeToMinutes,
  type NormalizedAttraction,
  type ResolvedEffectivePolicy,
  type TravelLookupContext,
} from "./types.js";

const HOTEL_CHECKIN_MINUTES = 15;
const HOTEL_CHECKOUT_MINUTES = 15;
const PROVISIONAL_HOTEL_ZONE = "Provisional Central Zone (Hotel TBD)";

const VISIT_TIME_RANK: Record<string, number> = {
  morning: 0,
  anytime: 1,
  afternoon: 2,
  evening: 3,
};

interface DayBuildResult {
  day: ProposedItineraryDay;
  missingTravelCount: number;
  lowConfidenceCount: number;
  singleSegmentInfeasible: boolean;
  availabilityFailure?: {
    attractionId: number;
    reasonCode: "closed_on_day" | "outside_opening_window";
    reason: string;
  };
}

function buildDaySchedule(params: {
  dayNumber: number;
  date: string;
  dayAttractions: NormalizedAttraction[];
  isFirstDay: boolean;
  isLastDay: boolean;
  startMinute: number;
  input: FeasibilityInput;
  policy: ResolvedEffectivePolicy;
  travelCtx: TravelLookupContext;
}): DayBuildResult {
  const {
    dayNumber,
    date,
    dayAttractions,
    isFirstDay,
    isLastDay,
    startMinute,
    input,
    policy,
    travelCtx,
  } = params;
  const tz = input.destinationTimezone || DEFAULT_DESTINATION_TIMEZONE;
  const drv = policy.rawPolicy.driverConstraints;
  const hotelZone = input.hotelLocation?.zone?.trim() || null;
  const hotelZoneKey = input.hotelLocation?.zoneKey?.trim() || null;
  const effectiveHotelZone = hotelZone || PROVISIONAL_HOTEL_ZONE;

  const blocks: ScheduledItineraryBlock[] = [];
  const warnings: string[] = [];
  let cursor = startMinute;
  let order = 1;
  let missingTravelCount = 0;
  let lowConfidenceCount = 0;
  let lunchInserted = false;
  let restInserted = false;
  let continuousDrivingSinceRest = 0;
  let hasUnknownTravelBefore = false;

  const pushBlock = (
    b: Omit<ScheduledItineraryBlock, "order" | "startTime" | "endTime">,
  ) => {
    if (b.travelEstimateMissing) {
      hasUnknownTravelBefore = true;
    }
    blocks.push({
      ...b,
      timingProvisional: b.timingProvisional ?? hasUnknownTravelBefore,
      order: order++,
      startTime: formatMinutesToTime(b.startMinute),
      endTime: formatMinutesToTime(b.endMinute),
    });
  };

  const firstAttr = dayAttractions[0] ?? null;
  if (!firstAttr) {
    // Return-only final day (hotel checkout -> return journey -> drop-off)
    pushBlock({
      category: "hotel_checkout",
      title: `Hotel departure (${effectiveHotelZone})`,
      startMinute: cursor,
      endMinute: cursor + HOTEL_CHECKOUT_MINUTES,
      durationMinutes: HOTEL_CHECKOUT_MINUTES,
      attractionId: null,
      fromZone: effectiveHotelZone,
      toZone: effectiveHotelZone,
      travelEstimateSource: null,
      travelEstimateMissing: false,
      driverDrivingMinutes: 0,
      driverDutyMinutes: HOTEL_CHECKOUT_MINUTES,
      isQualifyingDriverRest: false,
      notes: hotelZone
        ? null
        : "Hotel location not finalized; using provisional zone assumption.",
    });
    cursor += HOTEL_CHECKOUT_MINUTES;

    const fromZone = hotelZoneKey ?? input.destinationKey;
    const ret = resolveIntercityTravelTime(travelCtx, {
      originCity: input.dropCity,
      destination: input.destination,
      destinationKey: input.destinationKey,
      entryZoneKey: fromZone,
      direction: "return",
    });

    if (ret.isIntercity) {
      const mins = ret.estimatedMinutes ?? 0;
      if (ret.isMissing) {
        missingTravelCount++;
        if (ret.note) warnings.push(ret.note);
      } else if (ret.confidence === "low") {
        lowConfidenceCount++;
      }
      if (mins > 0 || ret.isMissing) {
        pushBlock({
          category: "intercity_travel",
          title: `Intercity return: ${input.destination} to ${input.dropCity}`,
          startMinute: cursor,
          endMinute: cursor + mins,
          durationMinutes: mins,
          attractionId: null,
          fromZone: effectiveHotelZone,
          toZone: input.dropCity,
          travelEstimateSource: ret.source,
          travelEstimateMissing: ret.isMissing,
          driverDrivingMinutes: mins,
          driverDutyMinutes: mins,
          isQualifyingDriverRest: false,
          notes: ret.note,
        });
        cursor += mins;
      }
    } else {
      const toDrop = resolveLocalTravelTime(travelCtx, {
        fromZoneKey: fromZone,
        toZoneKey: input.dropCity,
        fromLat: input.hotelLocation?.latitude,
        fromLon: input.hotelLocation?.longitude,
      });
      const mins = toDrop.estimatedMinutes ?? 0;
      if (mins > 0 || toDrop.isMissing) {
        pushBlock({
          category: "local_travel",
          title: `Transfer from ${effectiveHotelZone} to ${input.dropLocation}`,
          startMinute: cursor,
          endMinute: cursor + mins,
          durationMinutes: mins,
          attractionId: null,
          fromZone: effectiveHotelZone,
          toZone: input.dropCity,
          travelEstimateSource: toDrop.source,
          travelEstimateMissing: toDrop.isMissing,
          estimatedDistanceKm: toDrop.estimatedRoadKm,
          driverDrivingMinutes: mins,
          driverDutyMinutes: mins,
          isQualifyingDriverRest: false,
          notes: toDrop.note,
        });
        cursor += mins;
      }
    }

    pushBlock({
      category: "drop_off",
      title: `Drop-off at ${input.dropLocation} (${input.dropCity})`,
      startMinute: cursor,
      endMinute: cursor,
      durationMinutes: 0,
      attractionId: null,
      fromZone: input.dropCity,
      toZone: input.dropCity,
      travelEstimateSource: null,
      travelEstimateMissing: false,
      driverDrivingMinutes: 0,
      driverDutyMinutes: 0,
      isQualifyingDriverRest: false,
      notes: null,
    });

    const customerDurationMinutes = cursor - startMinute;
    const intercityMins = blocks
      .filter((b) => b.category === "intercity_travel")
      .reduce((s, b) => s + b.durationMinutes, 0);
    const localMins = blocks
      .filter((b) => b.category === "local_travel")
      .reduce((s, b) => s + b.durationMinutes, 0);
    const driverSummary = evaluateDayDriverWorkload({ blocks, constraints: drv });

    return {
      day: {
        dayNumber,
        date,
        title: `Day ${dayNumber}: Return to ${input.dropCity}`,
        startTime: formatMinutesToTime(startMinute),
        endTime: formatMinutesToTime(cursor),
        attractionIds: [],
        attractionCount: 0,
        blocks,
        visitMinutes: 0,
        travelMinutes: intercityMins + localMins,
        localTravelMinutes: localMins,
        intercityTravelMinutes: intercityMins,
        localWorkloadMinutes: localMins + HOTEL_CHECKOUT_MINUTES,
        startingLocationLabel: effectiveHotelZone,
        endingLocationLabel: `${input.dropLocation} (${input.dropCity})`,
        breakMinutes: HOTEL_CHECKOUT_MINUTES,
        customerDurationMinutes,
        driverDutyMinutes: driverSummary.driverDutyMinutes,
        driverDrivingMinutes: driverSummary.driverDrivingMinutes,
        maxContinuousDrivingMinutes: driverSummary.maxContinuousDrivingMinutes,
        qualifyingDriverRestMinutes: driverSummary.qualifyingDriverRestMinutes,
        overnightStayRequired: false,
        overnightZone: null,
        warnings: Array.from(new Set(warnings)),
        constraintValidation: {
          withinComfortDuration: true,
          withinMaxDuration: true,
          withinRecommendedAttractions: true,
          withinMaxAttractions: true,
          withinDriverDutyLimit: driverSummary.withinDriverDutyLimit,
          withinDriverDrivingLimit: driverSummary.withinDriverDrivingLimit,
          withinContinuousDrivingLimit:
            driverSummary.withinContinuousDrivingLimit,
          hasQualifyingDriverRest: driverSummary.hasQualifyingDriverRest,
          meetsOvernightRestRequirement: true,
          violations: [...driverSummary.violations],
        },
      },
      missingTravelCount,
      lowConfidenceCount,
      singleSegmentInfeasible: driverSummary.singleSegmentExceedsDrivingLimit,
    };
  }

  const pushIntercityLeg = (params: {
    title: string;
    mins: number;
    distanceKm?: number | null;
    fromZone: string;
    toZone: string;
    source: ReturnType<typeof resolveIntercityTravelTime>["source"];
    isMissing: boolean;
    note: string | null;
  }) => {
    if (
      params.mins > drv.continuousDrivingLimitMinutes &&
      params.mins <= drv.maxDrivingMinutes &&
      drv.requiredDriverRestMinutes > 0
    ) {
      const leg1 = Math.ceil(params.mins / 2);
      const leg2 = params.mins - leg1;
      pushBlock({
        category: "intercity_travel",
        title: `${params.title} (Part 1)`,
        startMinute: cursor,
        endMinute: cursor + leg1,
        durationMinutes: leg1,
        attractionId: null,
        fromZone: params.fromZone,
        toZone: params.toZone,
        travelEstimateSource: params.source,
        travelEstimateMissing: params.isMissing,
        estimatedDistanceKm: params.distanceKm ?? null,
        driverDrivingMinutes: leg1,
        driverDutyMinutes: leg1,
        isQualifyingDriverRest: false,
        notes: params.note,
      });
      cursor += leg1;
      pushBlock({
        category: "rest_break",
        title: "Mid-Way Highway Rest & Refreshment Break",
        startMinute: cursor,
        endMinute: cursor + drv.requiredDriverRestMinutes,
        durationMinutes: drv.requiredDriverRestMinutes,
        attractionId: null,
        fromZone: params.fromZone,
        toZone: params.toZone,
        travelEstimateSource: null,
        travelEstimateMissing: false,
        driverDrivingMinutes: 0,
        driverDutyMinutes: drv.requiredDriverRestMinutes,
        isQualifyingDriverRest: true,
        notes:
          "Mandatory driver rest break to keep continuous driving within 4h limit.",
      });
      cursor += drv.requiredDriverRestMinutes;
      continuousDrivingSinceRest = 0;
      pushBlock({
        category: "intercity_travel",
        title: `${params.title} (Part 2)`,
        startMinute: cursor,
        endMinute: cursor + leg2,
        durationMinutes: leg2,
        attractionId: null,
        fromZone: params.fromZone,
        toZone: params.toZone,
        travelEstimateSource: params.source,
        travelEstimateMissing: params.isMissing,
        driverDrivingMinutes: leg2,
        driverDutyMinutes: leg2,
        isQualifyingDriverRest: false,
        notes: params.note,
      });
      cursor += leg2;
      continuousDrivingSinceRest += leg2;
      return;
    }

    pushBlock({
      category: "intercity_travel",
      title: params.title,
      startMinute: cursor,
      endMinute: cursor + params.mins,
      durationMinutes: params.mins,
      attractionId: null,
      fromZone: params.fromZone,
      toZone: params.toZone,
      travelEstimateSource: params.source,
      travelEstimateMissing: params.isMissing,
      estimatedDistanceKm: params.distanceKm ?? null,
      driverDrivingMinutes: params.mins,
      driverDutyMinutes: params.mins,
      isQualifyingDriverRest: false,
      notes: params.note,
    });
    cursor += params.mins;
    continuousDrivingSinceRest += params.mins;
  };

  // 1. Start-of-day pickup / intercity / hotel checkout
  if (isFirstDay) {
    pushBlock({
      category: "pickup",
      title: `Pickup from ${input.pickupLocation} (${input.pickupCity})`,
      startMinute: cursor,
      endMinute: cursor,
      durationMinutes: 0,
      attractionId: null,
      fromZone: input.pickupCity,
      toZone: firstAttr.zone,
      travelEstimateSource: null,
      travelEstimateMissing: false,
      driverDrivingMinutes: 0,
      driverDutyMinutes: 0,
      isQualifyingDriverRest: false,
      notes: null,
    });

    const outbound = resolveIntercityTravelTime(travelCtx, {
      originCity: input.pickupCity,
      destination: input.destination,
      destinationKey: input.destinationKey,
      entryZoneKey: firstAttr.zoneKey,
      direction: "outbound",
    });

    if (outbound.isIntercity) {
      const preOutbound = travelCtx.resolvedEndpointRouteMap.get(
        `pickup_to_attraction:${firstAttr.attractionId}`,
      );
      const endpointCandidate =
        preOutbound?.status === "ok" ||
        preOutbound?.status === "same_location" ||
        (hasConfirmedCoordinates(input.pickupResolvedLocation) &&
          getEffectiveAttractionRoadPoint(firstAttr).lat != null)
          ? resolveEndpointTravelTime(travelCtx, {
              direction: "pickup_to_attraction",
              attraction: firstAttr,
              endpointCity: input.pickupCity,
              endpointResolvedLocation: input.pickupResolvedLocation,
            })
          : null;
      const effectiveOutbound =
        endpointCandidate &&
        !endpointCandidate.isMissing &&
        (endpointCandidate.source === "provider_routing" ||
          endpointCandidate.source === "same_location" ||
          endpointCandidate.source === "coordinate_estimate")
          ? endpointCandidate
          : outbound;

      const mins = effectiveOutbound.estimatedMinutes ?? 0;
      if (effectiveOutbound.isMissing) {
        missingTravelCount++;
        if (effectiveOutbound.note) warnings.push(effectiveOutbound.note);
      } else if (effectiveOutbound.confidence === "low") {
        lowConfidenceCount++;
      }
      if (mins > 0 || effectiveOutbound.isMissing) {
        pushIntercityLeg({
          title: `Intercity travel: ${input.pickupCity} to ${firstAttr.name}`,
          mins,
          distanceKm: effectiveOutbound.estimatedRoadKm,
          fromZone: input.pickupCity,
          toZone: firstAttr.zone,
          source: effectiveOutbound.source,
          isMissing: effectiveOutbound.isMissing,
          note: effectiveOutbound.note,
        });
        if (mins >= 120 && policy.rawPolicy.otherRestMinutes > 0) {
          const breakfastMins = Math.max(
            policy.rawPolicy.otherRestMinutes,
            Math.min(45, drv.requiredDriverRestMinutes),
          );
          const qualifiesRest = breakfastMins >= drv.requiredDriverRestMinutes;
          pushBlock({
            category: "meal_break",
            title: "Breakfast & Refreshment Break",
            startMinute: cursor,
            endMinute: cursor + breakfastMins,
            durationMinutes: breakfastMins,
            attractionId: null,
            fromZone: firstAttr.zone,
            toZone: firstAttr.zone,
            travelEstimateSource: null,
            travelEstimateMissing: false,
            driverDrivingMinutes: 0,
            driverDutyMinutes: breakfastMins,
            isQualifyingDriverRest: qualifiesRest,
            notes: "Refreshment and rest after outbound intercity travel.",
          });
          cursor += breakfastMins;
          if (qualifiesRest) {
            continuousDrivingSinceRest = 0;
          }
        }
      }
    } else {
      // Same-city pickup -> first attraction local travel
      const localStart = resolveEndpointTravelTime(travelCtx, {
        direction: "pickup_to_attraction",
        attraction: firstAttr,
        endpointCity: input.pickupCity,
        endpointResolvedLocation: input.pickupResolvedLocation,
      });
      if (localStart.isMissing) {
        missingTravelCount++;
        if (localStart.note) warnings.push(localStart.note);
      } else if (localStart.confidence === "low") {
        lowConfidenceCount++;
      }
      const mins = localStart.estimatedMinutes ?? 0;
      if (mins > 0 || localStart.isMissing) {
        pushBlock({
          category: "local_travel",
          title: `Transfer from ${input.pickupLocation} to ${firstAttr.name}`,
          startMinute: cursor,
          endMinute: cursor + mins,
          durationMinutes: mins,
          attractionId: null,
          fromZone: input.pickupCity,
          toZone: firstAttr.zone,
          travelEstimateSource: localStart.source,
          travelEstimateMissing: localStart.isMissing,
          estimatedDistanceKm: localStart.estimatedRoadKm,
          driverDrivingMinutes: mins,
          driverDutyMinutes: mins,
          isQualifyingDriverRest: false,
          notes: localStart.note,
        });
        cursor += mins;
        continuousDrivingSinceRest += mins;
        if (mins >= 120 && policy.rawPolicy.otherRestMinutes > 0) {
          const breakfastMins = Math.max(
            policy.rawPolicy.otherRestMinutes,
            Math.min(45, drv.requiredDriverRestMinutes),
          );
          const qualifiesRest = breakfastMins >= drv.requiredDriverRestMinutes;
          pushBlock({
            category: "meal_break",
            title: "Breakfast & Refreshment Break",
            startMinute: cursor,
            endMinute: cursor + breakfastMins,
            durationMinutes: breakfastMins,
            attractionId: null,
            fromZone: firstAttr.zone,
            toZone: firstAttr.zone,
            travelEstimateSource: null,
            travelEstimateMissing: false,
            driverDrivingMinutes: 0,
            driverDutyMinutes: breakfastMins,
            isQualifyingDriverRest: qualifiesRest,
            notes: "Refreshment and rest after outbound intercity travel.",
          });
          cursor += breakfastMins;
          if (qualifiesRest) {
            continuousDrivingSinceRest = 0;
          }
        }
      }
    }
  } else {
    pushBlock({
      category: "hotel_checkout",
      title: `Hotel departure (${effectiveHotelZone})`,
      startMinute: cursor,
      endMinute: cursor + HOTEL_CHECKOUT_MINUTES,
      durationMinutes: HOTEL_CHECKOUT_MINUTES,
      attractionId: null,
      fromZone: effectiveHotelZone,
      toZone: effectiveHotelZone,
      travelEstimateSource: null,
      travelEstimateMissing: false,
      driverDrivingMinutes: 0,
      driverDutyMinutes: HOTEL_CHECKOUT_MINUTES,
      isQualifyingDriverRest: false,
      notes: hotelZone
        ? null
        : "Hotel location not finalized; using provisional zone assumption.",
    });
    cursor += HOTEL_CHECKOUT_MINUTES;

    const hotelCoords =
      input.hotelLocation?.latitude != null &&
      input.hotelLocation?.longitude != null
        ? {
            latitude: input.hotelLocation.latitude,
            longitude: input.hotelLocation.longitude,
          }
        : null;
    const fromHotel = resolveEndpointTravelTime(travelCtx, {
      direction: "hotel_to_attraction",
      attraction: firstAttr,
      endpointCity: hotelZoneKey ?? firstAttr.zoneKey,
      endpointCoords: hotelCoords,
    });
    if (fromHotel.isMissing) {
      missingTravelCount++;
      if (fromHotel.note) warnings.push(fromHotel.note);
    } else if (fromHotel.confidence === "low") {
      lowConfidenceCount++;
    }
    const mins = fromHotel.estimatedMinutes ?? 0;
    if (mins > 0 || fromHotel.isMissing) {
      pushBlock({
        category: "local_travel",
        title: `Hotel transfer to ${firstAttr.name}`,
        startMinute: cursor,
        endMinute: cursor + mins,
        durationMinutes: mins,
        attractionId: null,
        fromZone: effectiveHotelZone,
        toZone: firstAttr.zone,
        travelEstimateSource: fromHotel.source,
        travelEstimateMissing: fromHotel.isMissing,
        driverDrivingMinutes: mins,
        driverDutyMinutes: mins,
        isQualifyingDriverRest: false,
        notes: fromHotel.note,
      });
      cursor += mins;
      continuousDrivingSinceRest += mins;
    }
  }

  // 2. Sightseeing & intra-day transfers + meal/rest breaks
  for (let i = 0; i < dayAttractions.length; i++) {
    const attr = dayAttractions[i]!;
    if (i > 0) {
      const prev = dayAttractions[i - 1]!;
      const prevPt = getEffectiveAttractionRoadPoint(prev);
      const nextPt = getEffectiveAttractionRoadPoint(attr);
      const leg = resolveLocalTravelTime(travelCtx, {
        fromAttractionId: prev.attractionId,
        toAttractionId: attr.attractionId,
        fromZoneKey: prev.zoneKey,
        toZoneKey: attr.zoneKey,
        fromLat: prevPt.lat,
        fromLon: prevPt.lon,
        toLat: nextPt.lat,
        toLon: nextPt.lon,
        fromStopGroupKey: prev.sameStopGroupKey ?? null,
        toStopGroupKey: attr.sameStopGroupKey ?? null,
      });
      if (leg.isMissing) {
        missingTravelCount++;
        if (leg.note) warnings.push(leg.note);
      } else if (leg.confidence === "low") {
        lowConfidenceCount++;
      }
      const mins = leg.estimatedMinutes ?? 0;
      const isNonRoadLeg =
        prev.transportMode === "ferry_or_non_road" ||
        attr.transportMode === "ferry_or_non_road";
      if (isNonRoadLeg) {
        lowConfidenceCount++;
        warnings.push(
          `Includes non-road/ferry transfer for ${attr.name}; driver waits at port and ferry tickets/timings require agency verification.`,
        );
      }
      if (mins > 0 || leg.isMissing) {
        const driveMins = isNonRoadLeg ? 0 : mins;
        pushBlock({
          category: "local_travel",
          title: isNonRoadLeg
            ? `Ferry / Non-Road Transfer: ${prev.zone} (${prev.name}) -> ${attr.zone} (${attr.name})`
            : `Travel: ${prev.zone} (${prev.name}) -> ${attr.zone} (${attr.name})`,
          startMinute: cursor,
          endMinute: cursor + mins,
          durationMinutes: mins,
          attractionId: null,
          fromZone: prev.zone,
          toZone: attr.zone,
          travelEstimateSource: leg.source,
          travelEstimateMissing: leg.isMissing,
          driverDrivingMinutes: driveMins,
          driverDutyMinutes: mins,
          isQualifyingDriverRest: false,
          notes: leg.note,
        });
        cursor += mins;
        continuousDrivingSinceRest += driveMins;
      }
    }

    // Insert qualifying driver rest if continuous driving is approaching limit
    if (
      continuousDrivingSinceRest >= drv.continuousDrivingLimitMinutes &&
      drv.requiredDriverRestMinutes > 0
    ) {
      pushBlock({
        category: "rest_break",
        title: "Scheduled Driver & Traveller Rest Break",
        startMinute: cursor,
        endMinute: cursor + drv.requiredDriverRestMinutes,
        durationMinutes: drv.requiredDriverRestMinutes,
        attractionId: null,
        fromZone: attr.zone,
        toZone: attr.zone,
        travelEstimateSource: null,
        travelEstimateMissing: false,
        driverDrivingMinutes: 0,
        driverDutyMinutes: drv.requiredDriverRestMinutes,
        isQualifyingDriverRest: true,
        notes: "Explicit rest break resetting continuous driving counter.",
      });
      cursor += drv.requiredDriverRestMinutes;
      continuousDrivingSinceRest = 0;
      restInserted = true;
    }

    // Insert lunch break when crossing midday (12:15+) or mid-itinerary on multi-attraction tours
    if (
      !lunchInserted &&
      policy.rawPolicy.lunchBreakMinutes > 0 &&
      (cursor >= 12 * 60 + 15 ||
        (dayAttractions.length >= 2 &&
          i === Math.floor(dayAttractions.length / 2) &&
          dayAttractions.reduce((s, a) => s + a.effectiveVisitMinutes, 0) >=
            240))
    ) {
      const lunchMins = policy.rawPolicy.lunchBreakMinutes;
      pushBlock({
        category: "meal_break",
        title: "Lunch Break",
        startMinute: cursor,
        endMinute: cursor + lunchMins,
        durationMinutes: lunchMins,
        attractionId: null,
        fromZone: attr.zone,
        toZone: attr.zone,
        travelEstimateSource: null,
        travelEstimateMissing: false,
        driverDrivingMinutes: 0,
        driverDutyMinutes: lunchMins,
        isQualifyingDriverRest: lunchMins >= drv.requiredDriverRestMinutes,
        notes: null,
      });
      cursor += lunchMins;
      if (lunchMins >= drv.requiredDriverRestMinutes) {
        continuousDrivingSinceRest = 0;
      }
      lunchInserted = true;
    }

    // Check attraction availability on this date & cursor time
    const avail = evaluateAttractionAvailability({
      attraction: attr,
      date,
      proposedStartMinute: cursor,
      timeZone: tz,
    });

    if (!avail.available) {
      return {
        day: buildEmptyDayPlaceholder(dayNumber, date),
        missingTravelCount,
        lowConfidenceCount,
        singleSegmentInfeasible: false,
        availabilityFailure: {
          attractionId: attr.attractionId,
          reasonCode: avail.reasonCode ?? "outside_opening_window",
          reason: avail.reason ?? `${attr.name} is unavailable on ${date}.`,
        },
      };
    }

    if (avail.warning) warnings.push(avail.warning);

    // If attraction opens later than cursor, insert an explicit waiting/rest block
    // only when preceding arrival timing is not provisional due to missing travel duration.
    if (cursor < avail.earliestStartMinute) {
      if (hasUnknownTravelBefore) {
        cursor = avail.earliestStartMinute;
        warnings.push(
          `Arrival time at ${attr.name} is provisional pending travel-time confirmation; opening-hour waiting time cannot be determined yet.`,
        );
      } else {
        const waitMins = avail.earliestStartMinute - cursor;
        pushBlock({
          category: "rest_break",
          title: `Wait for ${attr.name} opening (${attr.openingTime})`,
          startMinute: cursor,
          endMinute: avail.earliestStartMinute,
          durationMinutes: waitMins,
          attractionId: null,
          fromZone: attr.zone,
          toZone: attr.zone,
          travelEstimateSource: null,
          travelEstimateMissing: false,
          driverDrivingMinutes: 0,
          driverDutyMinutes: waitMins,
          isQualifyingDriverRest: waitMins >= drv.requiredDriverRestMinutes,
          notes: null,
        });
        cursor = avail.earliestStartMinute;
        if (waitMins >= drv.requiredDriverRestMinutes) {
          continuousDrivingSinceRest = 0;
        }
      }
    }

    // Sightseeing block (driver is waiting/on duty, NOT qualifying driver rest)
    pushBlock({
      category: "sightseeing",
      title: attr.name,
      startMinute: cursor,
      endMinute: cursor + attr.effectiveVisitMinutes,
      durationMinutes: attr.effectiveVisitMinutes,
      attractionId: attr.attractionId,
      fromZone: attr.zone,
      toZone: attr.zone,
      travelEstimateSource: null,
      travelEstimateMissing: false,
      driverDrivingMinutes: 0,
      driverDutyMinutes: attr.effectiveVisitMinutes,
      isQualifyingDriverRest: false,
      notes:
        attr.openingHoursMode === "unknown"
          ? "Opening hours unverified."
          : null,
    });
    cursor += attr.effectiveVisitMinutes;
  }

  // Ensure configured rest allowance is included for multi-attraction days
  if (
    !restInserted &&
    policy.rawPolicy.otherRestMinutes > 0 &&
    dayAttractions.length >= 2
  ) {
    const restMins = policy.rawPolicy.otherRestMinutes;
    const lastAttr = dayAttractions[dayAttractions.length - 1]!;
    pushBlock({
      category: "rest_break",
      title: "Refreshment & Comfort Break",
      startMinute: cursor,
      endMinute: cursor + restMins,
      durationMinutes: restMins,
      attractionId: null,
      fromZone: lastAttr.zone,
      toZone: lastAttr.zone,
      travelEstimateSource: null,
      travelEstimateMissing: false,
      driverDrivingMinutes: 0,
      driverDutyMinutes: restMins,
      isQualifyingDriverRest: restMins >= drv.requiredDriverRestMinutes,
      notes: null,
    });
    cursor += restMins;
    if (restMins >= drv.requiredDriverRestMinutes) {
      continuousDrivingSinceRest = 0;
    }
  }

  // 3. End-of-day hotel check-in or drop-off/intercity return
  const lastAttr = dayAttractions[dayAttractions.length - 1]!;
  if (!isLastDay) {
    const hotelCoords =
      input.hotelLocation?.latitude != null &&
      input.hotelLocation?.longitude != null
        ? {
            latitude: input.hotelLocation.latitude,
            longitude: input.hotelLocation.longitude,
          }
        : null;
    const toHotel = resolveEndpointTravelTime(travelCtx, {
      direction: "attraction_to_hotel",
      attraction: lastAttr,
      endpointCity: hotelZoneKey ?? lastAttr.zoneKey,
      endpointCoords: hotelCoords,
    });
    if (toHotel.isMissing) {
      missingTravelCount++;
      if (toHotel.note) warnings.push(toHotel.note);
    } else if (toHotel.confidence === "low") {
      lowConfidenceCount++;
    }
    const mins = toHotel.estimatedMinutes ?? 0;
    if (mins > 0 || toHotel.isMissing) {
      pushBlock({
        category: "local_travel",
        title: `Transfer from ${lastAttr.name} to Hotel`,
        startMinute: cursor,
        endMinute: cursor + mins,
        durationMinutes: mins,
        attractionId: null,
        fromZone: lastAttr.zone,
        toZone: effectiveHotelZone,
        travelEstimateSource: toHotel.source,
        travelEstimateMissing: toHotel.isMissing,
        driverDrivingMinutes: mins,
        driverDutyMinutes: mins,
        isQualifyingDriverRest: false,
        notes: toHotel.note,
      });
      cursor += mins;
    }

    pushBlock({
      category: "hotel_checkin",
      title: `Overnight Hotel Check-in (${effectiveHotelZone})`,
      startMinute: cursor,
      endMinute: cursor + HOTEL_CHECKIN_MINUTES,
      durationMinutes: HOTEL_CHECKIN_MINUTES,
      attractionId: null,
      fromZone: effectiveHotelZone,
      toZone: effectiveHotelZone,
      travelEstimateSource: null,
      travelEstimateMissing: false,
      driverDrivingMinutes: 0,
      driverDutyMinutes: HOTEL_CHECKIN_MINUTES,
      isQualifyingDriverRest: false,
      notes: hotelZone
        ? null
        : "Provisional hotel zone assumption; agency to confirm hotel.",
    });
    cursor += HOTEL_CHECKIN_MINUTES;
  } else {
    const ret = resolveIntercityTravelTime(travelCtx, {
      originCity: input.dropCity,
      destination: input.destination,
      destinationKey: input.destinationKey,
      entryZoneKey: lastAttr.zoneKey,
      direction: "return",
    });

    if (ret.isIntercity) {
      const preReturn = travelCtx.resolvedEndpointRouteMap.get(
        `attraction_to_drop:${lastAttr.attractionId}`,
      );
      const endpointReturnCandidate =
        preReturn?.status === "ok" ||
        preReturn?.status === "same_location" ||
        (hasConfirmedCoordinates(input.dropResolvedLocation) &&
          getEffectiveAttractionRoadPoint(lastAttr).lat != null)
          ? resolveEndpointTravelTime(travelCtx, {
              direction: "attraction_to_drop",
              attraction: lastAttr,
              endpointCity: input.dropCity,
              endpointResolvedLocation: input.dropResolvedLocation,
            })
          : null;
      const effectiveRet =
        endpointReturnCandidate &&
        !endpointReturnCandidate.isMissing &&
        (endpointReturnCandidate.source === "provider_routing" ||
          endpointReturnCandidate.source === "same_location" ||
          endpointReturnCandidate.source === "coordinate_estimate")
          ? endpointReturnCandidate
          : ret;

      const mins = effectiveRet.estimatedMinutes ?? 0;
      if (
        mins > 0 &&
        continuousDrivingSinceRest + mins > drv.continuousDrivingLimitMinutes &&
        drv.requiredDriverRestMinutes > 0
      ) {
        pushBlock({
          category: "rest_break",
          title: "Driver Rest Break Before Return Journey",
          startMinute: cursor,
          endMinute: cursor + drv.requiredDriverRestMinutes,
          durationMinutes: drv.requiredDriverRestMinutes,
          attractionId: null,
          fromZone: lastAttr.zone,
          toZone: lastAttr.zone,
          travelEstimateSource: null,
          travelEstimateMissing: false,
          driverDrivingMinutes: 0,
          driverDutyMinutes: drv.requiredDriverRestMinutes,
          isQualifyingDriverRest: true,
          notes: "Explicit rest break before intercity return drive.",
        });
        cursor += drv.requiredDriverRestMinutes;
        continuousDrivingSinceRest = 0;
      }
      if (effectiveRet.isMissing) {
        missingTravelCount++;
        if (effectiveRet.note) warnings.push(effectiveRet.note);
      } else if (effectiveRet.confidence === "low") {
        lowConfidenceCount++;
      }
      if (mins > 0 || effectiveRet.isMissing) {
        pushIntercityLeg({
          title: `Intercity return: ${input.destination} to ${input.dropCity}`,
          mins,
          distanceKm: effectiveRet.estimatedRoadKm,
          fromZone: lastAttr.zone,
          toZone: input.dropCity,
          source: effectiveRet.source,
          isMissing: effectiveRet.isMissing,
          note: effectiveRet.note,
        });
      }
    } else {
      const toDrop = resolveEndpointTravelTime(travelCtx, {
        direction: "attraction_to_drop",
        attraction: lastAttr,
        endpointCity: input.dropCity,
        endpointResolvedLocation: input.dropResolvedLocation,
      });
      if (toDrop.isMissing) {
        missingTravelCount++;
        if (toDrop.note) warnings.push(toDrop.note);
      } else if (toDrop.confidence === "low") {
        lowConfidenceCount++;
      }
      const mins = toDrop.estimatedMinutes ?? 0;
      if (mins > 0 || toDrop.isMissing) {
        pushBlock({
          category: "local_travel",
          title: `Transfer from ${lastAttr.name} to ${input.dropLocation}`,
          startMinute: cursor,
          endMinute: cursor + mins,
          durationMinutes: mins,
          attractionId: null,
          fromZone: lastAttr.zone,
          toZone: input.dropCity,
          travelEstimateSource: toDrop.source,
          travelEstimateMissing: toDrop.isMissing,
          estimatedDistanceKm: toDrop.estimatedRoadKm,
          driverDrivingMinutes: mins,
          driverDutyMinutes: mins,
          isQualifyingDriverRest: false,
          notes: toDrop.note,
        });
        cursor += mins;
      }
    }

    pushBlock({
      category: "drop_off",
      title: `Drop-off at ${input.dropLocation} (${input.dropCity})`,
      startMinute: cursor,
      endMinute: cursor,
      durationMinutes: 0,
      attractionId: null,
      fromZone: input.dropCity,
      toZone: input.dropCity,
      travelEstimateSource: null,
      travelEstimateMissing: false,
      driverDrivingMinutes: 0,
      driverDutyMinutes: 0,
      isQualifyingDriverRest: false,
      notes: null,
    });
  }

  // 4. Derive exact totals from blocks (no double counting)
  let visitMinutes = 0;
  let travelMinutes = 0;
  let localTravelMinutes = 0;
  let intercityTravelMinutes = 0;
  let breakMinutes = 0;
  for (const b of blocks) {
    if (b.category === "sightseeing") {
      visitMinutes += b.durationMinutes;
    } else if (b.category === "local_travel") {
      travelMinutes += b.durationMinutes;
      localTravelMinutes += b.durationMinutes;
    } else if (b.category === "intercity_travel") {
      travelMinutes += b.durationMinutes;
      intercityTravelMinutes += b.durationMinutes;
    } else if (
      b.category === "meal_break" ||
      b.category === "rest_break" ||
      b.category === "hotel_checkin" ||
      b.category === "hotel_checkout"
    ) {
      breakMinutes += b.durationMinutes;
    }
  }
  const customerDurationMinutes = cursor - startMinute;
  const localWorkloadMinutes = visitMinutes + localTravelMinutes + breakMinutes;

  if (cursor >= 1440) {
    const nextDate = addDaysToIsoDate(date, Math.floor(cursor / 1440));
    warnings.push(
      `Expected arrival at ${formatMinutesToTime(cursor)} on ${nextDate} (next day).`,
    );
  }

  const driverSummary = evaluateDayDriverWorkload({
    blocks,
    constraints: drv,
  });

  const hasIntercity = intercityTravelMinutes > 0;
  const comfortTotalCap = hasIntercity
    ? Math.max(
        policy.effectiveComfortDailyMinutes,
        policy.effectiveComfortDayTotalMinutes,
      )
    : policy.effectiveComfortDailyMinutes;
  const hardTotalCap = hasIntercity
    ? Math.max(
        policy.effectiveMaxDailyMinutes,
        policy.effectiveMaxDayTotalMinutes,
      )
    : policy.effectiveMaxDailyMinutes;

  const effectiveHotelTarget =
    input.travelPace === "fast_paced"
      ? policy.targetHotelArrivalMinute + 60
      : policy.targetHotelArrivalMinute;
  const effectiveSameDayTarget =
    input.travelPace === "fast_paced"
      ? Math.min(1439, policy.targetSameDayDropOffMinute + 45)
      : policy.targetSameDayDropOffMinute;
  const withinHotelArrivalTarget = isLastDay || cursor <= effectiveHotelTarget;
  const withinSameDayDropOffTarget =
    !isLastDay || cursor <= effectiveSameDayTarget;

  const withinComfortDuration =
    localWorkloadMinutes <= policy.effectiveComfortLocalSightseeingMinutes &&
    customerDurationMinutes <= comfortTotalCap &&
    withinHotelArrivalTarget &&
    withinSameDayDropOffTarget;
  const withinMaxDuration =
    localWorkloadMinutes <= policy.effectiveMaxLocalSightseeingMinutes &&
    customerDurationMinutes <= hardTotalCap;
  const withinRecommendedAttractions =
    dayAttractions.length <= policy.effectiveRecommendedAttractionsPerDay;
  const withinMaxAttractions =
    dayAttractions.length <= policy.effectiveMaxAttractionsPerDay;

  const violations: string[] = [...driverSummary.violations];
  if (!withinMaxDuration) {
    violations.push(
      `Day ${dayNumber} workload (${localWorkloadMinutes}m local / ${customerDurationMinutes}m total) exceeds maximum daily limits.`,
    );
  }
  if (!withinMaxAttractions) {
    violations.push(
      `Day ${dayNumber} attraction count (${dayAttractions.length}) exceeds ${policy.effectiveMaxAttractionsPerDay}-attraction hard limit.`,
    );
  }

  const constraintValidation: DayConstraintValidationResult = {
    withinComfortDuration,
    withinMaxDuration,
    withinRecommendedAttractions,
    withinMaxAttractions,
    withinDriverDutyLimit: driverSummary.withinDriverDutyLimit,
    withinDriverDrivingLimit: driverSummary.withinDriverDrivingLimit,
    withinContinuousDrivingLimit: driverSummary.withinContinuousDrivingLimit,
    hasQualifyingDriverRest: driverSummary.hasQualifyingDriverRest,
    meetsOvernightRestRequirement: true,
    violations,
  };

  const uniqueZones = Array.from(new Set(dayAttractions.map((a) => a.zone)));
  const title = `Day ${dayNumber}: ${uniqueZones.slice(0, 2).join(" & ")}${uniqueZones.length > 2 ? ` (+${uniqueZones.length - 2})` : ""}`;
  const startingLocationLabel = isFirstDay
    ? `${input.pickupLocation} (${input.pickupCity})`
    : effectiveHotelZone;
  const endingLocationLabel = isLastDay
    ? `${input.dropLocation} (${input.dropCity})`
    : effectiveHotelZone;

  return {
    day: {
      dayNumber,
      date,
      title,
      startTime: formatMinutesToTime(startMinute),
      endTime: formatMinutesToTime(cursor),
      attractionIds: dayAttractions.map((a) => a.attractionId),
      attractionCount: dayAttractions.length,
      blocks,
      visitMinutes,
      travelMinutes,
      localTravelMinutes,
      intercityTravelMinutes,
      localWorkloadMinutes,
      startingLocationLabel,
      endingLocationLabel,
      breakMinutes,
      customerDurationMinutes,
      driverDutyMinutes: driverSummary.driverDutyMinutes,
      driverDrivingMinutes: driverSummary.driverDrivingMinutes,
      maxContinuousDrivingMinutes: driverSummary.maxContinuousDrivingMinutes,
      qualifyingDriverRestMinutes: driverSummary.qualifyingDriverRestMinutes,
      overnightStayRequired: !isLastDay,
      overnightZone: !isLastDay ? effectiveHotelZone : null,
      warnings: Array.from(new Set(warnings)),
      constraintValidation,
    },
    missingTravelCount,
    lowConfidenceCount,
    singleSegmentInfeasible: driverSummary.singleSegmentExceedsDrivingLimit,
  };
}

function buildEmptyDayPlaceholder(
  dayNumber: number,
  date: string,
): ProposedItineraryDay {
  return {
    dayNumber,
    date,
    title: `Day ${dayNumber}`,
    startTime: "08:00",
    endTime: "08:00",
    attractionIds: [],
    attractionCount: 0,
    blocks: [],
    visitMinutes: 0,
    travelMinutes: 0,
    breakMinutes: 0,
    customerDurationMinutes: 0,
    driverDutyMinutes: 0,
    driverDrivingMinutes: 0,
    maxContinuousDrivingMinutes: 0,
    qualifyingDriverRestMinutes: 0,
    overnightStayRequired: false,
    overnightZone: null,
    warnings: [],
    constraintValidation: {
      withinComfortDuration: false,
      withinMaxDuration: false,
      withinRecommendedAttractions: false,
      withinMaxAttractions: false,
      withinDriverDutyLimit: false,
      withinDriverDrivingLimit: false,
      withinContinuousDrivingLimit: false,
      hasQualifyingDriverRest: false,
      meetsOvernightRestRequirement: false,
      violations: [],
    },
  };
}

function orderAttractionsDeterministically(
  selected: NormalizedAttraction[],
): NormalizedAttraction[] {
  // Deterministic zone cluster ordering based on first appearance by displayOrder/id
  const zoneRank = new Map<string, number>();
  const baseSorted = [...selected].sort((a, b) => {
    if (a.displayOrder !== b.displayOrder) {
      return a.displayOrder - b.displayOrder;
    }
    return a.attractionId - b.attractionId;
  });
  let rank = 0;
  for (const attr of baseSorted) {
    if (!zoneRank.has(attr.zoneKey)) {
      zoneRank.set(attr.zoneKey, rank++);
    }
  }

  return [...selected].sort((a, b) => {
    if (a.isMustVisit !== b.isMustVisit) {
      return a.isMustVisit ? -1 : 1;
    }
    const zA = zoneRank.get(a.zoneKey) ?? 0;
    const zB = zoneRank.get(b.zoneKey) ?? 0;
    if (zA !== zB) return zA - zB;
    const tA = VISIT_TIME_RANK[a.recommendedVisitTime] ?? 1;
    const tB = VISIT_TIME_RANK[b.recommendedVisitTime] ?? 1;
    if (tA !== tB) return tA - tB;
    if (a.displayOrder !== b.displayOrder) {
      return a.displayOrder - b.displayOrder;
    }
    return a.attractionId - b.attractionId;
  });
}

function estimatePairTravelMinutes(
  travelCtx: TravelLookupContext,
  a: NormalizedAttraction,
  b: NormalizedAttraction,
): number {
  const leg = resolveLocalTravelTime(travelCtx, {
    fromAttractionId: a.attractionId,
    toAttractionId: b.attractionId,
    fromZoneKey: a.zoneKey,
    toZoneKey: b.zoneKey,
    fromLat: a.latitude,
    fromLon: a.longitude,
    toLat: b.latitude,
    toLon: b.longitude,
  });
  return leg.estimatedMinutes ?? 30;
}

function totalRouteTravelMinutes(
  seq: NormalizedAttraction[],
  travelCtx: TravelLookupContext,
): number {
  let total = 0;
  for (let i = 1; i < seq.length; i++) {
    total += estimatePairTravelMinutes(travelCtx, seq[i - 1]!, seq[i]!);
  }
  return total;
}

function buildClusterNearestNeighbourSequence(
  selected: NormalizedAttraction[],
  travelCtx: TravelLookupContext,
): NormalizedAttraction[] {
  if (selected.length <= 2) return orderAttractionsDeterministically(selected);
  const baseline = orderAttractionsDeterministically(selected);
  const remaining = [...baseline];
  const result: NormalizedAttraction[] = [remaining.shift()!];

  while (remaining.length > 0) {
    const current = result[result.length - 1]!;
    let bestIdx = 0;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i]!;
      const travel = estimatePairTravelMinutes(travelCtx, current, cand);
      const sameZoneBonus = cand.zoneKey === current.zoneKey ? -10 : 0;
      const mustVisitBonus = cand.isMustVisit ? -5 : 0;
      const score = travel + sameZoneBonus + mustVisitBonus;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    result.push(remaining.splice(bestIdx, 1)[0]!);
  }
  return result;
}

function applyBoundedTwoOpt(
  seq: NormalizedAttraction[],
  travelCtx: TravelLookupContext,
): NormalizedAttraction[] {
  if (seq.length <= 3 || seq.length > 35) return [...seq];
  const best = [...seq];

  for (let i = 0; i < best.length - 2; i++) {
    for (let j = i + 2; j < best.length; j++) {
      const a = best[i]!;
      const b = best[i + 1]!;
      const c = best[j]!;
      const d = j + 1 < best.length ? best[j + 1]! : null;

      const currentCost =
        estimatePairTravelMinutes(travelCtx, a, b) +
        (d ? estimatePairTravelMinutes(travelCtx, c, d) : 0);
      const swappedCost =
        estimatePairTravelMinutes(travelCtx, a, c) +
        (d ? estimatePairTravelMinutes(travelCtx, b, d) : 0);

      if (swappedCost < currentCost) {
        const reversed = best.slice(i + 1, j + 1).reverse();
        best.splice(i + 1, j - i, ...reversed);
      }
    }
  }
  return best;
}

function buildTimeWindowSequence(
  selected: NormalizedAttraction[],
): NormalizedAttraction[] {
  return [...selected].sort((a, b) => {
    const tA = VISIT_TIME_RANK[a.recommendedVisitTime] ?? 1;
    const tB = VISIT_TIME_RANK[b.recommendedVisitTime] ?? 1;
    if (tA !== tB) return tA - tB;
    if (a.isMustVisit !== b.isMustVisit) {
      return a.isMustVisit ? -1 : 1;
    }
    if (a.zoneKey !== b.zoneKey) return a.zoneKey.localeCompare(b.zoneKey);
    return a.attractionId - b.attractionId;
  });
}

function generateCandidateSequences(
  selected: NormalizedAttraction[],
  travelCtx: TravelLookupContext,
): NormalizedAttraction[][] {
  const clusterNn = buildClusterNearestNeighbourSequence(selected, travelCtx);
  const twoOpt = applyBoundedTwoOpt(clusterNn, travelCtx);
  const timeWin = buildTimeWindowSequence(selected);
  const baseline = orderAttractionsDeterministically(selected);

  const unique: NormalizedAttraction[][] = [];
  const seen = new Set<string>();
  for (const seq of [twoOpt, clusterNn, timeWin, baseline]) {
    const key = seq.map((a) => a.attractionId).join(",");
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(seq);
    }
  }
  return unique;
}

function packAttractionsForSequence(params: {
  ordered: NormalizedAttraction[];
  input: FeasibilityInput;
  policy: ResolvedEffectivePolicy;
  travelCtx: TravelLookupContext;
}) {
  const { ordered, input, policy, travelCtx } = params;
  const maxDays = policy.maxDurationDays;
  const basePickupMinute = parseTimeToMinutes(input.preferredPickupTime);

  const dayBuckets: NormalizedAttraction[][] = [];
  const reasonsForAdditionalDays: string[] = [];
  const unscheduledMap = new Map<number, UnscheduledAttractionReason>();
  let requiresOvernightReturnDay = false;

  let remaining = [...ordered];
  let dayIdx = 0;

  while (remaining.length > 0 && dayIdx < maxDays) {
    const dayNumber = dayIdx + 1;
    const date = addDaysToIsoDate(input.travelDate, dayIdx);
    const isFirstDay = dayIdx === 0;
    const currentBucket: NormalizedAttraction[] = [];
    const deferred: NormalizedAttraction[] = [];

    for (let idx = 0; idx < remaining.length; idx++) {
      const candidate = remaining[idx]!;
      const tentative = [...currentBucket, candidate];

      const isTentativeLastDay =
        idx === remaining.length - 1 && deferred.length === 0;

      let sim = buildDaySchedule({
        dayNumber,
        date,
        dayAttractions: tentative,
        isFirstDay,
        isLastDay: isTentativeLastDay,
        startMinute: isFirstDay
          ? basePickupMinute
          : Math.max(basePickupMinute, 8 * 60),
        input,
        policy,
        travelCtx,
      });

      const isSimValid = (s: DayBuildResult) => {
        if (s.availabilityFailure || s.singleSegmentInfeasible) return false;
        const hOk =
          s.day.constraintValidation.withinMaxDuration &&
          s.day.constraintValidation.withinMaxAttractions &&
          s.day.constraintValidation.withinDriverDutyLimit &&
          s.day.constraintValidation.withinDriverDrivingLimit &&
          s.day.constraintValidation.withinContinuousDrivingLimit;
        const cOk =
          input.travelPace === "fast_paced" ||
          s.day.constraintValidation.withinComfortDuration;
        return hOk && (cOk || dayNumber === maxDays);
      };

      // Critical fix: If isTentativeLastDay=true failed ONLY because adding the return journey
      // exceeds 1-day limits, re-evaluate as an overnight day (isLastDay=false) so Day 1
      // utilizes the afternoon/evening sightseeing window instead of ending prematurely!
      if (isTentativeLastDay && dayNumber < maxDays && !isSimValid(sim)) {
        const overnightSim = buildDaySchedule({
          dayNumber,
          date,
          dayAttractions: tentative,
          isFirstDay,
          isLastDay: false,
          startMinute: isFirstDay
            ? basePickupMinute
            : Math.max(basePickupMinute, 8 * 60),
          input,
          policy,
          travelCtx,
        });
        if (isSimValid(overnightSim)) {
          sim = overnightSim;
          requiresOvernightReturnDay = true;
          if (dayNumber === 1) {
            reasonsForAdditionalDays.push(
              "Return journey requires an overnight stay to keep driver duty and travel comfortable.",
            );
          }
        }
      }

      if (sim.availabilityFailure) {
        deferred.push(candidate);
        if (dayNumber === maxDays) {
          unscheduledMap.set(candidate.attractionId, {
            attractionId: candidate.attractionId,
            name: candidate.name,
            isMustVisit: candidate.isMustVisit,
            reasonCode:
              sim.availabilityFailure.reasonCode === "closed_on_day"
                ? "closed_on_all_candidate_days"
                : "opening_window_conflict",
            reason: sim.availabilityFailure.reason,
          });
        } else {
          reasonsForAdditionalDays.push(
            "Attraction opening-hour or weekly closure restrictions.",
          );
        }
        continue;
      }

      if (sim.singleSegmentInfeasible) {
        if (currentBucket.length === 0) {
          unscheduledMap.set(candidate.attractionId, {
            attractionId: candidate.attractionId,
            name: candidate.name,
            isMustVisit: candidate.isMustVisit,
            reasonCode: "driver_constraint_infeasible",
            reason: `Single driving segment for "${candidate.name}" exceeds the daily driving safety limit.`,
          });
          continue;
        }
        deferred.push(candidate);
        continue;
      }

      const hardOk =
        sim.day.constraintValidation.withinMaxDuration &&
        sim.day.constraintValidation.withinMaxAttractions &&
        sim.day.constraintValidation.withinDriverDutyLimit &&
        sim.day.constraintValidation.withinDriverDrivingLimit &&
        sim.day.constraintValidation.withinContinuousDrivingLimit;

      // Dynamic capacity: recommendedAttractionsPerDay is advisory; comfort depends on time & safety budgets.
      const comfortOk =
        input.travelPace === "fast_paced" ||
        sim.day.constraintValidation.withinComfortDuration;

      if (currentBucket.length === 0) {
        if (hardOk || dayNumber === maxDays) {
          currentBucket.push(candidate);
        } else {
          unscheduledMap.set(candidate.attractionId, {
            attractionId: candidate.attractionId,
            name: candidate.name,
            isMustVisit: candidate.isMustVisit,
            reasonCode: "driver_constraint_infeasible",
            reason:
              sim.day.constraintValidation.violations[0] ??
              `Cannot fit "${candidate.name}" within daily operational limits.`,
          });
        }
      } else if (hardOk && (comfortOk || dayNumber === maxDays)) {
        currentBucket.push(candidate);
      } else {
        deferred.push(candidate);
        if (dayNumber < maxDays) {
          if (
            !sim.day.constraintValidation.withinDriverDutyLimit ||
            !sim.day.constraintValidation.withinDriverDrivingLimit ||
            !sim.day.constraintValidation.withinContinuousDrivingLimit
          ) {
            reasonsForAdditionalDays.push(
              "Driver rest and duty safety requirements.",
            );
          } else if ((sim.day.intercityTravelMinutes ?? 0) > 0) {
            reasonsForAdditionalDays.push(
              "Long intercity journey between pickup and destination.",
            );
          } else if ((sim.day.localTravelMinutes ?? 0) >= 120) {
            reasonsForAdditionalDays.push(
              "Significant travel between selected attractions.",
            );
          } else {
            reasonsForAdditionalDays.push(
              "Insufficient time for comfortable sightseeing, meals, and rest.",
            );
          }
        }
      }
    }

    if (currentBucket.length > 0) {
      dayBuckets.push(currentBucket);
    } else if (deferred.length > 0 && dayNumber === maxDays) {
      break;
    }

    remaining = deferred;
    dayIdx++;
  }

  for (const attr of remaining) {
    if (!unscheduledMap.has(attr.attractionId)) {
      unscheduledMap.set(attr.attractionId, {
        attractionId: attr.attractionId,
        name: attr.name,
        isMustVisit: attr.isMustVisit,
        reasonCode: "max_duration_exceeded",
        reason: `Requires more than the package maximum of ${maxDays} day(s).`,
      });
    }
  }

  return {
    dayBuckets,
    reasonsForAdditionalDays: Array.from(new Set(reasonsForAdditionalDays)),
    unscheduledMap,
    requiresOvernightReturnDay,
    estimatedLocalTravel: totalRouteTravelMinutes(ordered, travelCtx),
  };
}

/**
 * Pure deterministic feasibility & day-wise scheduling engine.
 */
export function evaluateLocalTourFeasibility(
  rawInput: FeasibilityInput | z.input<typeof feasibilityInputSchema>,
): FeasibilityEvaluationResult {
  const startedAt = performance.now();
  const input = feasibilityInputSchema.parse(rawInput);

  const mustSet = new Set(input.mustVisitAttractionIds);
  const attrMap = new Map(input.attractions.map((a) => [a.attractionId, a]));

  const normalizedSelected: NormalizedAttraction[] =
    input.selectedAttractionIds.map((id) => {
      const a = attrMap.get(id)!;
      return {
        ...a,
        effectiveVisitMinutes:
          a.visitDurationOverrideMinutes ?? a.estimatedVisitMinutes,
        isMustVisit: mustSet.has(id),
      };
    });

  const policy = resolvePlanningPolicy({
    planningPolicy: input.planningPolicy,
    maxDurationDays: input.maxDurationDays,
    travelPace: input.travelPace,
    children: input.children,
    seniorCitizens: input.seniorCitizens,
  });

  const travelCtx = buildTravelLookupContext({
    attractions: normalizedSelected,
    attractionTravelTimes: input.attractionTravelTimes,
    zoneTravelTimes: input.zoneTravelTimes,
    intercityTravelTimes: input.intercityTravelTimes,
    resolvedEndpointRoutes: input.resolvedEndpointRoutes ?? [],
    dynamicAttractionRoutes: input.dynamicAttractionRoutes ?? [],
    trafficBufferPercent: policy.rawPolicy.trafficBufferPercent,
  });

  const candidates = generateCandidateSequences(normalizedSelected, travelCtx);
  const basePickupMinute = parseTimeToMinutes(input.preferredPickupTime);
  const drv = policy.rawPolicy.driverConstraints;

  // =========================================================================
  // PART A: STRICT ONE-DAY TOUR MODE (never auto-converts to overnight!)
  // =========================================================================
  if (input.tourMode === "one_day") {
    interface OneDayCandidateEval {
      sim: DayBuildResult;
      sightseeingEndMinute: number;
      effectiveSightseeingDeadline: number;
      finalDropoffMinute: number;
      timingOverrunMinutes: number;
      driverOk: boolean;
      comfortOk: boolean;
      availOk: boolean;
      fullyFeasible: boolean;
    }

    const evalOneDay = (seq: NormalizedAttraction[]): OneDayCandidateEval => {
      const sim = buildDaySchedule({
        dayNumber: 1,
        date: input.travelDate,
        dayAttractions: seq,
        isFirstDay: true,
        isLastDay: true,
        startMinute: basePickupMinute,
        input,
        policy,
        travelCtx,
      });

      const finalDropoffMinute =
        basePickupMinute + sim.day.customerDurationMinutes;
      let lastSightIdx = -1;
      for (let i = sim.day.blocks.length - 1; i >= 0; i--) {
        if (sim.day.blocks[i]!.category === "sightseeing") {
          lastSightIdx = i;
          break;
        }
      }
      const returnAndBreakMinutes =
        lastSightIdx >= 0
          ? sim.day.blocks
              .slice(lastSightIdx + 1)
              .reduce((s, b) => s + b.durationMinutes, 0)
          : 0;
      const sightseeingEndMinute = finalDropoffMinute - returnAndBreakMinutes;
      const effectiveSightseeingDeadline = Math.min(
        policy.oneDayLatestSightseeingEndMinute,
        policy.oneDayLatestDropoffMinute - returnAndBreakMinutes,
      );

      const sightOverrun = Math.max(
        0,
        sightseeingEndMinute - effectiveSightseeingDeadline,
      );
      const dropOverrun = Math.max(
        0,
        finalDropoffMinute - policy.oneDayLatestDropoffMinute,
      );
      const timingOverrunMinutes = Math.max(sightOverrun, dropOverrun);

      const driverOk =
        !sim.singleSegmentInfeasible &&
        sim.day.constraintValidation.withinDriverDutyLimit &&
        sim.day.constraintValidation.withinDriverDrivingLimit &&
        sim.day.constraintValidation.withinContinuousDrivingLimit;
      const comfortOk =
        input.travelPace === "fast_paced" ||
        (sim.day.localWorkloadMinutes ?? 0) <=
          policy.effectiveComfortLocalSightseeingMinutes;
      const availOk = !sim.availabilityFailure;
      const fullyFeasible =
        availOk && driverOk && timingOverrunMinutes === 0 && comfortOk;

      return {
        sim,
        sightseeingEndMinute,
        effectiveSightseeingDeadline,
        finalDropoffMinute,
        timingOverrunMinutes,
        driverOk,
        comfortOk,
        availOk,
        fullyFeasible,
      };
    };

    let bestOneDay = evalOneDay(candidates[0]!);
    for (let c = 1; c < candidates.length; c++) {
      if (bestOneDay.fullyFeasible) break;
      const cand = evalOneDay(candidates[c]!);
      const candScore =
        (cand.fullyFeasible ? 0 : 1_000_000) +
        (cand.availOk ? 0 : 100_000) +
        (cand.driverOk ? 0 : 50_000) +
        cand.timingOverrunMinutes * 100 +
        cand.sim.day.travelMinutes;
      const bestScore =
        (bestOneDay.fullyFeasible ? 0 : 1_000_000) +
        (bestOneDay.availOk ? 0 : 100_000) +
        (bestOneDay.driverOk ? 0 : 50_000) +
        bestOneDay.timingOverrunMinutes * 100 +
        bestOneDay.sim.day.travelMinutes;
      if (candScore < bestScore) {
        bestOneDay = cand;
      }
    }

    const { sim } = bestOneDay;
    const infeasibilityReasons: string[] = [];
    if (sim.availabilityFailure) {
      infeasibilityReasons.push(sim.availabilityFailure.reason);
    }
    if (bestOneDay.finalDropoffMinute > policy.oneDayLatestDropoffMinute) {
      infeasibilityReasons.push(
        `Expected home arrival (${formatMinutesToTime(bestOneDay.finalDropoffMinute)}) exceeds the ${formatMinutesToTime(policy.oneDayLatestDropoffMinute)} one-day return deadline by ~${bestOneDay.finalDropoffMinute - policy.oneDayLatestDropoffMinute} mins.`,
      );
    } else if (
      bestOneDay.sightseeingEndMinute > bestOneDay.effectiveSightseeingDeadline
    ) {
      infeasibilityReasons.push(
        `Sightseeing finishes at ${formatMinutesToTime(bestOneDay.sightseeingEndMinute)}, exceeding the ${formatMinutesToTime(bestOneDay.effectiveSightseeingDeadline)} window needed for a comfortable return.`,
      );
    }
    if (!bestOneDay.driverOk) {
      infeasibilityReasons.push(
        "Driver rest and duty safety limits would be exceeded for a single-day round trip.",
      );
    }
    if (!bestOneDay.comfortOk && infeasibilityReasons.length === 0) {
      infeasibilityReasons.push(
        "Daily sightseeing and travel duration exceeds comfortable one-day pacing.",
      );
    }

    const agencyVerificationRequired =
      sim.missingTravelCount > 0 ||
      sim.lowConfidenceCount > 0 ||
      normalizedSelected.some((a) => a.openingHoursMode === "unknown");

    const estimationConfidence: EstimationConfidence =
      sim.missingTravelCount > 0
        ? "low"
        : sim.lowConfidenceCount > 0
          ? "medium"
          : "high";

    const oneDayDisabled = policy.rawPolicy.oneDaySupported === false;
    let feasibilityStatus: FeasibilityStatus = "comfortable";
    if (oneDayDisabled || sim.availabilityFailure || sim.singleSegmentInfeasible) {
      feasibilityStatus = "infeasible";
    } else if (
      !bestOneDay.driverOk ||
      bestOneDay.timingOverrunMinutes > 0 ||
      !bestOneDay.comfortOk
    ) {
      feasibilityStatus = "overloaded_requires_extension";
    } else if (agencyVerificationRequired) {
      feasibilityStatus = "requires_agency_verification";
    }
    if (oneDayDisabled) {
      infeasibilityReasons.unshift(
        policy.rawPolicy.oneDayDisabledReason?.trim() ||
          "One-Day Tour is not supported for this route; please select Multi-Day Tour.",
      );
    }

    const oneDayWarnings: FeasibilityWarning[] = sim.day.warnings.map((w) => ({
      code: w.toLowerCase().includes("missing")
        ? "missing_travel_estimate"
        : "day_advisory",
      severity: "warning",
      message: w,
      dayNumber: 1,
    }));

    const unscheduledOneDay: UnscheduledAttractionReason[] =
      sim.availabilityFailure
        ? [
            {
              attractionId: sim.availabilityFailure.attractionId,
              name:
                normalizedSelected.find(
                  (a) => a.attractionId === sim.availabilityFailure!.attractionId,
                )?.name ?? "Selected attraction",
              isMustVisit: false,
              reasonCode:
                sim.availabilityFailure.reasonCode === "closed_on_day"
                  ? "closed_on_all_candidate_days"
                  : "opening_window_conflict",
              reason: sim.availabilityFailure.reason,
            },
          ]
        : [];

    const oneDayFingerprint = computeFeasibilityFingerprint({
      input,
      resolvedPolicy: policy,
      proposedDays: [sim.day],
      recommendedDays: 1,
      overnightNights: 0,
    });

    return {
      engineVersion: SCHEDULING_ENGINE_VERSION,
      feasibilityStatus,
      recommendedDays: 1,
      overnightNights: 0,
      autoRecommendedDays: 1,
      minimumFeasibleDays: !oneDayDisabled && bestOneDay.fullyFeasible ? 1 : 2,
      canUpgradeToTwoDays: policy.maxDurationDays >= 2,
      exceedsOneDayAttractionThreshold: false,
      overnightSelectionReason: "not_required",
      requestedTourMode: "one_day",
      oneDaySightseeingEndTime: formatMinutesToTime(
        bestOneDay.sightseeingEndMinute,
      ),
      oneDayLatestSightseeingDeadline: formatMinutesToTime(
        bestOneDay.effectiveSightseeingDeadline,
      ),
      oneDayExpectedDropoffTime: formatMinutesToTime(
        bestOneDay.finalDropoffMinute,
      ),
      oneDayLatestDropoffDeadline: formatMinutesToTime(
        policy.oneDayLatestDropoffMinute,
      ),
      oneDayTimingOverrunMinutes: bestOneDay.timingOverrunMinutes,
      recommendMultiDayConversion: oneDayDisabled || !bestOneDay.fullyFeasible,
      infeasibilityReasons,
      selectedAttractionCount: input.selectedAttractionIds.length,
      scheduledAttractionCount: sim.availabilityFailure
        ? Math.max(0, sim.day.attractionCount - 1)
        : sim.day.attractionCount,
      unscheduledAttractions: unscheduledOneDay,
      totalVisitMinutes: sim.day.visitMinutes,
      totalTravelMinutes: sim.day.travelMinutes,
      totalBreakMinutes: sim.day.breakMinutes,
      totalCustomerDurationMinutes: sim.day.customerDurationMinutes,
      totalDriverDutyMinutes: sim.day.driverDutyMinutes,
      totalDriverDrivingMinutes: sim.day.driverDrivingMinutes,
      requiresAdditionalDriver:
        drv.requireAdditionalDriverOnExceed &&
        sim.day.driverDutyMinutes > drv.additionalDriverThresholdMinutes,
      estimationConfidence,
      agencyVerificationRequired,
      reasonsForAdditionalDays: infeasibilityReasons,
      warnings: oneDayWarnings,
      resolvedPlanningPolicy: {
        ...policy.rawPolicy,
        maxDurationDays: policy.maxDurationDays,
        effectiveComfortDailyMinutes: policy.effectiveComfortDailyMinutes,
        effectiveMaxDailyMinutes: policy.effectiveMaxDailyMinutes,
        effectiveRecommendedAttractionsPerDay:
          policy.effectiveRecommendedAttractionsPerDay,
        effectiveMaxAttractionsPerDay: policy.effectiveMaxAttractionsPerDay,
        comfortAdjustmentNotes: policy.comfortAdjustmentNotes,
      },
      proposedDays: [sim.day],
      itineraryFingerprint: oneDayFingerprint,
      executionTimeMs: Math.round((performance.now() - startedAt) * 100) / 100,
    };
  }

  let bestPacked = packAttractionsForSequence({
    ordered: candidates[0]!,
    input,
    policy,
    travelCtx,
  });

  for (let c = 1; c < candidates.length; c++) {
    if (
      bestPacked.unscheduledMap.size === 0 &&
      bestPacked.dayBuckets.length === 1
    ) {
      break;
    }
    const packed = packAttractionsForSequence({
      ordered: candidates[c]!,
      input,
      policy,
      travelCtx,
    });
    const bestUnsched = bestPacked.unscheduledMap.size;
    const candUnsched = packed.unscheduledMap.size;
    if (
      candUnsched < bestUnsched ||
      (candUnsched === bestUnsched &&
        packed.dayBuckets.length < bestPacked.dayBuckets.length) ||
      (candUnsched === bestUnsched &&
        packed.dayBuckets.length === bestPacked.dayBuckets.length &&
        packed.estimatedLocalTravel < bestPacked.estimatedLocalTravel)
    ) {
      bestPacked = packed;
    }
  }

  const {
    dayBuckets,
    reasonsForAdditionalDays,
    unscheduledMap,
    requiresOvernightReturnDay,
  } = bestPacked;

  const exceedsOneDayAttractionThreshold =
    input.tourMode === "multi_day"
      ? false
      : normalizedSelected.length > policy.standardOneDayAttractionThreshold;

  const baseDaysCount =
    dayBuckets.length === 1 &&
    requiresOvernightReturnDay &&
    dayBuckets.length < policy.maxDurationDays
      ? 2
      : dayBuckets.length;

  const minimumFeasibleDays =
    (exceedsOneDayAttractionThreshold || input.tourMode === "multi_day") &&
    baseDaysCount === 1 &&
    policy.maxDurationDays >= 2
      ? 2
      : baseDaysCount;
  const autoRecommendedDays = minimumFeasibleDays;
  const canUpgradeToTwoDays =
    autoRecommendedDays === 1 && policy.maxDurationDays >= 2;

  let scheduleBuckets: NormalizedAttraction[][];
  let overnightSelectionReason:
    | "not_required"
    | "voluntary"
    | "attraction_threshold"
    | "operational_constraint" = "not_required";

  if (
    dayBuckets.length === 1 &&
    !requiresOvernightReturnDay &&
    policy.maxDurationDays >= 2 &&
    (exceedsOneDayAttractionThreshold ||
      input.preferOvernightStay === true ||
      input.tourMode === "multi_day")
  ) {
    const singleDayList = dayBuckets[0]!;
    if (singleDayList.length >= 2) {
      const splitIdx = Math.ceil(singleDayList.length / 2);
      scheduleBuckets = [
        singleDayList.slice(0, splitIdx),
        singleDayList.slice(splitIdx),
      ];
    } else {
      scheduleBuckets = [singleDayList, []];
    }
    if (exceedsOneDayAttractionThreshold) {
      overnightSelectionReason = "attraction_threshold";
      reasonsForAdditionalDays.push(
        `More than ${policy.standardOneDayAttractionThreshold} attractions selected; extending to 2 Days / 1 Night for a comfortable pace.`,
      );
    } else {
      overnightSelectionReason = "voluntary";
      reasonsForAdditionalDays.push(
        "Voluntary relaxed 2-day overnight stay selected.",
      );
    }
  } else if (
    dayBuckets.length === 1 &&
    requiresOvernightReturnDay &&
    dayBuckets.length < policy.maxDurationDays
  ) {
    scheduleBuckets = [dayBuckets[0]!, []];
    overnightSelectionReason = exceedsOneDayAttractionThreshold
      ? "attraction_threshold"
      : "operational_constraint";
  } else {
    scheduleBuckets = dayBuckets;
    if (scheduleBuckets.length > 1) {
      overnightSelectionReason = exceedsOneDayAttractionThreshold
        ? "attraction_threshold"
        : "operational_constraint";
    }
  }

  // Finalize day-by-day schedules with proper overnight rest enforcement
  const proposedDays: ProposedItineraryDay[] = [];
  let totalMissingTravel = 0;
  let totalLowConfidence = 0;
  let anySingleSegmentInfeasible = false;
  let prevEndMinute = 0;

  for (let i = 0; i < scheduleBuckets.length; i++) {
    const isFirstDay = i === 0;
    const isLastDay = i === scheduleBuckets.length - 1;
    const date = addDaysToIsoDate(input.travelDate, i);
    let startMinute = isFirstDay
      ? basePickupMinute
      : Math.max(basePickupMinute, 8 * 60);

    if (!isFirstDay) {
      const minStartForRest = prevEndMinute - 1440 + drv.minOvernightRestMinutes;
      if (minStartForRest > startMinute) {
        startMinute = minStartForRest;
      }
    }

    const built = buildDaySchedule({
      dayNumber: i + 1,
      date,
      dayAttractions: scheduleBuckets[i]!,
      isFirstDay,
      isLastDay,
      startMinute,
      input,
      policy,
      travelCtx,
    });

    const day = built.day;
    if (!isFirstDay) {
      const restMins = 1440 - prevEndMinute + startMinute;
      day.constraintValidation.meetsOvernightRestRequirement =
        restMins >= drv.minOvernightRestMinutes;
      if (!day.constraintValidation.meetsOvernightRestRequirement) {
        day.constraintValidation.violations.push(
          `Overnight rest (${restMins} mins) is below ${drv.minOvernightRestMinutes}-min requirement.`,
        );
      }
    }

    prevEndMinute = parseTimeToMinutes(day.endTime);
    totalMissingTravel += built.missingTravelCount;
    totalLowConfidence += built.lowConfidenceCount;
    if (built.singleSegmentInfeasible) anySingleSegmentInfeasible = true;
    proposedDays.push(day);
  }

  // Aggregate totals strictly from finalized day blocks
  const recommendedDays = proposedDays.length;
  const overnightNights = Math.max(0, recommendedDays - 1);
  const scheduledAttractionCount = proposedDays.reduce(
    (sum, d) => sum + d.attractionCount,
    0,
  );
  const totalVisitMinutes = proposedDays.reduce(
    (sum, d) => sum + d.visitMinutes,
    0,
  );
  const totalTravelMinutes = proposedDays.reduce(
    (sum, d) => sum + d.travelMinutes,
    0,
  );
  const totalBreakMinutes = proposedDays.reduce(
    (sum, d) => sum + d.breakMinutes,
    0,
  );
  const totalCustomerDurationMinutes = proposedDays.reduce(
    (sum, d) => sum + d.customerDurationMinutes,
    0,
  );
  const totalDriverDutyMinutes = proposedDays.reduce(
    (sum, d) => sum + d.driverDutyMinutes,
    0,
  );
  const totalDriverDrivingMinutes = proposedDays.reduce(
    (sum, d) => sum + d.driverDrivingMinutes,
    0,
  );

  const requiresAdditionalDriver = proposedDays.some(
    (d) =>
      drv.requireAdditionalDriverOnExceed &&
      d.driverDutyMinutes > drv.additionalDriverThresholdMinutes,
  );

  const warnings: FeasibilityWarning[] = [];
  for (const d of proposedDays) {
    for (const w of d.warnings) {
      warnings.push({
        code: w.toLowerCase().includes("missing")
          ? "missing_travel_estimate"
          : w.toLowerCase().includes("unknown")
            ? "unknown_opening_hours"
            : "day_advisory",
        severity: "warning",
        message: w,
        dayNumber: d.dayNumber,
      });
    }
    for (const v of d.constraintValidation.violations) {
      warnings.push({
        code: "policy_violation",
        severity: "error",
        message: v,
        dayNumber: d.dayNumber,
      });
    }
  }

  const unscheduledAttractions = Array.from(unscheduledMap.values());
  const anyPolicyViolations = proposedDays.some(
    (d) => d.constraintValidation.violations.length > 0,
  );
  const anyOverloadedComfort = proposedDays.some(
    (d) =>
      !d.constraintValidation.withinComfortDuration ||
      !d.constraintValidation.withinRecommendedAttractions,
  );
  const missingHotelForOvernight =
    overnightNights > 0 && !input.hotelLocation?.zoneKey;
  if (missingHotelForOvernight) {
    warnings.push({
      code: "provisional_hotel_zone",
      severity: "warning",
      message:
        "Overnight stay required without a confirmed hotel zone; using provisional central zone assumption.",
    });
  }

  const agencyVerificationRequired =
    totalMissingTravel > 0 ||
    totalLowConfidence > 0 ||
    missingHotelForOvernight ||
    warnings.some((w) => w.code === "unknown_opening_hours");

  let estimationConfidence: EstimationConfidence = "high";
  if (totalMissingTravel > 0 || totalLowConfidence > 0) {
    estimationConfidence = "low";
  } else if (agencyVerificationRequired) {
    estimationConfidence = "medium";
  }

  // Determine feasibilityStatus strictly per policy
  let feasibilityStatus: FeasibilityStatus = "comfortable";
  if (
    anySingleSegmentInfeasible ||
    unscheduledAttractions.some(
      (u) =>
        u.reasonCode === "driver_constraint_infeasible" ||
        u.reasonCode === "closed_on_all_candidate_days" ||
        u.reasonCode === "opening_window_conflict",
    ) ||
    anyPolicyViolations
  ) {
    feasibilityStatus = "infeasible";
  } else if (
    unscheduledAttractions.some((u) => u.reasonCode === "max_duration_exceeded")
  ) {
    feasibilityStatus = "custom_planning_required";
  } else if (
    totalMissingTravel > 0 ||
    agencyVerificationRequired
  ) {
    feasibilityStatus = "requires_agency_verification";
  } else if (
    (input.travelPace !== "fast_paced" && anyOverloadedComfort) ||
    recommendedDays > 1
  ) {
    feasibilityStatus =
      anyOverloadedComfort
        ? "overloaded_requires_extension"
        : "comfortable";
  }

  const fingerprint = computeFeasibilityFingerprint({
    input,
    resolvedPolicy: policy,
    proposedDays,
    recommendedDays,
    overnightNights,
  });

  const executionTimeMs =
    Math.round((performance.now() - startedAt) * 100) / 100;

  return {
    engineVersion: SCHEDULING_ENGINE_VERSION,
    feasibilityStatus,
    recommendedDays,
    overnightNights,
    autoRecommendedDays,
    minimumFeasibleDays,
    canUpgradeToTwoDays,
    exceedsOneDayAttractionThreshold,
    overnightSelectionReason,
    requestedTourMode: input.tourMode,
    recommendMultiDayConversion: false,
    infeasibilityReasons: [],
    selectedAttractionCount: input.selectedAttractionIds.length,
    scheduledAttractionCount,
    unscheduledAttractions,
    totalVisitMinutes,
    totalTravelMinutes,
    totalBreakMinutes,
    totalCustomerDurationMinutes,
    totalDriverDutyMinutes,
    totalDriverDrivingMinutes,
    requiresAdditionalDriver,
    estimationConfidence,
    agencyVerificationRequired,
    reasonsForAdditionalDays: Array.from(new Set(reasonsForAdditionalDays)),
    warnings,
    resolvedPlanningPolicy: {
      ...policy.rawPolicy,
      maxDurationDays: policy.maxDurationDays,
      effectiveComfortDailyMinutes: policy.effectiveComfortDailyMinutes,
      effectiveMaxDailyMinutes: policy.effectiveMaxDailyMinutes,
      effectiveRecommendedAttractionsPerDay:
        policy.effectiveRecommendedAttractionsPerDay,
      effectiveMaxAttractionsPerDay: policy.effectiveMaxAttractionsPerDay,
      comfortAdjustmentNotes: policy.comfortAdjustmentNotes,
    },
    proposedDays,
    itineraryFingerprint: fingerprint,
    executionTimeMs,
  };
}
