import { beforeEach, describe, expect, it, vi } from "vitest";
import { Param, SQL } from "drizzle-orm";
import type { TrpcContext } from "../context.js";
import { createLeadInputSchema } from "../../contracts/trip-enquiry.js";

function extractSqlParams(node: unknown, out: unknown[] = []): unknown[] {
  if (!node || typeof node !== "object") return out;
  if (node instanceof Param) {
    out.push(node.value);
    return out;
  }
  if (node instanceof SQL && Array.isArray(node.queryChunks)) {
    for (const chunk of node.queryChunks) {
      extractSqlParams(chunk, out);
    }
  }
  return out;
}

const mockNotifyAdminNewLead = vi.fn();

vi.mock("../lib/notifier.js", () => ({
  notifier: {
    notifyAdminNewLead: (...args: unknown[]) => mockNotifyAdminNewLead(...args),
    notifyAdminNewBooking: vi.fn(),
    notifyAdminLocalTourEnquiry: vi.fn(),
  },
}));

interface StoredLeadRow extends Record<string, unknown> {
  id: number;
  idempotencyKey?: string | null;
  status: string;
}

const storedLeads: StoredLeadRow[] = [];
let nextLeadId = 100;

vi.mock("../queries/connection.js", () => {
  return {
    getDb: () => ({
      select: () => ({
        from: () => ({
          where: (condition: unknown) => ({
            limit: async () => {
              const params = extractSqlParams(condition);
              const match = storedLeads.find(
                (row) => row.idempotencyKey && params.includes(row.idempotencyKey),
              );
              return match ? [match] : [];
            },
          }),
          orderBy: async () => [...storedLeads].reverse(),
        }),
      }),
      insert: () => ({
        values: (data: Record<string, unknown>) => ({
          returning: async () => {
            const key =
              typeof data.idempotencyKey === "string"
                ? data.idempotencyKey
                : null;
            if (
              key &&
              storedLeads.some((row) => row.idempotencyKey === key)
            ) {
              const err = new Error("duplicate key") as Error & { code: string };
              err.code = "23505";
              throw err;
            }
            const id = nextLeadId++;
            const row: StoredLeadRow = {
              id,
              createdAt: new Date(),
              ...data,
              status: typeof data.status === "string" ? data.status : "new",
            };
            storedLeads.push(row);
            return [{ id }];
          },
        }),
      }),
      update: () => ({
        set: (patch: Record<string, unknown>) => ({
          where: async () => {
            if (storedLeads[0]) {
              Object.assign(storedLeads[0], patch);
            }
          },
        }),
      }),
    }),
  };
});

import { leadRouter } from "./lead.js";

function makeContext(overrides?: Partial<TrpcContext>): TrpcContext {
  return {
    req: {} as TrpcContext["req"],
    resHeaders: new Headers(),
    user: undefined,
    ...overrides,
  };
}

function buildValidTripPlannerPayload(overrides: Record<string, unknown> = {}) {
  return {
    enquirySource: "trip_planner" as const,
    idempotencyKey: "enq_test_key_12345678",
    name: "Rohan Kulkarni",
    countryCode: "+91",
    phone: "9876543210",
    email: "Rohan@Example.com",
    departureCity: "Pune",
    destinations: ["Goa", "Gokarna"],
    openToSuggestions: false,
    departureDate: "2027-01-15",
    returnDate: "2027-01-20",
    flexibleDates: false,
    tripDuration: "5–7 days",
    adults: 2,
    children: 1,
    childrenAges: ["7 yrs"],
    seniorCitizens: 1,
    tripType: "Family Trip",
    budget: "₹20,000–₹40,000",
    budgetType: "Per Person",
    transportationPreferences: ["Private Cab", "Flight"],
    accommodationPreference: "4-Star Hotel",
    roomsRequired: 2,
    travelExperiences: ["Relaxation & Leisure", "Family Vacation"],
    mustVisitPlaces: "Dudhsagar Falls",
    dietaryPreference: "Vegetarian",
    specialOccasion: "Anniversary",
    specialOccasionDetails: "5th Wedding Anniversary dinner",
    accessibilityRequirements: "Ground floor room for senior citizen",
    specialRequirements: "Morning flight preferred",
    ...overrides,
  };
}

describe("leadRouter & trip enquiry schema", () => {
  beforeEach(() => {
    storedLeads.length = 0;
    nextLeadId = 100;
    mockNotifyAdminNewLead.mockReset();
    mockNotifyAdminNewLead.mockResolvedValue(undefined);
  });

  it("validates AI Planner backward-compatible payloads", () => {
    const parsed = createLeadInputSchema.safeParse({
      name: "Meera Joshi",
      email: "meera@example.com",
      phone: "+919988776655",
      destination: "Kerala",
      adults: 2,
      children: 0,
      generatedItinerary: { days: [{ day: 1, title: "Arrive Kochi" }] },
      estimatedBudget: "₹45,000",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.enquirySource).toBe("ai_planner");
    }
  });

  it("rejects invalid trip_planner inputs", () => {
    const missingDates = createLeadInputSchema.safeParse(
      buildValidTripPlannerPayload({
        departureDate: null,
        returnDate: null,
        flexibleDates: false,
      }),
    );
    expect(missingDates.success).toBe(false);

    const reversedDates = createLeadInputSchema.safeParse(
      buildValidTripPlannerPayload({
        departureDate: "2027-02-10",
        returnDate: "2027-02-05",
      }),
    );
    expect(reversedDates.success).toBe(false);

    const zeroTravellers = createLeadInputSchema.safeParse(
      buildValidTripPlannerPayload({
        adults: 0,
        children: 0,
        childrenAges: [],
        seniorCitizens: 0,
      }),
    );
    expect(zeroTravellers.success).toBe(false);

    const missingChildAge = createLeadInputSchema.safeParse(
      buildValidTripPlannerPayload({
        children: 2,
        childrenAges: ["5 yrs"],
      }),
    );
    expect(missingChildAge.success).toBe(false);

    const missingOtherTripType = createLeadInputSchema.safeParse(
      buildValidTripPlannerPayload({
        tripType: "Other",
        customTripType: "",
      }),
    );
    expect(missingOtherTripType.success).toBe(false);
  });

  it("accepts flexible dates without exact departure/return dates and open-to-suggestions without destinations", () => {
    const parsed = createLeadInputSchema.safeParse(
      buildValidTripPlannerPayload({
        destinations: [],
        openToSuggestions: true,
        flexibleDates: true,
        departureDate: null,
        returnDate: null,
      }),
    );
    expect(parsed.success).toBe(true);
  });

  it("persists a full trip_planner enquiry, normalizes summary fields, and deduplicates idempotencyKey", async () => {
    const caller = leadRouter.createCaller(makeContext());
    const payload = buildValidTripPlannerPayload();

    const first = await caller.create(payload);
    expect(first.id).toBe(100);
    expect(first.deduplicated).toBe(false);
    expect(storedLeads).toHaveLength(1);
    expect(storedLeads[0]).toMatchObject({
      name: "Rohan Kulkarni",
      email: "rohan@example.com",
      countryCode: "+91",
      departureCity: "Pune",
      destination: "Goa, Gokarna",
      destinations: ["Goa", "Gokarna"],
      tripDuration: "6 Days / 5 Nights",
      adults: 2,
      children: 1,
      childrenAges: ["7 yrs"],
      seniorCitizens: 1,
      budgetType: "Per Person",
      accommodationPreference: "4-Star Hotel",
      roomsRequired: 2,
      enquirySource: "trip_planner",
      status: "new",
    });
    expect(mockNotifyAdminNewLead).toHaveBeenCalledTimes(1);

    const second = await caller.create(payload);
    expect(second.id).toBe(100);
    expect(second.deduplicated).toBe(true);
    expect(storedLeads).toHaveLength(1);
    expect(mockNotifyAdminNewLead).toHaveBeenCalledTimes(1);
  });

  it("does not fail enquiry creation if email notification rejects", async () => {
    mockNotifyAdminNewLead.mockRejectedValueOnce(new Error("SMTP down"));
    const caller = leadRouter.createCaller(makeContext());

    const res = await caller.create(
      buildValidTripPlannerPayload({ idempotencyKey: "enq_smtp_safe_999" }),
    );
    expect(res.id).toBe(100);
    expect(storedLeads).toHaveLength(1);
  });

  it("enforces manageLeads authorization on admin list and updateStatus", async () => {
    const unauthorizedCaller = leadRouter.createCaller(
      makeContext({
        user: {
          id: 5,
          unionId: "u5",
          name: "Staff",
          email: "staff@example.com",
          avatar: "",
          role: "admin",
          isMasterAdmin: false,
          permissions: {
            managePackages: true,
            manageBookings: false,
            manageLeads: false,
            manageLocalTours: false,
          },
          createdAt: new Date(),
          updatedAt: new Date(),
          lastSignInAt: new Date(),
        },
      }),
    );

    await expect(unauthorizedCaller.list()).rejects.toThrow("Access Denied");
    await expect(
      unauthorizedCaller.updateStatus({ id: 100, status: "contacted" }),
    ).rejects.toThrow("Access Denied");

    const authorizedCaller = leadRouter.createCaller(
      makeContext({
        user: {
          id: 1,
          unionId: "u1",
          name: "Lead Admin",
          email: "leads@example.com",
          avatar: "",
          role: "admin",
          isMasterAdmin: false,
          permissions: {
            managePackages: false,
            manageBookings: false,
            manageLeads: true,
            manageLocalTours: false,
          },
          createdAt: new Date(),
          updatedAt: new Date(),
          lastSignInAt: new Date(),
        },
      }),
    );

    const list = await authorizedCaller.list();
    expect(Array.isArray(list)).toBe(true);
  });
});
