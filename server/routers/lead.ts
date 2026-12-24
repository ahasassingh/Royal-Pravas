import { z } from "zod";
import { eq, desc } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { createRouter, publicQuery, adminQuery } from "../middleware.js";
import { getDb } from "../queries/connection.js";
import { notifier } from "../lib/notifier.js";
import { checkPublicRateLimit } from "../lib/public-rate-limit.js";
import { TRPCError } from "@trpc/server";
import {
  createLeadInputSchema,
  calculateTripDurationFromDates,
  computeDestinationSummary,
  computeTravelDatesSummary,
  sanitizeMultilineText,
  sanitizeText,
  LEAD_STATUSES,
  type CreateLeadInput,
} from "../../contracts/trip-enquiry.js";

function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const candidate = err as { code?: unknown; cause?: { code?: unknown } };
  return candidate.code === "23505" || candidate.cause?.code === "23505";
}

function buildLeadInsertValues(input: CreateLeadInput): schema.InsertLead {
  const cleanDestinations = (input.destinations ?? [])
    .map((d) => sanitizeText(d))
    .filter(Boolean);
  const openToSuggestions = Boolean(input.openToSuggestions);

  const destinationSummary =
    sanitizeText(input.destination) ||
    computeDestinationSummary(cleanDestinations, openToSuggestions) ||
    "Open to destination suggestions";

  const departureDate = input.departureDate ? sanitizeText(input.departureDate) : null;
  const returnDate = input.returnDate ? sanitizeText(input.returnDate) : null;
  const flexibleDates = Boolean(input.flexibleDates);
  const calculatedDuration = calculateTripDurationFromDates(
    departureDate,
    returnDate,
  );
  const tripDuration =
    calculatedDuration || sanitizeText(input.tripDuration) || null;

  const travelDatesSummary =
    sanitizeText(input.travelDates) ||
    computeTravelDatesSummary({
      departureDate,
      returnDate,
      flexibleDates,
      tripDuration,
    });

  const cleanChildrenAges =
    input.children > 0
      ? (input.childrenAges ?? []).map((a) => sanitizeText(a)).filter(Boolean)
      : [];

  const cleanTransport = (input.transportationPreferences ?? [])
    .map((t) => sanitizeText(t))
    .filter(Boolean);

  const cleanExperiences = (input.travelExperiences ?? [])
    .map((e) => sanitizeText(e))
    .filter(Boolean);

  const budgetValue = sanitizeText(input.budget) || null;
  const budgetTypeValue = sanitizeText(input.budgetType) || null;

  return {
    name: sanitizeText(input.name),
    countryCode: sanitizeText(input.countryCode) || "+91",
    phone: sanitizeText(input.phone),
    email: sanitizeText(input.email).toLowerCase(),
    destination: destinationSummary.slice(0, 255),
    destinations: cleanDestinations.length > 0 ? cleanDestinations : null,
    openToSuggestions,
    departureCity: sanitizeText(input.departureCity) || null,
    travelDates: travelDatesSummary.slice(0, 255),
    departureDate,
    returnDate,
    flexibleDates,
    tripDuration,
    adults: input.adults,
    children: input.children,
    childrenAges: cleanChildrenAges.length > 0 ? cleanChildrenAges : null,
    seniorCitizens: input.seniorCitizens ?? 0,
    budget: budgetValue,
    budgetType: budgetTypeValue,
    travelStyle: sanitizeText(input.travelStyle) || null,
    tripPurpose: sanitizeText(input.tripPurpose) || null,
    tripType: sanitizeText(input.tripType) || null,
    customTripType:
      input.tripType === "Other"
        ? sanitizeText(input.customTripType) || null
        : null,
    transportationPreferences:
      cleanTransport.length > 0 ? cleanTransport : null,
    accommodationPreference: sanitizeText(input.accommodationPreference) || null,
    roomsRequired: input.roomsRequired ?? null,
    travelExperiences: cleanExperiences.length > 0 ? cleanExperiences : null,
    mustVisitPlaces: sanitizeMultilineText(input.mustVisitPlaces) || null,
    dietaryPreference: sanitizeText(input.dietaryPreference) || null,
    specialOccasion: sanitizeText(input.specialOccasion) || null,
    specialOccasionDetails:
      input.specialOccasion && input.specialOccasion !== "None"
        ? sanitizeMultilineText(input.specialOccasionDetails) || null
        : null,
    accessibilityRequirements:
      sanitizeMultilineText(input.accessibilityRequirements) || null,
    specialRequirements: sanitizeMultilineText(input.specialRequirements) || null,
    generatedItinerary: input.generatedItinerary ?? null,
    estimatedBudget: sanitizeText(input.estimatedBudget) || null,
    enquirySource: input.enquirySource ?? "ai_planner",
    idempotencyKey: sanitizeText(input.idempotencyKey) || null,
    status: "new",
  };
}

export const leadRouter = createRouter({
  create: publicQuery
    .input(createLeadInputSchema)
    .mutation(async ({ input }) => {
      const db = getDb();
      const idempotencyKey = sanitizeText(input.idempotencyKey);

      if (idempotencyKey) {
        const existing = await db
          .select({ id: schema.leads.id })
          .from(schema.leads)
          .where(eq(schema.leads.idempotencyKey, idempotencyKey))
          .limit(1);
        if (existing[0]) {
          return { id: existing[0].id, deduplicated: true };
        }
      }

      const insertData = buildLeadInsertValues(input);
      let createdId: number;

      try {
        const result = await db
          .insert(schema.leads)
          .values(insertData)
          .returning({ id: schema.leads.id });
        createdId = result[0]?.id ?? 1;
      } catch (err) {
        if (idempotencyKey && isUniqueConstraintError(err)) {
          const existing = await db
            .select({ id: schema.leads.id })
            .from(schema.leads)
            .where(eq(schema.leads.idempotencyKey, idempotencyKey))
            .limit(1);
          if (existing[0]) {
            return { id: existing[0].id, deduplicated: true };
          }
        }
        throw err;
      }

      const adultsCount = insertData.adults ?? 1;
      const childrenCount = insertData.children ?? 0;
      const seniorsCount = insertData.seniorCitizens ?? 0;
      const travellersSummary = [
        `${adultsCount} ${adultsCount === 1 ? "Adult" : "Adults"}`,
        childrenCount > 0
          ? `${childrenCount} ${childrenCount === 1 ? "Child" : "Children"}`
          : null,
        seniorsCount > 0
          ? `${seniorsCount} ${seniorsCount === 1 ? "Senior" : "Seniors"}`
          : null,
      ]
        .filter(Boolean)
        .join(", ");

      const tripTypeDisplay =
        insertData.tripType === "Other" && insertData.customTripType
          ? `Other (${insertData.customTripType})`
          : insertData.tripType;

      const budgetDisplay = insertData.budget
        ? insertData.budgetType
          ? `${insertData.budget} (${insertData.budgetType})`
          : insertData.budget
        : null;

      try {
        await notifier.notifyAdminNewLead({
          name: insertData.name,
          email: insertData.email,
          countryCode: insertData.countryCode,
          phone: insertData.phone,
          departureCity: insertData.departureCity,
          destination: insertData.destination,
          travelDates: insertData.travelDates,
          travellersSummary,
          tripType: tripTypeDisplay,
          budget: budgetDisplay,
          enquirySource: insertData.enquirySource,
        });
      } catch (notifyErr) {
        console.error("Failed to send admin lead notification:", notifyErr);
      }

      return { id: createdId, deduplicated: false };
    }),

  submitQuickEnquiry: publicQuery
    .input(
      z.object({
        name: z.string().trim().min(2, "Please enter your full name.").max(160),
        countryCode: z.string().trim().min(1).max(10).default("+91"),
        phone: z
          .string()
          .trim()
          .regex(/^\d{7,15}$/, "Please enter a valid phone or WhatsApp number."),
        destination: z.string().trim().max(255).optional(),
        idempotencyKey: z.string().trim().max(120).optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const rl = await checkPublicRateLimit({
        namespace: "lt_submit",
        req: ctx.req,
        limit: 15,
      });
      if (!rl.allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `Too many requests. Please wait ${rl.retryAfterSeconds}s and try again.`,
        });
      }

      const db = getDb();
      const idempotencyKey = sanitizeText(input.idempotencyKey);
      if (idempotencyKey) {
        const existing = await db
          .select({ id: schema.leads.id })
          .from(schema.leads)
          .where(eq(schema.leads.idempotencyKey, idempotencyKey))
          .limit(1);
        if (existing[0]) {
          return { id: existing[0].id, deduplicated: true };
        }
      }

      const cleanName = sanitizeText(input.name);
      const cleanCountryCode = sanitizeText(input.countryCode) || "+91";
      const cleanPhone = sanitizeText(input.phone);
      const cleanDestination =
        sanitizeText(input.destination) || "General Trip Enquiry";

      const [created] = await db
        .insert(schema.leads)
        .values({
          name: cleanName,
          countryCode: cleanCountryCode,
          phone: cleanPhone,
          email: "",
          destination: cleanDestination,
          openToSuggestions: !input.destination?.trim(),
          travelDates: null,
          adults: 2,
          children: 0,
          seniorCitizens: 0,
          enquirySource: "quick_enquiry",
          idempotencyKey: idempotencyKey || null,
          status: "new",
        })
        .returning({ id: schema.leads.id });

      try {
        await notifier.notifyAdminNewLead({
          name: cleanName,
          email: "",
          countryCode: cleanCountryCode,
          phone: cleanPhone,
          departureCity: null,
          destination: cleanDestination,
          travelDates: null,
          travellersSummary: "Callback requested",
          tripType: "Quick Callback Enquiry",
          budget: null,
          enquirySource: "quick_enquiry",
        });
      } catch (notifyErr) {
        console.error("Failed to send admin quick enquiry notification:", notifyErr);
      }

      return { id: created?.id ?? 1, deduplicated: false };
    }),

  list: adminQuery.query(async ({ ctx }) => {
    if (!ctx.user?.isMasterAdmin && !ctx.user?.permissions?.manageLeads) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Access Denied: You do not have permission to view leads.",
      });
    }
    const db = getDb();
    return db.select().from(schema.leads).orderBy(desc(schema.leads.createdAt));
  }),

  updateStatus: adminQuery
    .input(
      z.object({
        id: z.number(),
        status: z.enum(LEAD_STATUSES),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user?.isMasterAdmin && !ctx.user?.permissions?.manageLeads) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Access Denied: You do not have permission to manage leads.",
        });
      }
      const db = getDb();
      await db
        .update(schema.leads)
        .set({ status: input.status })
        .where(eq(schema.leads.id, input.id));
      return { success: true };
    }),
});
