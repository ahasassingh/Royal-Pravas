import { z } from "zod";

export const TRIP_PLAN_STATUSES = [
  "draft",
  "planning",
  "itinerary_ready",
  "quotation_ready",
  "quotation_sent",
  "archived",
] as const;

export type TripPlanStatus = (typeof TRIP_PLAN_STATUSES)[number];

export const ITINERARY_ITEM_CATEGORIES = [
  "sightseeing",
  "activity",
  "transportation",
  "accommodation",
  "meal",
  "free_time",
  "other",
] as const;

export type ItineraryItemCategory = (typeof ITINERARY_ITEM_CATEGORIES)[number];

export const TRIP_COST_CATEGORIES = [
  "accommodation",
  "transportation",
  "activities",
  "sightseeing",
  "meals",
  "guide",
  "permits",
  "service_fee",
  "miscellaneous",
] as const;

export type TripCostCategory = (typeof TRIP_COST_CATEGORIES)[number];

export const TRIP_CONTENT_SOURCES = ["manual", "ai_generated"] as const;
export type TripContentSource = (typeof TRIP_CONTENT_SOURCES)[number];

const DECIMAL_STR_RE = /^\d+(?:\.\d{1,2})?$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses a non-negative decimal string (up to 2 decimal places) into an exact
 * BigInt scaled by 100 (minor units), avoiding IEEE-754 floating-point drift.
 */
export function parseDecimalToScaled100(value: string | number): bigint {
  const raw = typeof value === "number" ? value.toFixed(2) : value.trim();
  if (!DECIMAL_STR_RE.test(raw)) {
    throw new Error(`Invalid non-negative decimal value: "${raw}"`);
  }
  const [wholePart, fracPart = ""] = raw.split(".");
  const paddedFrac = (fracPart + "00").slice(0, 2);
  return BigInt(wholePart) * 100n + BigInt(paddedFrac);
}

/**
 * Formats an exact BigInt scaled by 100 into a fixed "0.00" decimal string.
 */
export function formatScaled100ToDecimal(scaled: bigint): string {
  if (scaled < 0n) {
    throw new Error("Negative monetary values are not permitted");
  }
  const whole = scaled / 100n;
  const frac = (scaled % 100n).toString().padStart(2, "0");
  return `${whole.toString()}.${frac}`;
}

/**
 * Computes Quantity * Unit Cost using exact BigInt scaled arithmetic
 * with half-up rounding from scale 4 to scale 2.
 */
export function computeLineTotalDecimal(
  quantity: string | number,
  unitCost: string | number,
): string {
  const qtyScaled = parseDecimalToScaled100(quantity);
  if (qtyScaled <= 0n) {
    throw new Error("Quantity must be greater than zero");
  }
  const unitCostScaled = parseDecimalToScaled100(unitCost);
  const productScaled4 = qtyScaled * unitCostScaled;
  const roundedScaled2 = (productScaled4 + 50n) / 100n;
  return formatScaled100ToDecimal(roundedScaled2);
}

export function sumDecimalStrings(values: Array<string | number>): string {
  let total = 0n;
  for (const val of values) {
    total += parseDecimalToScaled100(val);
  }
  return formatScaled100ToDecimal(total);
}

export function formatCurrencyAmount(
  amountStr: string,
  currency = "INR",
): string {
  const num = Number(amountStr);
  if (!Number.isFinite(num)) return `${currency} ${amountStr}`;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency || "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export interface CostItemForSummary {
  category: string;
  totalCost: string;
  currency: string;
}

export interface CategoryCostBreakdown {
  category: string;
  itemCount: number;
  totalCost: string;
}

export interface TripCostSummary {
  currency: string;
  itemCount: number;
  totalCost: string;
  byCategory: CategoryCostBreakdown[];
}

export function aggregateTripCostSummary(
  items: CostItemForSummary[],
  defaultCurrency = "INR",
): TripCostSummary {
  const categoryTotals = new Map<string, { count: number; total: bigint }>();
  let grandTotal = 0n;

  for (const item of items) {
    const scaled = parseDecimalToScaled100(item.totalCost);
    grandTotal += scaled;
    const prev = categoryTotals.get(item.category) ?? { count: 0, total: 0n };
    categoryTotals.set(item.category, {
      count: prev.count + 1,
      total: prev.total + scaled,
    });
  }

  const byCategory: CategoryCostBreakdown[] = TRIP_COST_CATEGORIES.filter((cat) =>
    categoryTotals.has(cat),
  ).map((cat) => {
    const entry = categoryTotals.get(cat)!;
    return {
      category: cat,
      itemCount: entry.count,
      totalCost: formatScaled100ToDecimal(entry.total),
    };
  });

  // Preserve any custom/unlisted category cleanly
  for (const [cat, entry] of categoryTotals.entries()) {
    if (!TRIP_COST_CATEGORIES.includes(cat as TripCostCategory)) {
      byCategory.push({
        category: cat,
        itemCount: entry.count,
        totalCost: formatScaled100ToDecimal(entry.total),
      });
    }
  }

  return {
    currency: items[0]?.currency || defaultCurrency,
    itemCount: items.length,
    totalCost: formatScaled100ToDecimal(grandTotal),
    byCategory,
  };
}

export const nonNegativeDecimalSchema = z
  .union([z.string(), z.number()])
  .transform((val) => (typeof val === "number" ? val.toFixed(2) : val.trim()))
  .refine((val) => DECIMAL_STR_RE.test(val), {
    message: "Must be a valid non-negative decimal with up to 2 decimal places",
  })
  .transform((val) => formatScaled100ToDecimal(parseDecimalToScaled100(val)));

export const positiveDecimalSchema = nonNegativeDecimalSchema.refine(
  (val) => parseDecimalToScaled100(val) > 0n,
  { message: "Value must be greater than zero" },
);

export const currencyCodeSchema = z
  .string()
  .trim()
  .min(3)
  .max(10)
  .transform((s) => s.toUpperCase());

export const createTripPlanFromLeadSchema = z.object({
  leadId: z.number().int().positive(),
  title: z.string().trim().min(1).max(255).optional(),
  currency: currencyCodeSchema.optional().default("INR"),
  internalNotes: z.string().trim().max(10000).optional(),
});

export const updateTripPlanSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().trim().min(1).max(255).optional(),
  status: z.enum(TRIP_PLAN_STATUSES).optional(),
  currency: currencyCodeSchema.optional(),
  internalNotes: z.string().trim().max(10000).nullable().optional(),
});

export const listTripPlansSchema = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
  status: z.enum(TRIP_PLAN_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
});

export const createItineraryDaySchema = z.object({
  tripPlanId: z.number().int().positive(),
  dayNumber: z.number().int().positive().optional(),
  date: z
    .string()
    .regex(ISO_DATE_RE, "Date must be in YYYY-MM-DD format")
    .nullable()
    .optional(),
  title: z.string().trim().min(1).max(255),
  summary: z.string().trim().max(5000).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  source: z.enum(TRIP_CONTENT_SOURCES).optional().default("manual"),
});

export const updateItineraryDaySchema = z.object({
  id: z.number().int().positive(),
  dayNumber: z.number().int().positive().optional(),
  date: z
    .string()
    .regex(ISO_DATE_RE, "Date must be in YYYY-MM-DD format")
    .nullable()
    .optional(),
  title: z.string().trim().min(1).max(255).optional(),
  summary: z.string().trim().max(5000).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
});

export const reorderItineraryDaysSchema = z.object({
  tripPlanId: z.number().int().positive(),
  dayIds: z.array(z.number().int().positive()).min(1),
});

export const accommodationDetailsSchema = z
  .object({
    kind: z.literal("accommodation"),
    accommodationType: z.string().trim().max(100).optional(),
    checkInDate: z.string().regex(ISO_DATE_RE).optional().or(z.literal("")),
    checkOutDate: z.string().regex(ISO_DATE_RE).optional().or(z.literal("")),
    roomType: z.string().trim().max(120).optional(),
    rooms: z.number().int().min(1).max(100).optional(),
    guests: z.number().int().min(1).max(500).optional(),
    nights: z.number().int().min(1).max(365).optional(),
    costPerRoomNight: nonNegativeDecimalSchema.optional(),
  })
  .strict();

export const transportationDetailsSchema = z
  .object({
    kind: z.literal("transportation"),
    transportType: z.string().trim().max(100).optional(),
    vehicleName: z.string().trim().max(120).optional(),
    pickupLocation: z.string().trim().max(255).optional(),
    dropLocation: z.string().trim().max(255).optional(),
    travelDate: z.string().regex(ISO_DATE_RE).optional().or(z.literal("")),
    pickupTime: z.string().trim().max(50).optional(),
    vehicleCount: z.number().int().min(1).max(100).optional(),
    estimatedDistanceKm: z.number().min(0).max(50000).optional(),
  })
  .strict();

export const activityDetailsSchema = z
  .object({
    kind: z.literal("activity"),
    estimatedDuration: z.string().trim().max(80).optional(),
  })
  .strict();

export const itineraryItemDetailsSchema = z
  .discriminatedUnion("kind", [
    accommodationDetailsSchema,
    transportationDetailsSchema,
    activityDetailsSchema,
  ])
  .nullable()
  .optional();

/**
 * Strips internal agency-only notes and audit user IDs before any future
 * customer-facing API response, email, or PDF quotation export.
 */
export function sanitizeTripPlanForCustomer<
  TPlan extends {
    id: number;
    title: string;
    status: string;
    currency: string;
    internalNotes?: string | null;
    createdBy?: number | null;
    updatedBy?: number | null;
  },
  TDay extends {
    notes?: string | null;
    items: Array<{ notes?: string | null } & Record<string, unknown>>;
  } & Record<string, unknown>,
>(workspace: { tripPlan: TPlan; days: TDay[] }) {
  const safePlan = { ...workspace.tripPlan };
  delete safePlan.internalNotes;
  delete safePlan.createdBy;
  delete safePlan.updatedBy;

  const safeDays = workspace.days.map((day) => {
    const safeDay = { ...day };
    delete safeDay.notes;
    const safeItems = day.items.map((item) => {
      const safeItem = { ...item };
      delete safeItem.notes;
      return safeItem;
    });
    return { ...safeDay, items: safeItems };
  });
  return { tripPlan: safePlan, days: safeDays };
}

// =============================================================================
// PHASE 2.3: AI ITINERARY GENERATION SCHEMAS & HELPERS
// =============================================================================

export const aiDraftActivitySchema = z
  .object({
    title: z.string().trim().min(1).max(255),
    category: z.enum(ITINERARY_ITEM_CATEGORIES),
    description: z.string().trim().min(1).max(2000),
    location: z.string().trim().max(255).nullable().default(null),
    startTime: z.string().trim().max(50).nullable().default(null),
    endTime: z.string().trim().max(50).nullable().default(null),
    duration: z.string().trim().max(80).nullable().default(null),
    estimatedCost: nonNegativeDecimalSchema.nullable().default(null),
    notes: z.string().trim().max(1500).nullable().default(null),
  })
  .strict();

export const aiDraftDaySchema = z
  .object({
    dayNumber: z.number().int().positive().max(30),
    suggestedDate: z
      .string()
      .regex(ISO_DATE_RE, "suggestedDate must be YYYY-MM-DD")
      .nullable()
      .default(null),
    title: z.string().trim().min(1).max(255),
    summary: z.string().trim().min(1).max(2000),
    estimatedTravelDuration: z.string().trim().max(120).nullable().default(null),
    practicalNotes: z.string().trim().max(2000).nullable().default(null),
    activities: z.array(aiDraftActivitySchema).min(1).max(15),
  })
  .strict();

export const aiDraftPayloadSchema = z
  .object({
    suggestedTitle: z.string().trim().min(1).max(255),
    tripOverview: z.string().trim().min(1).max(4000),
    destinationSequence: z.array(z.string().trim().min(1).max(120)).min(1).max(20),
    totalDays: z.number().int().positive().max(30),
    generalRecommendations: z.array(z.string().trim().min(1).max(500)).max(15),
    days: z.array(aiDraftDaySchema).min(1).max(30),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.days.length !== data.totalDays) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["days"],
        message: `Expected ${data.totalDays} days, received ${data.days.length}.`,
      });
    }
    data.days.forEach((day, idx) => {
      if (day.dayNumber !== idx + 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["days", idx, "dayNumber"],
          message: `Day at index ${idx} must have dayNumber ${idx + 1}.`,
        });
      }
    });
  });

export const generateAiDraftInputSchema = z.object({
  tripPlanId: z.number().int().positive(),
  targetDays: z.number().int().min(1).max(21).optional(),
  additionalInstructions: z.string().trim().max(2000).optional(),
});

export const regenerateAiDayInputSchema = z.object({
  tripPlanId: z.number().int().positive(),
  dayNumber: z.number().int().min(1).max(30),
  additionalInstructions: z.string().trim().max(2000).optional(),
});

export const updateAiDraftInputSchema = z.object({
  tripPlanId: z.number().int().positive(),
  draftPayload: aiDraftPayloadSchema,
});

export const applyAiDraftInputSchema = z.object({
  tripPlanId: z.number().int().positive(),
  replaceExisting: z.boolean().default(false),
  updateTitle: z.boolean().default(false),
});

export function resolveExpectedTripDays(input: {
  departureDate?: string | null;
  returnDate?: string | null;
  tripDuration?: string | null;
  overrideDays?: number;
}): number {
  if (input.overrideDays && input.overrideDays >= 1 && input.overrideDays <= 21) {
    return input.overrideDays;
  }
  if (
    input.departureDate &&
    input.returnDate &&
    ISO_DATE_RE.test(input.departureDate) &&
    ISO_DATE_RE.test(input.returnDate) &&
    input.returnDate >= input.departureDate
  ) {
    const [dy, dm, dd] = input.departureDate.split("-").map(Number);
    const [ry, rm, rd] = input.returnDate.split("-").map(Number);
    const diffDays = Math.round(
      (Date.UTC(ry, rm - 1, rd) - Date.UTC(dy, dm - 1, dd)) /
        (1000 * 60 * 60 * 24),
    );
    return Math.max(1, Math.min(21, diffDays + 1));
  }
  const dur = (input.tripDuration ?? "").toLowerCase();
  if (dur.includes("1–2") || dur.includes("1-2")) return 2;
  if (dur.includes("3–4") || dur.includes("3-4")) return 4;
  if (dur.includes("5–7") || dur.includes("5-7")) return 6;
  if (dur.includes("8–10") || dur.includes("8-10")) return 9;
  if (dur.includes("10+")) return 10;
  const numMatch = dur.match(/(\d+)\s*day/);
  if (numMatch) {
    return Math.max(1, Math.min(21, Number(numMatch[1])));
  }
  return 3;
}

export const createItineraryItemSchema = z.object({
  itineraryDayId: z.number().int().positive(),
  category: z.enum(ITINERARY_ITEM_CATEGORIES).optional().default("sightseeing"),
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().max(5000).nullable().optional(),
  location: z.string().trim().max(255).nullable().optional(),
  startTime: z.string().trim().max(50).nullable().optional(),
  endTime: z.string().trim().max(50).nullable().optional(),
  estimatedCost: nonNegativeDecimalSchema.nullable().optional(),
  currency: currencyCodeSchema.optional().default("INR"),
  displayOrder: z.number().int().min(0).optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  details: itineraryItemDetailsSchema,
  source: z.enum(TRIP_CONTENT_SOURCES).optional().default("manual"),
});

export const updateItineraryItemSchema = z.object({
  id: z.number().int().positive(),
  itineraryDayId: z.number().int().positive().optional(),
  category: z.enum(ITINERARY_ITEM_CATEGORIES).optional(),
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  location: z.string().trim().max(255).nullable().optional(),
  startTime: z.string().trim().max(50).nullable().optional(),
  endTime: z.string().trim().max(50).nullable().optional(),
  estimatedCost: nonNegativeDecimalSchema.nullable().optional(),
  currency: currencyCodeSchema.optional(),
  displayOrder: z.number().int().min(0).optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  details: itineraryItemDetailsSchema,
});

export const reorderItineraryItemsSchema = z.object({
  itineraryDayId: z.number().int().positive(),
  itemIds: z.array(z.number().int().positive()).min(1),
});

export const createTripCostItemSchema = z.object({
  tripPlanId: z.number().int().positive(),
  category: z.enum(TRIP_COST_CATEGORIES).optional().default("miscellaneous"),
  description: z.string().trim().min(1).max(255),
  quantity: positiveDecimalSchema.optional().default("1.00"),
  unit: z.string().trim().min(1).max(50).optional().default("unit"),
  unitCost: nonNegativeDecimalSchema,
  currency: currencyCodeSchema.optional().default("INR"),
  notes: z.string().trim().max(5000).nullable().optional(),
  displayOrder: z.number().int().min(0).optional(),
});

export const updateTripCostItemSchema = z.object({
  id: z.number().int().positive(),
  category: z.enum(TRIP_COST_CATEGORIES).optional(),
  description: z.string().trim().min(1).max(255).optional(),
  quantity: positiveDecimalSchema.optional(),
  unit: z.string().trim().min(1).max(50).optional(),
  unitCost: nonNegativeDecimalSchema.optional(),
  currency: currencyCodeSchema.optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  displayOrder: z.number().int().min(0).optional(),
});
