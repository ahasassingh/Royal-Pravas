import {
  DEFAULT_DESTINATION_TIMEZONE,
  type WeeklyClosureDay,
} from "../../../contracts/local-tour-customizer.js";
import { parseTimeToMinutes, type NormalizedAttraction } from "./types.js";

export interface AttractionDayAvailability {
  available: boolean;
  reasonCode: "closed_on_day" | "outside_opening_window" | null;
  reason: string | null;
  warning: string | null;
  earliestStartMinute: number;
  latestEndMinute: number;
}

export function getWeekdayInTimezone(
  isoDate: string,
  timeZone: string = DEFAULT_DESTINATION_TIMEZONE,
): WeeklyClosureDay {
  const [y, m, d] = isoDate.split("-").map(Number);
  // Noon UTC avoids any midnight date-boundary shift across timezones
  const dt = new Date(Date.UTC(y!, m! - 1, d!, 12, 0, 0));
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
  })
    .format(dt)
    .toLowerCase();
  return weekday as WeeklyClosureDay;
}

/**
 * Evaluates whether an attraction can be visited starting at `proposedStartMinute`
 * on `date` in `timeZone`.
 */
export function evaluateAttractionAvailability(params: {
  attraction: NormalizedAttraction;
  date: string;
  proposedStartMinute: number;
  timeZone?: string;
}): AttractionDayAvailability {
  const { attraction, date, proposedStartMinute } = params;
  const tz = params.timeZone || DEFAULT_DESTINATION_TIMEZONE;
  const dayName = getWeekdayInTimezone(date, tz);

  if (attraction.weeklyClosureDays.includes(dayName)) {
    return {
      available: false,
      reasonCode: "closed_on_day",
      reason: `${attraction.name} is closed on ${dayName} (${date}).`,
      warning: null,
      earliestStartMinute: 0,
      latestEndMinute: 1440,
    };
  }

  if (
    attraction.openingHoursMode === "fixed_hours" &&
    attraction.openingTime &&
    attraction.closingTime
  ) {
    const openMin = parseTimeToMinutes(attraction.openingTime);
    const closeMin = parseTimeToMinutes(attraction.closingTime);
    const effectiveStart = Math.max(proposedStartMinute, openMin);
    const visitEnd = effectiveStart + attraction.effectiveVisitMinutes;

    if (visitEnd > closeMin) {
      return {
        available: false,
        reasonCode: "outside_opening_window",
        reason: `${attraction.name} closes at ${attraction.closingTime} (visit requires ${attraction.effectiveVisitMinutes} mins, would finish after closing).`,
        warning: null,
        earliestStartMinute: openMin,
        latestEndMinute: closeMin,
      };
    }

    return {
      available: true,
      reasonCode: null,
      reason: null,
      warning: null,
      earliestStartMinute: openMin,
      latestEndMinute: closeMin,
    };
  }

  if (attraction.openingHoursMode === "unknown") {
    return {
      available: true,
      reasonCode: null,
      reason: null,
      warning: `Opening hours for "${attraction.name}" are unknown; agency verification recommended.`,
      earliestStartMinute: 0,
      latestEndMinute: 1440,
    };
  }

  // open_24_hours
  return {
    available: true,
    reasonCode: null,
    reason: null,
    warning: null,
    earliestStartMinute: 0,
    latestEndMinute: 1440,
  };
}
