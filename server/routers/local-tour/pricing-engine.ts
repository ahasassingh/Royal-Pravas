import { TRPCError } from "@trpc/server";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import * as schema from "../../../db/schema.js";
import type {
  LocalTourAddonSnapshot,
  LocalTourHotelSnapshot,
  LocalTourItinerarySnapshot,
  LocalTourItinerarySnapshotDay,
  LocalTourPricingSnapshot,
} from "../../../db/schema.js";
import type { DbClient } from "./errors.js";

export const MULTI_DAY_SEASONAL_POLICY = "pro_rata_trip_days_half_up";
export const MAX_LOCAL_TOUR_SPAN_DAYS = 60;

export interface PricingRuleInput {
  id: number;
  vehicleId: number | null;
  name: string;
  ruleType: "seasonal_override" | "surcharge" | "discount";
  adjustmentMode: "fixed_paise" | "percentage_bps";
  amountPaise: number | null;
  percentageBps: number | null;
  startDate: string;
  endDate: string;
  priority: number;
  isActive: boolean;
}

export interface AddonSelectionInput {
  addonId: number;
  quantity: number;
}

export interface AddonCatalogItem {
  id: number;
  packageId: number;
  name: string;
  pricePaise: number;
  pricingType: "fixed" | "per_person";
  isActive: boolean;
}

export interface PurePriceCalculationInput {
  packageId: number;
  packageTitle: string;
  packageSlug: string;
  vehicleId: number;
  vehicleName: string;
  vehicleCategory: string;
  basePricePaise: number;
  includedKm: number;
  extraKmRatePaise: number;
  driverAllowancePaise: number;
  additionalChargesPaise: number;
  pricingNotes?: string | null;
  travelDate: string;
  returnDate: string;
  adults: number;
  children: number;
  pickupLocation?: string | null;
  seasonalRules: PricingRuleInput[];
  addonsCatalog: AddonCatalogItem[];
  selectedAddons: AddonSelectionInput[];
  now?: Date;
}

export interface PurePriceCalculationResult {
  tripDays: number;
  passengerCount: number;
  basePricePaise: number;
  overridePricePaise: number | null;
  seasonalAdjustmentPaise: number;
  surchargePaise: number;
  discountPaise: number;
  adjustedVehiclePaise: number;
  driverAllowancePaise: number;
  additionalChargesPaise: number;
  addons: LocalTourAddonSnapshot[];
  addonsTotalPaise: number;
  totalQuotedPaise: number;
  appliedPricingRuleIds: number[];
  currency: "INR";
  multiDayPolicy: string;
  pricingSnapshot: LocalTourPricingSnapshot;
}

/**
 * Deterministic half-up integer division for positive BigInts.
 */
export function roundHalfUpDiv(numerator: bigint, denominator: bigint): number {
  if (denominator <= 0n) {
    throw new Error("Denominator must be positive.");
  }
  if (numerator <= 0n) return 0;
  return Number((numerator + denominator / 2n) / denominator);
}

/**
 * Deterministic half-up percentage basis-points calculation (10000 bps = 100%).
 */
export function roundHalfUpBps(
  amountPaise: number,
  percentageBps: number,
): number {
  if (amountPaise <= 0 || percentageBps <= 0) return 0;
  return roundHalfUpDiv(BigInt(amountPaise) * BigInt(percentageBps), 10000n);
}

export function enumerateIsoDatesInclusive(
  startDate: string,
  endDate: string,
): string[] {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Invalid travel date range.",
    });
  }
  if (end < start) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Return date cannot be earlier than travel date.",
    });
  }

  const dates: string[] = [];
  const cursor = new Date(start.getTime());
  while (cursor <= end) {
    dates.push(cursor.toISOString().slice(0, 10));
    if (dates.length > MAX_LOCAL_TOUR_SPAN_DAYS) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Local tour trip span cannot exceed ${MAX_LOCAL_TOUR_SPAN_DAYS} days.`,
      });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export function addDaysIsoDate(isoDate: string, daysToAdd: number): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + daysToAdd);
  return d.toISOString().slice(0, 10);
}

export function todayUtcIsoDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function sortRulesByPrecedence(rules: PricingRuleInput[]): PricingRuleInput[] {
  return [...rules].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.id - a.id;
  });
}

function selectScopeWinnersForDay(
  matchingForType: PricingRuleInput[],
  vehicleId: number,
): PricingRuleInput[] {
  if (matchingForType.length === 0) return [];
  const vehicleSpecific = matchingForType.filter(
    (r) => r.vehicleId === vehicleId,
  );
  if (vehicleSpecific.length > 0) {
    return sortRulesByPrecedence(vehicleSpecific);
  }
  const packageWide = matchingForType.filter((r) => r.vehicleId === null);
  return sortRulesByPrecedence(packageWide);
}

function evaluateRuleAmountPaise(
  rule: PricingRuleInput,
  referencePaise: number,
): number {
  if (rule.adjustmentMode === "fixed_paise") {
    return Math.max(0, rule.amountPaise ?? 0);
  }
  return Math.max(0, roundHalfUpBps(referencePaise, rule.percentageBps ?? 0));
}

/**
 * Pure server-side pricing calculation for Local Tours.
 *
 * Precedence per trip day `d`:
 * 1. Within each rule type (`seasonal_override`, `surcharge`, `discount`), vehicle-specific rules
 *    take precedence over package-wide rules (never unintentionally stacking both scopes).
 * 2. Within the winning scope, rules sort by `priority DESC, id DESC`.
 * 3. At most 1 `seasonal_override` replaces `basePricePaise`.
 * 4. Surcharges add onto the post-override vehicle base.
 * 5. Discounts subtract from the post-surcharge subtotal, clamped at 0.
 * 6. Multi-day trips spanning multiple dates blend each calendar day's net rate pro-rata with
 *    half-up integer rounding (`roundHalfUpDiv`).
 */
export function calculateLocalTourPrice(
  input: PurePriceCalculationInput,
): PurePriceCalculationResult {
  const passengerCount = input.adults + input.children;
  if (input.adults < 1 || input.children < 0 || passengerCount < 1) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Passenger count must include at least 1 adult.",
    });
  }

  const tripDates = enumerateIsoDatesInclusive(
    input.travelDate,
    input.returnDate,
  );
  const tripDays = tripDates.length;

  const appliedRuleIdsSet = new Set<number>();
  let sumPostOverridePaise = 0n;
  let sumSurchargePaise = 0n;
  let sumDiscountPaise = 0n;
  let anyOverrideApplied = false;

  for (const dayDate of tripDates) {
    const activeOnDate = input.seasonalRules.filter(
      (rule) =>
        rule.isActive &&
        rule.startDate <= dayDate &&
        dayDate <= rule.endDate &&
        (rule.vehicleId === input.vehicleId || rule.vehicleId === null),
    );

    const overrides = selectScopeWinnersForDay(
      activeOnDate.filter((r) => r.ruleType === "seasonal_override"),
      input.vehicleId,
    );
    const surcharges = selectScopeWinnersForDay(
      activeOnDate.filter((r) => r.ruleType === "surcharge"),
      input.vehicleId,
    );
    const discounts = selectScopeWinnersForDay(
      activeOnDate.filter((r) => r.ruleType === "discount"),
      input.vehicleId,
    );

    // At most 1 seasonal override applies per package, vehicle, and travel date
    const winningOverride = overrides[0] ?? null;
    const dayPostOverride = winningOverride
      ? Math.max(0, winningOverride.amountPaise ?? input.basePricePaise)
      : input.basePricePaise;
    if (winningOverride) {
      anyOverrideApplied = true;
      appliedRuleIdsSet.add(winningOverride.id);
    }

    // Apply surcharges after override
    let daySurcharge = 0;
    for (const rule of surcharges) {
      daySurcharge += evaluateRuleAmountPaise(rule, dayPostOverride);
      appliedRuleIdsSet.add(rule.id);
    }

    const dayAfterSurcharges = dayPostOverride + daySurcharge;

    // Apply discounts after surcharges, never going negative
    let rawDayDiscount = 0;
    for (const rule of discounts) {
      rawDayDiscount += evaluateRuleAmountPaise(rule, dayAfterSurcharges);
      appliedRuleIdsSet.add(rule.id);
    }
    const clampedDayDiscount = Math.min(dayAfterSurcharges, rawDayDiscount);

    sumPostOverridePaise += BigInt(dayPostOverride);
    sumSurchargePaise += BigInt(daySurcharge);
    sumDiscountPaise += BigInt(clampedDayDiscount);
  }

  const tripDaysBig = BigInt(tripDays);
  const blendedPostOverridePaise = roundHalfUpDiv(
    sumPostOverridePaise,
    tripDaysBig,
  );
  const overridePricePaise = anyOverrideApplied ? blendedPostOverridePaise : null;
  const seasonalAdjustmentPaise =
    blendedPostOverridePaise - input.basePricePaise;
  const surchargePaise = roundHalfUpDiv(sumSurchargePaise, tripDaysBig);
  const vehicleGrossPaise = blendedPostOverridePaise + surchargePaise;
  const discountPaise = Math.min(
    vehicleGrossPaise,
    roundHalfUpDiv(sumDiscountPaise, tripDaysBig),
  );
  const adjustedVehiclePaise = Math.max(0, vehicleGrossPaise - discountPaise);

  // Add-ons lookup & validation
  const addonById = new Map<number, AddonCatalogItem>();
  for (const addon of input.addonsCatalog) {
    addonById.set(addon.id, addon);
  }

  const aggregatedQuantities = new Map<number, number>();
  for (const sel of input.selectedAddons) {
    if (!Number.isInteger(sel.quantity) || sel.quantity < 1) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Add-on quantity must be a positive integer.",
      });
    }
    const existing = aggregatedQuantities.get(sel.addonId) ?? 0;
    aggregatedQuantities.set(sel.addonId, existing + sel.quantity);
  }

  const addonSnapshots: LocalTourAddonSnapshot[] = [];
  let addonsTotalPaise = 0;

  for (const [addonId, requestedQty] of aggregatedQuantities.entries()) {
    const addon = addonById.get(addonId);
    if (!addon || addon.packageId !== input.packageId || !addon.isActive) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Add-on #${addonId} is invalid or unavailable for this package.`,
      });
    }

    const effectiveQty =
      addon.pricingType === "per_person"
        ? passengerCount * requestedQty
        : requestedQty;
    const totalPaise = Math.max(0, addon.pricePaise * effectiveQty);
    addonsTotalPaise += totalPaise;

    addonSnapshots.push({
      addonId: addon.id,
      name: addon.name,
      pricingType: addon.pricingType,
      unitPricePaise: addon.pricePaise,
      quantity: effectiveQty,
      totalPaise,
    });
  }

  const totalQuotedPaise = Math.max(
    0,
    adjustedVehiclePaise +
      input.driverAllowancePaise +
      input.additionalChargesPaise +
      addonsTotalPaise,
  );

  const appliedPricingRuleIds = [...appliedRuleIdsSet].sort((a, b) => a - b);
  const capturedAt = (input.now ?? new Date()).toISOString();

  const pricingSnapshot: LocalTourPricingSnapshot = {
    packageId: input.packageId,
    packageTitle: input.packageTitle,
    packageSlug: input.packageSlug,
    vehicleId: input.vehicleId,
    vehicleName: input.vehicleName,
    vehicleCategory: input.vehicleCategory,
    travelDate: input.travelDate,
    returnDate: input.returnDate,
    tripDays,
    adults: input.adults,
    children: input.children,
    passengerCount,
    pickupLocation: input.pickupLocation ?? null,
    basePricePaise: input.basePricePaise,
    overridePricePaise,
    includedKm: input.includedKm,
    extraKmRatePaise: input.extraKmRatePaise,
    driverAllowancePaise: input.driverAllowancePaise,
    additionalChargesPaise: input.additionalChargesPaise,
    seasonalAdjustmentPaise,
    surchargePaise,
    discountPaise,
    appliedPricingRuleIds,
    multiDayPolicy: MULTI_DAY_SEASONAL_POLICY,
    pricingNotes: input.pricingNotes ?? null,
    addons: addonSnapshots,
    addonsTotalPaise,
    indicativeTotalPaise: totalQuotedPaise,
    totalQuotedPaise,
    currency: "INR",
    capturedAt,
  };

  return {
    tripDays,
    passengerCount,
    basePricePaise: input.basePricePaise,
    overridePricePaise,
    seasonalAdjustmentPaise,
    surchargePaise,
    discountPaise,
    adjustedVehiclePaise,
    driverAllowancePaise: input.driverAllowancePaise,
    additionalChargesPaise: input.additionalChargesPaise,
    addons: addonSnapshots,
    addonsTotalPaise,
    totalQuotedPaise,
    appliedPricingRuleIds,
    currency: "INR",
    multiDayPolicy: MULTI_DAY_SEASONAL_POLICY,
    pricingSnapshot,
  };
}

export async function buildPackageItinerarySnapshot(
  db: DbClient,
  packageId: number,
): Promise<LocalTourItinerarySnapshot> {
  const [days, hotelRows] = await Promise.all([
    db
      .select({
        id: schema.localTourItineraryDays.id,
        dayNumber: schema.localTourItineraryDays.dayNumber,
        title: schema.localTourItineraryDays.title,
        description: schema.localTourItineraryDays.description,
      })
      .from(schema.localTourItineraryDays)
      .where(eq(schema.localTourItineraryDays.packageId, packageId))
      .orderBy(
        asc(schema.localTourItineraryDays.dayNumber),
        asc(schema.localTourItineraryDays.id),
      ),
    db
      .select({
        hotelId: schema.localTourHotels.id,
        hotelName: schema.localTourHotels.name,
        location: schema.localTourHotels.location,
        address: schema.localTourHotels.address,
        hotelCategory: schema.localTourHotels.hotelCategory,
        itineraryDayId: schema.localTourPackageHotels.itineraryDayId,
        roomInformation: schema.localTourPackageHotels.roomInformation,
        checkInTime: schema.localTourPackageHotels.checkInTime,
        checkOutTime: schema.localTourPackageHotels.checkOutTime,
        notes: schema.localTourPackageHotels.notes,
        displayOrder: schema.localTourPackageHotels.displayOrder,
      })
      .from(schema.localTourPackageHotels)
      .innerJoin(
        schema.localTourHotels,
        eq(schema.localTourPackageHotels.hotelId, schema.localTourHotels.id),
      )
      .where(
        and(
          eq(schema.localTourPackageHotels.packageId, packageId),
          eq(schema.localTourHotels.isActive, true),
        ),
      )
      .orderBy(
        asc(schema.localTourPackageHotels.displayOrder),
        asc(schema.localTourPackageHotels.id),
      ),
  ]);

  const dayIds = days.map((d) => d.id);
  const dayNumberById = new Map(days.map((d) => [d.id, d.dayNumber]));

  const itemRows =
    dayIds.length > 0
      ? await db
          .select()
          .from(schema.localTourItineraryItems)
          .where(inArray(schema.localTourItineraryItems.itineraryDayId, dayIds))
          .orderBy(
            asc(schema.localTourItineraryItems.displayOrder),
            asc(schema.localTourItineraryItems.id),
          )
      : [];

  const hotelSnapshots: LocalTourHotelSnapshot[] = hotelRows.map((h) => ({
    hotelId: h.hotelId,
    hotelName: h.hotelName,
    location: h.location,
    address: h.address,
    hotelCategory: h.hotelCategory,
    itineraryDayId: h.itineraryDayId,
    dayNumber: h.itineraryDayId
      ? (dayNumberById.get(h.itineraryDayId) ?? null)
      : null,
    roomInformation: h.roomInformation,
    checkInTime: h.checkInTime,
    checkOutTime: h.checkOutTime,
    notes: h.notes,
    displayOrder: h.displayOrder,
  }));

  const snapshotDays: LocalTourItinerarySnapshotDay[] = days.map((day) => ({
    dayNumber: day.dayNumber,
    title: day.title,
    description: day.description,
    items: itemRows
      .filter((item) => item.itineraryDayId === day.id)
      .map((item) => ({
        title: item.title,
        description: item.description,
        location: item.location,
        arrivalTime: item.arrivalTime,
        departureTime: item.departureTime,
        activityType: item.activityType,
        displayOrder: item.displayOrder,
      })),
    hotels: hotelSnapshots.filter((h) => h.itineraryDayId === day.id),
  }));

  return {
    days: snapshotDays,
    hotels: hotelSnapshots,
  };
}

export interface ComputeAuthoritativeQuoteInput {
  packageId: number;
  vehicleId: number;
  travelDate: string;
  returnDate?: string | null;
  adults: number;
  children: number;
  pickupLocation?: string | null;
  selectedAddons: AddonSelectionInput[];
  allowPastDates?: boolean;
  now?: Date;
}

export async function computeAuthoritativePackageQuote(
  db: DbClient,
  input: ComputeAuthoritativeQuoteInput,
) {
  const pkgRows = await db
    .select()
    .from(schema.localTourPackages)
    .where(
      and(
        eq(schema.localTourPackages.id, input.packageId),
        eq(schema.localTourPackages.isActive, true),
      ),
    )
    .limit(1);
  const pkg = pkgRows[0];
  if (!pkg) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Selected local tour package was not found or is not published.",
    });
  }

  const effectiveReturnDate =
    input.returnDate && input.returnDate.trim()
      ? input.returnDate.trim()
      : addDaysIsoDate(input.travelDate, Math.max(0, pkg.durationDays - 1));

  const today = todayUtcIsoDate(input.now);
  if (!input.allowPastDates && input.travelDate < today) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Travel start date cannot be in the past.",
    });
  }

  const vehicleRows = await db
    .select({
      vehicle: schema.localTourVehicles,
      pricing: schema.localTourVehiclePricing,
    })
    .from(schema.localTourVehiclePricing)
    .innerJoin(
      schema.localTourVehicles,
      eq(schema.localTourVehiclePricing.vehicleId, schema.localTourVehicles.id),
    )
    .where(
      and(
        eq(schema.localTourVehiclePricing.packageId, pkg.id),
        eq(schema.localTourVehiclePricing.vehicleId, input.vehicleId),
        eq(schema.localTourVehiclePricing.isActive, true),
        eq(schema.localTourVehicles.isActive, true),
      ),
    )
    .limit(1);

  const vehicleMatch = vehicleRows[0];
  if (!vehicleMatch) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Selected vehicle is inactive or not configured for this tour package.",
    });
  }

  const totalPassengers = input.adults + input.children;
  if (totalPassengers > vehicleMatch.vehicle.passengerCapacity) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Passenger count (${totalPassengers}) exceeds ${vehicleMatch.vehicle.name}'s capacity of ${vehicleMatch.vehicle.passengerCapacity}.`,
    });
  }

  const [seasonalRules, addonsCatalog] = await Promise.all([
    db
      .select()
      .from(schema.localTourSeasonalPricing)
      .where(
        and(
          eq(schema.localTourSeasonalPricing.packageId, pkg.id),
          eq(schema.localTourSeasonalPricing.isActive, true),
          lte(schema.localTourSeasonalPricing.startDate, effectiveReturnDate),
          gte(schema.localTourSeasonalPricing.endDate, input.travelDate),
        ),
      ),
    db
      .select()
      .from(schema.localTourAddons)
      .where(eq(schema.localTourAddons.packageId, pkg.id)),
  ]);

  const calculation = calculateLocalTourPrice({
    packageId: pkg.id,
    packageTitle: pkg.title,
    packageSlug: pkg.slug,
    vehicleId: vehicleMatch.vehicle.id,
    vehicleName: vehicleMatch.vehicle.name,
    vehicleCategory: vehicleMatch.vehicle.category,
    basePricePaise: vehicleMatch.pricing.basePricePaise,
    includedKm: vehicleMatch.pricing.includedKm,
    extraKmRatePaise: vehicleMatch.pricing.extraKmRatePaise,
    driverAllowancePaise: vehicleMatch.pricing.driverAllowancePaise,
    additionalChargesPaise: vehicleMatch.pricing.additionalChargesPaise,
    pricingNotes: vehicleMatch.pricing.pricingNotes,
    travelDate: input.travelDate,
    returnDate: effectiveReturnDate,
    adults: input.adults,
    children: input.children,
    pickupLocation: input.pickupLocation ?? null,
    seasonalRules: seasonalRules.map((r) => ({
      id: r.id,
      vehicleId: r.vehicleId,
      name: r.name,
      ruleType: r.ruleType,
      adjustmentMode: r.adjustmentMode,
      amountPaise: r.amountPaise,
      percentageBps: r.percentageBps,
      startDate: r.startDate,
      endDate: r.endDate,
      priority: r.priority,
      isActive: r.isActive,
    })),
    addonsCatalog: addonsCatalog.map((a) => ({
      id: a.id,
      packageId: a.packageId,
      name: a.name,
      pricePaise: a.pricePaise,
      pricingType: a.pricingType,
      isActive: a.isActive,
    })),
    selectedAddons: input.selectedAddons,
    now: input.now,
  });

  return {
    pkg,
    vehicle: vehicleMatch.vehicle,
    pricing: vehicleMatch.pricing,
    returnDate: effectiveReturnDate,
    calculation,
  };
}
