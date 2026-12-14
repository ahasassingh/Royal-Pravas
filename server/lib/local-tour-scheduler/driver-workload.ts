import type {
  DriverConstraints,
  ScheduledItineraryBlock,
} from "../../../contracts/local-tour-customizer.js";

export interface DayDriverWorkloadSummary {
  driverDutyMinutes: number;
  driverDrivingMinutes: number;
  maxContinuousDrivingMinutes: number;
  qualifyingDriverRestMinutes: number;
  withinDriverDutyLimit: boolean;
  withinDriverDrivingLimit: boolean;
  withinContinuousDrivingLimit: boolean;
  hasQualifyingDriverRest: boolean;
  requiresAdditionalDriver: boolean;
  singleSegmentExceedsDrivingLimit: boolean;
  violations: string[];
}

/**
 * Computes driver workload strictly from scheduled blocks.
 * - Customer sightseeing waiting is counted as driver duty, NEVER as qualifying rest.
 * - Only explicit break blocks >= requiredDriverRestMinutes qualify as driver rest.
 * - Tracks continuous driving across consecutive driving blocks until interrupted
 *   by a qualifying rest break.
 */
export function evaluateDayDriverWorkload(params: {
  blocks: ScheduledItineraryBlock[];
  constraints: DriverConstraints;
}): DayDriverWorkloadSummary {
  const { blocks, constraints } = params;

  let driverDutyMinutes = 0;
  let driverDrivingMinutes = 0;
  let qualifyingDriverRestMinutes = 0;
  let currentContinuousDriving = 0;
  let maxContinuousDrivingMinutes = 0;
  let singleSegmentExceedsDrivingLimit = false;

  for (const block of blocks) {
    driverDutyMinutes += block.driverDutyMinutes;
    driverDrivingMinutes += block.driverDrivingMinutes;

    if (block.driverDrivingMinutes > constraints.maxDrivingMinutes) {
      singleSegmentExceedsDrivingLimit = true;
    }

    if (block.driverDrivingMinutes > 0) {
      currentContinuousDriving += block.driverDrivingMinutes;
      if (currentContinuousDriving > maxContinuousDrivingMinutes) {
        maxContinuousDrivingMinutes = currentContinuousDriving;
      }
    }

    if (
      block.isQualifyingDriverRest &&
      block.durationMinutes >= constraints.requiredDriverRestMinutes
    ) {
      qualifyingDriverRestMinutes += block.durationMinutes;
      currentContinuousDriving = 0;
    }
  }

  const withinDriverDutyLimit =
    driverDutyMinutes <= constraints.maxDriverDutyMinutes;
  const withinDriverDrivingLimit =
    driverDrivingMinutes <= constraints.maxDrivingMinutes;
  const withinContinuousDrivingLimit =
    maxContinuousDrivingMinutes <= constraints.continuousDrivingLimitMinutes;
  const hasQualifyingDriverRest =
    driverDrivingMinutes <= constraints.continuousDrivingLimitMinutes ||
    qualifyingDriverRestMinutes >= constraints.requiredDriverRestMinutes;

  const requiresAdditionalDriver =
    constraints.requireAdditionalDriverOnExceed &&
    driverDutyMinutes > constraints.additionalDriverThresholdMinutes;

  const violations: string[] = [];
  if (singleSegmentExceedsDrivingLimit) {
    violations.push(
      `A single driving segment exceeds the ${constraints.maxDrivingMinutes}-min daily driving limit.`,
    );
  }
  if (!withinDriverDutyLimit) {
    violations.push(
      `Driver duty (${driverDutyMinutes} mins) exceeds ${constraints.maxDriverDutyMinutes}-min policy limit.`,
    );
  }
  if (!withinDriverDrivingLimit) {
    violations.push(
      `Driver driving (${driverDrivingMinutes} mins) exceeds ${constraints.maxDrivingMinutes}-min policy limit.`,
    );
  }
  if (!withinContinuousDrivingLimit) {
    violations.push(
      `Continuous driving (${maxContinuousDrivingMinutes} mins) exceeds ${constraints.continuousDrivingLimitMinutes}-min policy limit without qualifying rest.`,
    );
  }

  return {
    driverDutyMinutes,
    driverDrivingMinutes,
    maxContinuousDrivingMinutes,
    qualifyingDriverRestMinutes,
    withinDriverDutyLimit,
    withinDriverDrivingLimit,
    withinContinuousDrivingLimit,
    hasQualifyingDriverRest,
    requiresAdditionalDriver,
    singleSegmentExceedsDrivingLimit,
    violations,
  };
}
