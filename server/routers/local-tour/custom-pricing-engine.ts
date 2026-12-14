import { createHash } from "node:crypto";
import {
  CUSTOM_PRICING_ENGINE_VERSION,
  type AccommodationArrangement,
  type CustomPendingChargeItem,
  type CustomPriceLineItem,
  type CustomPricingResult,
  type PricingCompletenessStatus,
  type PublicFeasibilityResult,
  type VehiclePricingModel,
} from "../../../contracts/local-tour-customizer.js";
import type { PricingRuleInput } from "./pricing-engine.js";

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return dt.toISOString().slice(0, 10);
}

function halfUpPercent(amountPaise: number, bps: number): number {
  return Math.floor((amountPaise * bps + 5000) / 10000);
}

/**
 * Evaluates applicable seasonal adjustment (in paise) for a single service date
 * using deterministic precedence:
 * 1. Vehicle-specific seasonal_override > package-wide seasonal_override (priority DESC, id DESC)
 * 2. Vehicle-specific surcharges > package-wide surcharges
 * 3. Vehicle-specific discounts > package-wide discounts
 */
export function evaluateSingleDateSeasonalAdjustment(params: {
  baseAmountPaise: number;
  serviceDate: string;
  vehicleId: number | null;
  rules: PricingRuleInput[];
}): { adjustmentPaise: number; appliedRuleIds: number[] } {
  const matching = params.rules.filter(
    (r) =>
      r.isActive &&
      r.startDate <= params.serviceDate &&
      r.endDate >= params.serviceDate &&
      (r.vehicleId === null || r.vehicleId === params.vehicleId),
  );

  if (matching.length === 0) {
    return { adjustmentPaise: 0, appliedRuleIds: [] };
  }

  const sortRules = (a: PricingRuleInput, b: PricingRuleInput) => {
    const aSpec = a.vehicleId !== null ? 1 : 0;
    const bSpec = b.vehicleId !== null ? 1 : 0;
    if (aSpec !== bSpec) return bSpec - aSpec;
    if (a.priority !== b.priority) return b.priority - a.priority;
    return b.id - a.id;
  };

  let current = params.baseAmountPaise;
  const appliedRuleIds: number[] = [];

  const overrides = matching
    .filter((r) => r.ruleType === "seasonal_override")
    .sort(sortRules);
  if (overrides[0]) {
    const ov = overrides[0];
    if (ov.adjustmentMode === "fixed_paise" && ov.amountPaise != null) {
      current = ov.amountPaise;
    } else if (
      ov.adjustmentMode === "percentage_bps" &&
      ov.percentageBps != null
    ) {
      current = halfUpPercent(params.baseAmountPaise, ov.percentageBps);
    }
    appliedRuleIds.push(ov.id);
  }

  const surcharges = matching
    .filter((r) => r.ruleType === "surcharge")
    .sort(sortRules);
  for (const s of surcharges) {
    if (s.adjustmentMode === "fixed_paise" && s.amountPaise != null) {
      current += s.amountPaise;
      appliedRuleIds.push(s.id);
    } else if (
      s.adjustmentMode === "percentage_bps" &&
      s.percentageBps != null
    ) {
      current += halfUpPercent(current, s.percentageBps);
      appliedRuleIds.push(s.id);
    }
  }

  const discounts = matching
    .filter((r) => r.ruleType === "discount")
    .sort(sortRules);
  for (const d of discounts) {
    if (d.adjustmentMode === "fixed_paise" && d.amountPaise != null) {
      current = Math.max(0, current - d.amountPaise);
      appliedRuleIds.push(d.id);
    } else if (
      d.adjustmentMode === "percentage_bps" &&
      d.percentageBps != null
    ) {
      current = Math.max(0, current - halfUpPercent(current, d.percentageBps));
      appliedRuleIds.push(d.id);
    }
  }

  return {
    adjustmentPaise: current - params.baseAmountPaise,
    appliedRuleIds,
  };
}

export interface CustomPricingCalculationInput {
  feasibility: PublicFeasibilityResult;
  staleItinerary: boolean;
  travelDate: string;
  adults: number;
  children: number;
  seniorCitizens: number;
  vehicle: {
    vehicleId: number;
    name: string;
    passengerCapacity: number;
    pricingModel: VehiclePricingModel;
    basePricePaise: number;
    fixedDurationRates: Record<string, number> | null;
    includedKm: number;
    extraKmRatePaise: number;
    driverAllowancePaise: number;
    overnightVehicleChargePaise: number;
    driverOvernightAllowancePaise: number;
    minimumChargePaise: number;
    parkingChargesPaise: number;
    tollChargesPaise: number;
    additionalChargesPaise: number;
    includedChargeLabels: string[];
    excludedChargeLabels: string[];
    seasonalPricingApplicable: boolean;
  } | null;
  estimatedRoadDistanceKm: number | null;
  distanceIsApproximate: boolean;
  accommodationArrangement: AccommodationArrangement;
  preferredHotel: {
    hotelId: number;
    name: string;
    roomCategory: string | null;
    perRoomPerNightPaise: number | null;
    maxOccupancyPerRoom: number;
    extraBedChargePaise: number | null;
    mealPlan: string | null;
    mealPlanChargePerPersonPaise: number | null;
    pricingAvailabilityStatus: "configured" | "pending_quotation" | "unavailable";
  } | null;
  preferredHotelCategory: string | null;
  roomsRequested: number | null;
  extraBedsRequested: number;
  addons: Array<{
    addonId: number;
    name: string;
    pricePaise: number;
    pricingType: "fixed" | "per_person";
    quantity: number;
  }>;
  entryFeeEstimatePaise: number | null;
  seasonalRules: PricingRuleInput[];
  timings: { dbLoadMs: number };
}

export function computeCustomItineraryPricing(
  input: CustomPricingCalculationInput,
): CustomPricingResult {
  const engineStartedAt = performance.now();
  const days = input.feasibility.recommendedDays;
  const nights = input.feasibility.overnightNights;
  const totalPax = Math.max(
    1,
    input.adults + input.children + input.seniorCitizens,
  );

  const lineItems: CustomPriceLineItem[] = [];
  const pendingCharges: CustomPendingChargeItem[] = [];
  const pricingWarnings: string[] = [];
  const inclusions = new Set<string>(
    input.vehicle?.includedChargeLabels ?? [],
  );
  const exclusions = new Set<string>(
    input.vehicle?.excludedChargeLabels ?? [],
  );
  const appliedRuleIdsSet = new Set<number>();

  let vehicleChargePaise: number | null = null;
  let driverAllowancePaise: number | null = null;
  let overnightChargesPaise: number | null = null;
  let seasonalAdjustmentPaise = 0;
  let otherConfiguredChargesPaise = 0;

  // 1. Vehicle Pricing
  if (!input.vehicle) {
    pendingCharges.push({
      key: "vehicle",
      label: "Vehicle & Driver Charges",
      reason: "Select a vehicle or request a custom quotation.",
    });
  } else {
    const v = input.vehicle;
    let baseVehicleTotal: number | null = null;

    if (v.pricingModel === "fixed_package") {
      if (days === 1) {
        baseVehicleTotal = v.basePricePaise;
        lineItems.push({
          key: "vehicle_base",
          label: `${v.name} (Fixed 1-Day Package)`,
          amountPaise: baseVehicleTotal,
          status: "configured",
          notes: null,
        });
      } else {
        // Never multiply a fixed 1-day package rate across multiple days!
        pendingCharges.push({
          key: "vehicle_multiday",
          label: `${v.name} (${days}-Day Multi-Day Rate)`,
          reason:
            "Fixed 1-day package pricing does not apply to multi-day itineraries; agency quotation required.",
        });
        lineItems.push({
          key: "vehicle_base",
          label: `${v.name} (${days} Days)`,
          amountPaise: null,
          status: "pending",
          notes: "Multi-day rate pending agency quotation.",
        });
      }
    } else if (v.pricingModel === "per_day") {
      const rawPerDayTotal = v.basePricePaise * days;
      baseVehicleTotal = Math.max(v.minimumChargePaise, rawPerDayTotal);
      lineItems.push({
        key: "vehicle_base",
        label: `${v.name} (${days} day(s) × per-day rate)`,
        amountPaise: baseVehicleTotal,
        status: "configured",
        notes:
          baseVehicleTotal > rawPerDayTotal
            ? "Minimum vehicle charge applied."
            : null,
      });

      if (v.seasonalPricingApplicable && input.seasonalRules.length > 0) {
        // Evaluate each service date independently
        for (let d = 0; d < days; d++) {
          const serviceDate = addDaysIso(input.travelDate, d);
          const dayAdj = evaluateSingleDateSeasonalAdjustment({
            baseAmountPaise: v.basePricePaise,
            serviceDate,
            vehicleId: v.vehicleId,
            rules: input.seasonalRules,
          });
          seasonalAdjustmentPaise += dayAdj.adjustmentPaise;
          for (const id of dayAdj.appliedRuleIds) {
            appliedRuleIdsSet.add(id);
          }
        }
      }
    } else if (v.pricingModel === "fixed_duration") {
      const fixedRate = v.fixedDurationRates?.[String(days)] ?? null;
      if (fixedRate != null) {
        baseVehicleTotal = Math.max(v.minimumChargePaise, fixedRate);
        lineItems.push({
          key: "vehicle_base",
          label: `${v.name} (Fixed ${days}-Day Tariff)`,
          amountPaise: baseVehicleTotal,
          status: "configured",
          notes: null,
        });
        if (v.seasonalPricingApplicable && input.seasonalRules.length > 0) {
          const depAdj = evaluateSingleDateSeasonalAdjustment({
            baseAmountPaise: baseVehicleTotal,
            serviceDate: input.travelDate,
            vehicleId: v.vehicleId,
            rules: input.seasonalRules,
          });
          seasonalAdjustmentPaise += depAdj.adjustmentPaise;
          for (const id of depAdj.appliedRuleIds) {
            appliedRuleIdsSet.add(id);
          }
        }
      } else {
        pendingCharges.push({
          key: "vehicle_fixed_duration",
          label: `${v.name} (${days}-Day Tariff)`,
          reason: `No fixed-duration tariff configured for ${days} day(s); agency quotation required.`,
        });
        lineItems.push({
          key: "vehicle_base",
          label: `${v.name} (${days}-Day Tariff)`,
          amountPaise: null,
          status: "pending",
          notes: "Tariff for this duration is pending quotation.",
        });
      }
    } else if (v.pricingModel === "distance_based") {
      if (input.estimatedRoadDistanceKm == null) {
        baseVehicleTotal = Math.max(v.minimumChargePaise, v.basePricePaise);
        lineItems.push({
          key: "vehicle_base",
          label: `${v.name} (Base Charge)`,
          amountPaise: baseVehicleTotal,
          status: "estimated",
          notes: "Excess-km charges pending verified road distance.",
        });
        pendingCharges.push({
          key: "distance_excess",
          label: "Distance / Excess-Km Charges",
          reason:
            "Verified road distance is unavailable; excess-km charges will be confirmed by our team.",
        });
      } else {
        const extraKm = Math.max(
          0,
          Math.ceil(input.estimatedRoadDistanceKm) - v.includedKm,
        );
        const excessCost = extraKm * v.extraKmRatePaise;
        baseVehicleTotal = Math.max(
          v.minimumChargePaise,
          v.basePricePaise + excessCost,
        );
        lineItems.push({
          key: "vehicle_base",
          label: `${v.name} (Distance-Based, ~${Math.ceil(input.estimatedRoadDistanceKm)} km)`,
          amountPaise: baseVehicleTotal,
          status: input.distanceIsApproximate ? "estimated" : "configured",
          notes: input.distanceIsApproximate
            ? "Includes approximate coordinate-based distance estimate."
            : null,
        });
        if (input.distanceIsApproximate) {
          pricingWarnings.push(
            "Road distance is approximated from coordinates and requires agency verification.",
          );
        }
      }
    }

    vehicleChargePaise = baseVehicleTotal;

    if (seasonalAdjustmentPaise !== 0) {
      lineItems.push({
        key: "seasonal_adjustment",
        label: "Seasonal Rate Adjustment",
        amountPaise: seasonalAdjustmentPaise,
        status: "configured",
        notes: null,
      });
    }

    // Driver allowances & overnight charges
    driverAllowancePaise = v.driverAllowancePaise * days;
    if (driverAllowancePaise > 0) {
      lineItems.push({
        key: "driver_allowance",
        label: `Driver Daily Allowance (${days} day(s))`,
        amountPaise: driverAllowancePaise,
        status: "configured",
        notes: null,
      });
      inclusions.add("Driver daily allowance");
    }

    overnightChargesPaise =
      (v.overnightVehicleChargePaise + v.driverOvernightAllowancePaise) * nights;
    if (nights > 0 && overnightChargesPaise > 0) {
      lineItems.push({
        key: "overnight_charges",
        label: `Overnight Vehicle & Driver Allowance (${nights} night(s))`,
        amountPaise: overnightChargesPaise,
        status: "configured",
        notes: null,
      });
    }

    if (v.parkingChargesPaise > 0) {
      otherConfiguredChargesPaise += v.parkingChargesPaise;
      lineItems.push({
        key: "parking",
        label: "Estimated Parking Charges",
        amountPaise: v.parkingChargesPaise,
        status: "estimated",
        notes: null,
      });
    }
    if (v.tollChargesPaise > 0) {
      otherConfiguredChargesPaise += v.tollChargesPaise;
      lineItems.push({
        key: "toll",
        label: "Estimated Toll Charges",
        amountPaise: v.tollChargesPaise,
        status: "estimated",
        notes: null,
      });
    }
    if (v.additionalChargesPaise > 0) {
      otherConfiguredChargesPaise += v.additionalChargesPaise;
      lineItems.push({
        key: "additional",
        label: "Configured Operational Charges",
        amountPaise: v.additionalChargesPaise,
        status: "configured",
        notes: null,
      });
    }
  }

  // 2. Accommodation Pricing
  let accommodationChargePaise: number | null = 0;
  if (nights === 0 || input.accommodationArrangement === "not_required") {
    accommodationChargePaise = 0;
  } else if (input.accommodationArrangement === "customer_arranged") {
    accommodationChargePaise = 0;
    exclusions.add("Overnight hotel accommodation (arranged by customer)");
    lineItems.push({
      key: "accommodation",
      label: `Accommodation (${nights} night(s) — Customer Arranged)`,
      amountPaise: 0,
      status: "excluded",
      notes: "Customer arranges own stay; agency confirms transfer zone.",
    });
  } else {
    // agency_arranged
    const rooms = Math.max(1, input.roomsRequested ?? 1);
    if (
      input.preferredHotel &&
      input.preferredHotel.pricingAvailabilityStatus === "configured" &&
      input.preferredHotel.perRoomPerNightPaise != null
    ) {
      const h = input.preferredHotel;
      const roomCost = h.perRoomPerNightPaise! * rooms * nights;
      const extraBedCost =
        (input.extraBedsRequested > 0 && h.extraBedChargePaise != null
          ? input.extraBedsRequested * h.extraBedChargePaise * nights
          : 0);
      const mealCost =
        h.mealPlanChargePerPersonPaise != null
          ? h.mealPlanChargePerPersonPaise * totalPax * nights
          : 0;
      accommodationChargePaise = roomCost + extraBedCost + mealCost;
      lineItems.push({
        key: "accommodation",
        label: `Hotel: ${h.name} (${rooms} room(s) × ${nights} night(s))`,
        amountPaise: accommodationChargePaise,
        status: "configured",
        notes: h.mealPlan ? `Meal plan: ${h.mealPlan.replace("_", " ")}` : null,
      });
      inclusions.add(`Hotel stay (${rooms} room(s), ${nights} night(s))`);
    } else {
      accommodationChargePaise = null;
      const catLabel = input.preferredHotelCategory || "Preferred Category";
      pendingCharges.push({
        key: "accommodation",
        label: `Accommodation (${catLabel}, ${rooms} room(s) × ${nights} night(s))`,
        reason:
          "Hotel room tariff is pending agency availability & rate confirmation.",
      });
      lineItems.push({
        key: "accommodation",
        label: `Accommodation (${catLabel}, ${nights} night(s))`,
        amountPaise: null,
        status: "pending",
        notes: "Pending agency quotation.",
      });
    }
  }

  // 3. Add-ons
  let addonsTotalPaise = 0;
  for (const a of input.addons) {
    const cost =
      a.pricingType === "per_person"
        ? a.pricePaise * totalPax * a.quantity
        : a.pricePaise * a.quantity;
    addonsTotalPaise += cost;
    lineItems.push({
      key: `addon_${a.addonId}`,
      label: `${a.name} (×${a.quantity})`,
      amountPaise: cost,
      status: "configured",
      notes: null,
    });
  }

  // 4. Attraction Entry Fees
  if (input.entryFeeEstimatePaise != null && input.entryFeeEstimatePaise > 0) {
    lineItems.push({
      key: "entry_fees",
      label: `Indicative Monument Entry Fees (${totalPax} guest(s))`,
      amountPaise: input.entryFeeEstimatePaise,
      status: "estimated",
      notes: "Subject to monument ticket counters.",
    });
  }

  // 5. Totals & Completeness
  const knownSubtotalPaise = Math.max(
    0,
    (vehicleChargePaise ?? 0) +
      seasonalAdjustmentPaise +
      (driverAllowancePaise ?? 0) +
      (overnightChargesPaise ?? 0) +
      otherConfiguredChargesPaise +
      (accommodationChargePaise ?? 0) +
      addonsTotalPaise +
      (input.entryFeeEstimatePaise ?? 0),
  );

  let pricingCompletenessStatus: PricingCompletenessStatus =
    "complete_indicative";
  let completeIndicativeTotalPaise: number | null = knownSubtotalPaise;
  let statusBannerMessage =
    "Complete indicative estimate — subject to final availability check.";

  if (
    vehicleChargePaise == null ||
    (nights > 0 &&
      input.accommodationArrangement === "agency_arranged" &&
      accommodationChargePaise == null &&
      knownSubtotalPaise === 0)
  ) {
    pricingCompletenessStatus = "quotation_required";
    completeIndicativeTotalPaise = null;
    statusBannerMessage = "Final quotation required.";
  } else if (
    pendingCharges.length > 0 ||
    input.feasibility.agencyVerificationRequired ||
    input.distanceIsApproximate
  ) {
    pricingCompletenessStatus = "partial_estimate";
    completeIndicativeTotalPaise = null;
    statusBannerMessage =
      "Estimated subtotal — additional charges to be confirmed.";
  }

  const perPersonEstimatePaise =
    completeIndicativeTotalPaise != null
      ? Math.round(completeIndicativeTotalPaise / totalPax)
      : null;

  const appliedSeasonalRuleIds = Array.from(appliedRuleIdsSet).sort(
    (a, b) => a - b,
  );

  const pricingCanonical = JSON.stringify({
    v: CUSTOM_PRICING_ENGINE_VERSION,
    itFp: input.feasibility.itineraryFingerprint,
    vid: input.vehicle?.vehicleId ?? null,
    arr: input.accommodationArrangement,
    hid: input.preferredHotel?.hotelId ?? null,
    hcat: input.preferredHotelCategory ?? null,
    rms: input.roomsRequested ?? null,
    eb: input.extraBedsRequested,
    addons: input.addons
      .map((a) => `${a.addonId}:${a.quantity}`)
      .sort(),
    rules: appliedSeasonalRuleIds,
    sub: knownSubtotalPaise,
    tot: completeIndicativeTotalPaise,
    comp: pricingCompletenessStatus,
    pend: pendingCharges.map((p) => p.key).sort(),
  });
  const pricingFingerprint = `ltp4_${createHash("sha256")
    .update(pricingCanonical)
    .digest("hex")
    .slice(0, 24)}`;

  const engineMs = Math.round((performance.now() - engineStartedAt) * 100) / 100;

  return {
    pricingEngineVersion: CUSTOM_PRICING_ENGINE_VERSION,
    currency: "INR",
    itineraryFingerprint: input.feasibility.itineraryFingerprint,
    pricingFingerprint,
    staleItinerary: input.staleItinerary,
    updatedFeasibility: input.staleItinerary ? input.feasibility : null,
    recommendedDays: days,
    overnightNights: nights,
    vehicleId: input.vehicle?.vehicleId ?? null,
    vehicleName: input.vehicle?.name ?? null,
    vehiclePricingModel: input.vehicle?.pricingModel ?? null,
    vehicleChargePaise,
    driverAllowancePaise,
    overnightChargesPaise,
    accommodationChargePaise,
    addonsTotalPaise,
    entryFeeEstimatePaise: input.entryFeeEstimatePaise,
    seasonalAdjustmentPaise,
    otherConfiguredChargesPaise,
    knownSubtotalPaise,
    completeIndicativeTotalPaise,
    perPersonEstimatePaise,
    pricingCompletenessStatus,
    statusBannerMessage,
    lineItems,
    pendingCharges,
    inclusions: Array.from(inclusions),
    exclusions: Array.from(exclusions),
    pricingWarnings,
    appliedSeasonalRuleIds,
    agencyVerificationRequired:
      input.feasibility.agencyVerificationRequired ||
      pendingCharges.length > 0 ||
      input.distanceIsApproximate,
    timings: {
      dbLoadMs: input.timings.dbLoadMs,
      engineMs,
      totalMs:
        Math.round(
          (input.timings.dbLoadMs +
            input.feasibility.timings.engineMs +
            engineMs) *
            100,
        ) / 100,
    },
  };
}
