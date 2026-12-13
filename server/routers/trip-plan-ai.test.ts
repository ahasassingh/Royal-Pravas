import "dotenv/config";
import { afterEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { getDb } from "../queries/connection.js";
import type { TrpcContext } from "../context.js";
import {
  buildFullItineraryPrompt,
  buildSingleDayRegenerationPrompt,
  checkAiRateLimit,
  computeAttemptTimeoutMs,
  computeMaxOutputTokens,
  generateAiItineraryDraft,
  regenerateAiItineraryDay,
  type FetchLike,
} from "../lib/ai-itinerary.js";
import { DEFAULT_GEMINI_MODEL, getGeminiModel } from "../lib/env.js";
import { resolveExpectedTripDays } from "../../contracts/trip-planning.js";
import { tripPlanRouter } from "./trip-plan.js";

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

function makeSampleLead(overrides: Partial<schema.Lead> = {}): schema.Lead {
  return {
    id: 999,
    name: "Private Customer Name",
    countryCode: "+91",
    phone: "9999988888",
    email: "secret.customer@example.com",
    destination: "Goa",
    destinations: ["Goa"],
    openToSuggestions: false,
    departureCity: "Pune",
    travelDates: "2027-02-10 to 2027-02-12",
    departureDate: "2027-02-10",
    returnDate: "2027-02-12",
    flexibleDates: false,
    tripDuration: "3 Days / 2 Nights",
    adults: 2,
    children: 0,
    childrenAges: null,
    seniorCitizens: 0,
    budget: "₹20,000–₹40,000",
    budgetType: "Per Person",
    travelStyle: null,
    tripPurpose: null,
    tripType: "Couple Getaway",
    customTripType: null,
    transportationPreferences: ["Private Cab"],
    accommodationPreference: "4-Star Hotel",
    roomsRequired: 1,
    travelExperiences: ["Relaxation & Leisure"],
    mustVisitPlaces: "Fort Aguada",
    dietaryPreference: "Vegetarian",
    specialOccasion: "Anniversary",
    specialOccasionDetails: "Quiet beach dinner",
    accessibilityRequirements: null,
    specialRequirements: "Avoid crowded nightclubs",
    generatedItinerary: null,
    estimatedBudget: null,
    enquirySource: "trip_planner",
    idempotencyKey: "enq_ai_sample",
    status: "new",
    createdAt: new Date(),
    ...overrides,
  };
}

function makeGeminiOkFetch(jsonBody: unknown): FetchLike {
  return vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify(jsonBody) }],
          },
        },
      ],
    }),
  })) as unknown as FetchLike;
}

const valid3DayAiJson = {
  suggestedTitle: "3-Day Relaxed Goa Anniversary Getaway",
  tripOverview:
    "A balanced 3-day coastal retreat from Pune focusing on heritage forts, quiet South Goa beaches, and vegetarian dining.",
  destinationSequence: ["Pune", "North Goa", "South Goa"],
  totalDays: 3,
  generalRecommendations: [
    "Verify hotel availability manually before confirming.",
    "Carry light cotton clothing and valid photo ID.",
  ],
  days: [
    {
      dayNumber: 1,
      suggestedDate: "2027-02-10",
      title: "Arrival & North Goa Sunset",
      summary: "Arrive in Goa, check in, and enjoy a peaceful fort sunset.",
      estimatedTravelDuration: "~1 hour airport transfer (unverified)",
      practicalNotes: "Keep afternoon light after travel.",
      activities: [
        {
          title: "Private Cab Transfer from Airport",
          category: "transportation",
          description: "Transfer from Mopa Airport to hotel.",
          location: "North Goa",
          startTime: "12:00 PM",
          endTime: "01:00 PM",
          duration: "1 hour",
          estimatedCost: "1500.00",
          notes: "Estimated fare — requires agency verification.",
        },
        {
          title: "Fort Aguada Sunset Walk",
          category: "sightseeing",
          description: "Scenic sea views at Fort Aguada.",
          location: "Sinquerim",
          startTime: "05:00 PM",
          endTime: "06:30 PM",
          duration: "1.5 hours",
          estimatedCost: null,
          notes: null,
        },
      ],
    },
    {
      dayNumber: 2,
      suggestedDate: "2027-02-11",
      title: "Heritage & Quiet Beaches",
      summary: "Explore Old Goa churches and South Goa coastline.",
      estimatedTravelDuration: "~1.5 hours total road transit",
      practicalNotes: "Book anniversary dinner table in advance.",
      activities: [
        {
          title: "Old Goa Heritage Walk",
          category: "sightseeing",
          description: "Visit Basilica of Bom Jesus and Fontainhas.",
          location: "Old Goa",
          startTime: "09:30 AM",
          endTime: "12:00 PM",
          duration: "2.5 hours",
          estimatedCost: null,
          notes: null,
        },
        {
          title: "Vegetarian Anniversary Dinner",
          category: "meal",
          description: "Quiet beachfront vegetarian dinner.",
          location: "South Goa",
          startTime: "07:30 PM",
          endTime: "09:30 PM",
          duration: "2 hours",
          estimatedCost: "3500.00",
          notes: "Estimated meal budget.",
        },
      ],
    },
    {
      dayNumber: 3,
      suggestedDate: "2027-02-12",
      title: "Leisure Morning & Departure",
      summary: "Relaxed breakfast and departure transfer.",
      estimatedTravelDuration: "~1 hour to airport",
      practicalNotes: "Leave 3 hours before flight.",
      activities: [
        {
          title: "Morning Beach Walk & Departure",
          category: "free_time",
          description: "Unwind before check-out and airport drop.",
          location: "Goa",
          startTime: "09:00 AM",
          endTime: "12:00 PM",
          duration: "3 hours",
          estimatedCost: null,
          notes: null,
        },
      ],
    },
  ],
};

describe("Phase 2.3 AI Itinerary Generation Service & Validation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("strips customer PII from prompts and handles incomplete flexible enquiries", () => {
    const lead = makeSampleLead({
      departureDate: null,
      returnDate: null,
      flexibleDates: true,
      tripDuration: null,
      openToSuggestions: true,
      destinations: [],
      destination: "Open to destination suggestions",
    });
    const days = resolveExpectedTripDays({
      departureDate: lead.departureDate,
      returnDate: lead.returnDate,
      tripDuration: lead.tripDuration,
    });
    expect(days).toBe(3);

    const prompt = buildFullItineraryPrompt({
      lead,
      internalNotes: "Client prefers boutique stays",
      expectedDays: days,
      additionalInstructions: "Prefer less crowded places",
    });
    expect(prompt).not.toContain("secret.customer@example.com");
    expect(prompt).not.toContain("9999988888");
    expect(prompt).not.toContain("Private Customer Name");
    expect(prompt).toContain("Prefer less crowded places");
    expect(prompt).toContain("Client prefers boutique stays");
  });

  it("uses gemini-3.8-flash by default, supports GEMINI_MODEL override, and reports unavailable models clearly", async () => {
    const prevModel = process.env.GEMINI_MODEL;
    try {
      delete process.env.GEMINI_MODEL;
      expect(DEFAULT_GEMINI_MODEL).toBe("gemini-3.8-flash");
      expect(getGeminiModel()).toBe("gemini-3.8-flash");

      process.env.GEMINI_MODEL = "   ";
      expect(getGeminiModel()).toBe("gemini-3.8-flash");

      process.env.GEMINI_MODEL = "gemini-3.8-pro";
      expect(getGeminiModel()).toBe("gemini-3.8-pro");

      const okFetch = makeGeminiOkFetch(valid3DayAiJson);
      const res = await generateAiItineraryDraft({
        lead: makeSampleLead(),
        internalNotes: null,
        expectedDays: 3,
        apiKey: "test-key",
        fetchImpl: okFetch,
      });
      expect(res.model).toBe("gemini-3.8-pro");
      expect(
        String((okFetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]),
      ).toContain("models/gemini-3.8-pro:generateContent");

      const notFoundFetch = vi.fn(async () => ({
        ok: false,
        status: 404,
        json: async () => ({}),
      })) as unknown as FetchLike;
      delete process.env.GEMINI_MODEL;
      await expect(
        generateAiItineraryDraft({
          lead: makeSampleLead(),
          internalNotes: null,
          expectedDays: 3,
          apiKey: "test-key",
          fetchImpl: notFoundFetch,
        }),
      ).rejects.toThrow('Gemini model "gemini-3.8-flash" is unavailable');
    } finally {
      if (prevModel === undefined) {
        delete process.env.GEMINI_MODEL;
      } else {
        process.env.GEMINI_MODEL = prevModel;
      }
    }
  });

  it("fails safely when rate-limiter database query errors", async () => {
    const brokenDb = {
      insert: () => {
        throw new Error("DB connection lost");
      },
    } as unknown as ReturnType<typeof getDb>;

    await expect(
      checkAiRateLimit("admin:broken-db-test", { db: brokenDb }),
    ).rejects.toThrow("AI rate limiter unavailable");
  });

  it("generates and validates structured JSON from Gemini", async () => {
    const res = await generateAiItineraryDraft({
      lead: makeSampleLead(),
      internalNotes: null,
      expectedDays: 3,
      apiKey: "test-key",
      fetchImpl: makeGeminiOkFetch(valid3DayAiJson),
    });
    expect(res.draft.totalDays).toBe(3);
    expect(res.draft.days).toHaveLength(3);
    expect(res.draft.days[0]!.activities[0]!.estimatedCost).toBe("1500.00");
  });

  it("rejects invalid JSON, wrong day counts, and negative costs", async () => {
    const badJsonFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "NOT VALID JSON" }] } }],
      }),
    })) as unknown as FetchLike;

    await expect(
      generateAiItineraryDraft({
        lead: makeSampleLead(),
        internalNotes: null,
        expectedDays: 3,
        apiKey: "test-key",
        fetchImpl: badJsonFetch,
      }),
    ).rejects.toThrow("valid JSON");

    // Wrong day count (3-day JSON when 5 days expected)
    await expect(
      generateAiItineraryDraft({
        lead: makeSampleLead(),
        internalNotes: null,
        expectedDays: 5,
        apiKey: "test-key",
        fetchImpl: makeGeminiOkFetch(valid3DayAiJson),
      }),
    ).rejects.toThrow("5");

    // Negative cost
    const negativeCostJson = structuredClone(valid3DayAiJson);
    negativeCostJson.days[0]!.activities[0]!.estimatedCost = "-250.00";
    await expect(
      generateAiItineraryDraft({
        lead: makeSampleLead(),
        internalNotes: null,
        expectedDays: 3,
        apiKey: "test-key",
        fetchImpl: makeGeminiOkFetch(negativeCostJson),
      }),
    ).rejects.toThrow("validation");
  });

  it("handles provider timeouts and rate limits cleanly", async () => {
    const timeoutFetch = vi.fn(async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    }) as unknown as FetchLike;

    await expect(
      generateAiItineraryDraft({
        lead: makeSampleLead(),
        internalNotes: null,
        expectedDays: 3,
        apiKey: "test-key",
        timeoutMs: 1000,
        fetchImpl: timeoutFetch,
      }),
    ).rejects.toThrow("timed out");

    const rateLimitFetch = vi.fn(async () => ({
      ok: false,
      status: 429,
      json: async () => ({}),
    })) as unknown as FetchLike;

    await expect(
      generateAiItineraryDraft({
        lead: makeSampleLead(),
        internalNotes: null,
        expectedDays: 3,
        apiKey: "test-key",
        fetchImpl: rateLimitFetch,
      }),
    ).rejects.toThrow("rate limit");
  });

  it("includes adjacent days in single-day regeneration prompt and validates regenerated day", async () => {
    const prompt = buildSingleDayRegenerationPrompt({
      lead: makeSampleLead(),
      internalNotes: null,
      expectedDays: 3,
      dayNumber: 2,
      previousDay: valid3DayAiJson.days[0]! as unknown as schema.AiItineraryDraftDay,
      currentDay: valid3DayAiJson.days[1]! as unknown as schema.AiItineraryDraftDay,
      nextDay: valid3DayAiJson.days[2]! as unknown as schema.AiItineraryDraftDay,
      additionalInstructions: "Include spice plantation lunch",
    });
    expect(prompt).toContain("Arrival & North Goa Sunset");
    expect(prompt).toContain("Leisure Morning & Departure");
    expect(prompt).toContain("Include spice plantation lunch");

    const regenDay2 = {
      ...valid3DayAiJson.days[1]!,
      title: "Ponda Spice Plantation & Heritage",
    };
    const res = await regenerateAiItineraryDay({
      lead: makeSampleLead(),
      internalNotes: null,
      expectedDays: 3,
      dayNumber: 2,
      previousDay: valid3DayAiJson.days[0]! as unknown as schema.AiItineraryDraftDay,
      currentDay: valid3DayAiJson.days[1]! as unknown as schema.AiItineraryDraftDay,
      nextDay: valid3DayAiJson.days[2]! as unknown as schema.AiItineraryDraftDay,
      apiKey: "test-key",
      fetchImpl: makeGeminiOkFetch(regenDay2),
    });
    expect(res.day.dayNumber).toBe(2);
    expect(res.day.title).toBe("Ponda Spice Plantation & Heritage");
  });

  it("computes dynamic maxOutputTokens, clamps attempt timeout to backend budget, and retries transient 503 errors with backoff", async () => {
    expect(computeMaxOutputTokens(3, "full")).toBe(3150);
    expect(computeMaxOutputTokens(7, "full")).toBe(6550);
    expect(computeMaxOutputTokens(10, "full")).toBe(8192);
    expect(computeMaxOutputTokens(5, "single_day")).toBe(1800);

    expect(computeAttemptTimeoutMs(45_000, 12_000)).toBe(10_500);
    expect(computeAttemptTimeoutMs(45_000, 1_000)).toBe(0);

    // Transient 503 on attempt 1 -> succeeds on attempt 2
    let calls = 0;
    const transientFetch = vi.fn(async () => {
      calls++;
      if (calls === 1) {
        return { ok: false, status: 503, json: async () => ({}) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            { content: { parts: [{ text: JSON.stringify(valid3DayAiJson) }] } },
          ],
        }),
      };
    }) as unknown as FetchLike;

    const res = await generateAiItineraryDraft({
      lead: makeSampleLead(),
      internalNotes: null,
      expectedDays: 3,
      apiKey: "test-key",
      timeoutMs: 10_000,
      executionBudgetMs: 20_000,
      fetchImpl: transientFetch,
    });
    expect(calls).toBe(2);
    expect(res.draft.totalDays).toBe(3);

    // Exhausted budget skips retry after transient error
    const tightBudgetFetch = vi.fn(async () => ({
      ok: false,
      status: 503,
      json: async () => ({}),
    })) as unknown as FetchLike;
    await expect(
      generateAiItineraryDraft({
        lead: makeSampleLead(),
        internalNotes: null,
        expectedDays: 3,
        apiKey: "test-key",
        timeoutMs: 3_000,
        executionBudgetMs: 3_200,
        fetchImpl: tightBudgetFetch,
      }),
    ).rejects.toThrow("HTTP 503");
    expect(tightBudgetFetch).toHaveBeenCalledTimes(1);

    // Large 7-day itinerary validation
    const sevenDayJson = {
      ...valid3DayAiJson,
      totalDays: 7,
      days: Array.from({ length: 7 }, (_, idx) => ({
        ...valid3DayAiJson.days[idx % 3]!,
        dayNumber: idx + 1,
      })),
    };
    const sevenRes = await generateAiItineraryDraft({
      lead: makeSampleLead(),
      internalNotes: null,
      expectedDays: 7,
      apiKey: "test-key",
      fetchImpl: makeGeminiOkFetch(sevenDayJson),
    });
    expect(sevenRes.draft.days).toHaveLength(7);
  });
});

describe.skipIf(!hasDatabaseUrl)(
  "Phase 2.3 PostgreSQL Draft Workflow, Manual Protection & Cost Isolation",
  () => {
    it(
      "persists AI draft across reloads, protects manual itinerary until confirmed, preserves adjacent days, and never auto-inserts into trip_cost_items",
      { timeout: 25000 },
      async () => {
        const db = getDb();
        const [existingUser] = await db
          .select({ id: schema.users.id })
          .from(schema.users)
          .limit(1);

        const [tempLead] = await db
          .insert(schema.leads)
          .values({
            name: "Phase 2.3 Integration Lead",
            countryCode: "+91",
            phone: "9876543210",
            email: "phase23.test@royalpravas.example",
            destination: "Goa",
            destinations: ["Goa"],
            departureCity: "Pune",
            departureDate: "2027-02-10",
            returnDate: "2027-02-12",
            tripDuration: "3 Days / 2 Nights",
            adults: 2,
            children: 0,
            seniorCitizens: 0,
            enquirySource: "trip_planner",
            idempotencyKey: `enq_p23_${Date.now()}`,
            status: "new",
          })
          .returning();

        const adminCtx: TrpcContext = {
          req: {} as Request,
          resHeaders: new Headers(),
          user: {
            id: existingUser?.id ?? 1,
            unionId: "p23-admin",
            name: "Master Admin",
            email: "admin@royalpravas.example",
            avatar: "",
            role: "admin",
            isMasterAdmin: true,
            permissions: {
              managePackages: true,
              manageBookings: true,
              manageLeads: true,
              manageLocalTours: true,
            },
            createdAt: new Date(),
            updatedAt: new Date(),
            lastSignInAt: new Date(),
          },
        };

        const unauthCaller = tripPlanRouter.createCaller({
          req: {} as Request,
          resHeaders: new Headers(),
          user: undefined,
        });
        const adminCaller = tripPlanRouter.createCaller(adminCtx);

        let createdPlanId: number | null = null;

        try {
          await db
            .delete(schema.aiRateLimits)
            .where(eq(schema.aiRateLimits.rateKey, `admin:${adminCtx.user!.id}`));
          const workspace = await adminCaller.createFromLead({
            leadId: tempLead!.id,
          });
          createdPlanId = workspace.tripPlan.id;

          // Authorization check
          await expect(
            unauthCaller.generateAiDraft({ tripPlanId: createdPlanId }),
          ).rejects.toThrow("Authentication required");
          await expect(
            unauthCaller.applyAiDraft({
              tripPlanId: createdPlanId,
              replaceExisting: false,
            }),
          ).rejects.toThrow("Authentication required");

          // Create an existing manual day to test manual itinerary protection
          const manualDay = await adminCaller.createDay({
            tripPlanId: createdPlanId,
            title: "Manual Agency Day 1",
          });

          // Stub global fetch for Gemini REST call inside tRPC procedure
          const prevKey = process.env.GEMINI_API_KEY;
          process.env.GEMINI_API_KEY = "test-key-integration";
          const fetchSpy = vi
            .spyOn(globalThis, "fetch")
            .mockResolvedValue({
              ok: true,
              status: 200,
              json: async () => ({
                candidates: [
                  {
                    content: {
                      parts: [{ text: JSON.stringify(valid3DayAiJson) }],
                    },
                  },
                ],
              }),
            } as unknown as Response);

          try {
            const savedDraft = await adminCaller.generateAiDraft({
              tripPlanId: createdPlanId,
              additionalInstructions: "Keep pace relaxed",
            });
            expect(savedDraft.status).toBe("pending_review");
            expect(savedDraft.draftPayload.totalDays).toBe(3);

            // Reload workspace: pending draft persists, manual day untouched, cost items empty!
            const reloaded = await adminCaller.getById({ id: createdPlanId });
            expect(reloaded.aiDraft?.id).toBe(savedDraft.id);
            expect(reloaded.days).toHaveLength(1);
            expect(reloaded.days[0]!.id).toBe(manualDay.id);
            expect(reloaded.costItems).toHaveLength(0);

            // Regenerate Day 2 only
            const regenDay2Payload = {
              ...valid3DayAiJson.days[1]!,
              title: "Regenerated Day 2 — Spice Farm",
            };
            fetchSpy.mockResolvedValueOnce({
              ok: true,
              status: 200,
              json: async () => ({
                candidates: [
                  {
                    content: {
                      parts: [{ text: JSON.stringify(regenDay2Payload) }],
                    },
                  },
                ],
              }),
            } as unknown as Response);

            const regenRes = await adminCaller.regenerateAiDay({
              tripPlanId: createdPlanId,
              dayNumber: 2,
            });
            expect(regenRes.proposedDay.title).toBe(
              "Regenerated Day 2 — Spice Farm",
            );

            // Accept regenerated Day 2 into persisted draft (Days 1 & 3 preserved)
            const updatedPayload = {
              ...savedDraft.draftPayload,
              days: savedDraft.draftPayload.days.map((d) =>
                d.dayNumber === 2 ? regenRes.proposedDay : d,
              ),
            };
            await adminCaller.updateAiDraft({
              tripPlanId: createdPlanId,
              draftPayload: updatedPayload,
            });

            // Applying without replaceExisting must fail with CONFLICT and protect manualDay
            await expect(
              adminCaller.applyAiDraft({
                tripPlanId: createdPlanId,
                replaceExisting: false,
                updateTitle: false,
              }),
            ).rejects.toThrow("CONFLICT".length > 0 ? "already contains" : "");

            // Apply with explicit confirmation
            const applied = await adminCaller.applyAiDraft({
              tripPlanId: createdPlanId,
              replaceExisting: true,
              updateTitle: true,
            });
            expect(applied.aiDraft).toBeNull();
            expect(applied.days).toHaveLength(3);
            expect(applied.days[0]!.source).toBe("ai_generated");
            expect(applied.days[1]!.title).toBe(
              "Regenerated Day 2 — Spice Farm",
            );
            expect(applied.days[2]!.title).toBe(
              "Leisure Morning & Departure",
            );
            expect(applied.tripPlan.title).toBe(
              "3-Day Relaxed Goa Anniversary Getaway",
            );

            // CRITICAL: AI estimated costs must NEVER auto-insert into trip_cost_items!
            expect(applied.costItems).toHaveLength(0);
            expect(applied.costSummary.totalCost).toBe("0.00");

            // Test discard flow & existing draft preservation after timeout
            const preservedDraft = await adminCaller.generateAiDraft({
              tripPlanId: createdPlanId,
            });
            fetchSpy.mockRejectedValueOnce(
              Object.assign(new Error("Aborted"), { name: "AbortError" }),
            );
            await expect(
              adminCaller.generateAiDraft({ tripPlanId: createdPlanId }),
            ).rejects.toThrow("timed out");
            const afterTimeout = await adminCaller.getById({
              id: createdPlanId,
            });
            expect(afterTimeout.aiDraft?.id).toBe(preservedDraft.id);

            await adminCaller.discardAiDraft({ tripPlanId: createdPlanId });
            const afterDiscard = await adminCaller.getById({
              id: createdPlanId,
            });
            expect(afterDiscard.aiDraft).toBeNull();
            expect(afterDiscard.days).toHaveLength(3);
          } finally {
            fetchSpy.mockRestore();
            if (prevKey === undefined) {
              delete process.env.GEMINI_API_KEY;
            } else {
              process.env.GEMINI_API_KEY = prevKey;
            }
          }
        } finally {
          await db
            .delete(schema.aiRateLimits)
            .where(eq(schema.aiRateLimits.rateKey, `admin:${adminCtx.user!.id}`));
          if (createdPlanId !== null) {
            await db
              .delete(schema.tripPlans)
              .where(eq(schema.tripPlans.id, createdPlanId));
          }
          await db
            .delete(schema.leads)
            .where(eq(schema.leads.id, tempLead!.id));
        }
      },
    );

    it(
      "enforces atomic PostgreSQL rate limits across concurrent requests, isolates admins, and resets after expiry",
      { timeout: 25000 },
      async () => {
        const db = getDb();
        const suffix = Date.now();
        const keyA = `admin:test-a-${suffix}`;
        const keyB = `admin:test-b-${suffix}`;
        const baseNow = Date.now();

        try {
          // 15 concurrent requests for Admin A -> exactly 12 allowed, 3 rejected atomically
          const concurrent = await Promise.allSettled(
            Array.from({ length: 15 }, () =>
              checkAiRateLimit(keyA, { nowMs: baseNow, db }),
            ),
          );
          const fulfilled = concurrent.filter((r) => r.status === "fulfilled");
          const rejected = concurrent.filter((r) => r.status === "rejected");
          expect(fulfilled).toHaveLength(12);
          expect(rejected).toHaveLength(3);
          for (const rej of rejected) {
            expect(String(rej.reason)).toContain("retry in");
          }

          // Admin B has an independent limit
          const resB = await checkAiRateLimit(keyB, { nowMs: baseNow, db });
          expect(resB.remaining).toBe(11);

          // After 61 seconds window expires and Admin A resets cleanly
          const afterExpiry = await checkAiRateLimit(keyA, {
            nowMs: baseNow + 61_000,
            db,
          });
          expect(afterExpiry.remaining).toBe(11);
        } finally {
          await db
            .delete(schema.aiRateLimits)
            .where(eq(schema.aiRateLimits.rateKey, keyA));
          await db
            .delete(schema.aiRateLimits)
            .where(eq(schema.aiRateLimits.rateKey, keyB));
        }
      },
    );
  },
);
