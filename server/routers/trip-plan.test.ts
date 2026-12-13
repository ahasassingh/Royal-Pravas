import "dotenv/config";
import { describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { getDb } from "../queries/connection.js";
import type { TrpcContext } from "../context.js";
import { tripPlanRouter } from "./trip-plan.js";
import {
  aggregateTripCostSummary,
  computeLineTotalDecimal,
  createItineraryItemSchema,
  createTripCostItemSchema,
  sanitizeTripPlanForCustomer,
  sumDecimalStrings,
} from "../../contracts/trip-planning.js";

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

function makeAdminCtx(overrides?: Partial<TrpcContext["user"]>): TrpcContext {
  return {
    req: {} as Request,
    resHeaders: new Headers(),
    user: {
      id: 1,
      unionId: "test-master-admin",
      name: "Master Admin",
      email: "master@royalpravas.example",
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
      ...overrides,
    },
  };
}

describe("Phase 2.1 Trip Planning Decimal Arithmetic & Validation", () => {
  it("performs exact BigInt decimal arithmetic without floating-point drift", () => {
    expect(sumDecimalStrings(["0.10", "0.20"])).toBe("0.30");
    expect(computeLineTotalDecimal("3", "1234.56")).toBe("3703.68");
    expect(computeLineTotalDecimal("2.50", "999.99")).toBe("2499.98");
    expect(computeLineTotalDecimal("1.00", "0.00")).toBe("0.00");

    const summary = aggregateTripCostSummary([
      { category: "accommodation", totalCost: "12500.50", currency: "INR" },
      { category: "accommodation", totalCost: "4500.25", currency: "INR" },
      { category: "transportation", totalCost: "8999.25", currency: "INR" },
    ]);
    expect(summary.totalCost).toBe("26000.00");
    expect(summary.itemCount).toBe(3);
    expect(summary.byCategory).toEqual([
      { category: "accommodation", itemCount: 2, totalCost: "17000.75" },
      { category: "transportation", itemCount: 1, totalCost: "8999.25" },
    ]);
  });

  it("rejects negative unit costs and zero quantities in schemas", () => {
    expect(
      createTripCostItemSchema.safeParse({
        tripPlanId: 1,
        description: "Hotel",
        quantity: "0",
        unitCost: "1000",
      }).success,
    ).toBe(false);

    expect(
      createTripCostItemSchema.safeParse({
        tripPlanId: 1,
        description: "Hotel",
        quantity: "1",
        unitCost: "-500",
      }).success,
    ).toBe(false);
  });

  it("rejects arbitrary/unknown JSONB keys in details and strips internal notes for customer output", () => {
    const arbitraryJson = createItineraryItemSchema.safeParse({
      itineraryDayId: 1,
      title: "Hotel",
      details: {
        kind: "accommodation",
        roomType: "Deluxe",
        injectedArbitraryField: "malicious",
      },
    });
    expect(arbitraryJson.success).toBe(false);

    const mismatchedKind = createItineraryItemSchema.safeParse({
      itineraryDayId: 1,
      title: "Cab",
      details: {
        kind: "transportation",
        rooms: 3, // accommodation-only field
      },
    });
    expect(mismatchedKind.success).toBe(false);

    const sanitized = sanitizeTripPlanForCustomer({
      tripPlan: {
        id: 1,
        title: "Goa Trip",
        status: "quotation_ready",
        currency: "INR",
        internalNotes: "Secret 18% agency margin",
        createdBy: 7,
        updatedBy: 7,
      },
      days: [
        {
          id: 10,
          dayNumber: 1,
          title: "Arrival",
          notes: "Call driver 1 hr before",
          items: [
            {
              id: 20,
              title: "Hotel Check-in",
              notes: "Vendor net rate ₹4000",
            },
          ],
        },
      ],
    });
    expect("internalNotes" in sanitized.tripPlan).toBe(false);
    expect("createdBy" in sanitized.tripPlan).toBe(false);
    expect("notes" in sanitized.days[0]!).toBe(false);
    expect("notes" in sanitized.days[0]!.items[0]!).toBe(false);
  });
});

describe.skipIf(!hasDatabaseUrl)(
  "Phase 2.1 Trip Planning PostgreSQL Integration",
  () => {
    it(
      "enforces authorization, creates idempotent workspace from lead, manages itinerary & cost items transactionally, and preserves existing leads",
      { timeout: 25000 },
      async () => {
        const db = getDb();

        // Find or verify a real user ID for createdBy/updatedBy FK, or null if none
        const [existingUser] = await db
          .select({ id: schema.users.id })
          .from(schema.users)
          .limit(1);
        const validUserId = existingUser?.id;

        const leadKey = `enq_tp_test_${Date.now()}`;
        const [beforeLeadCountRow] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.leads);
        const beforeLeadCount = beforeLeadCountRow?.count ?? 0;

        // Create a temporary lead to test Phase 2.1 against live PostgreSQL
        const [tempLead] = await db
          .insert(schema.leads)
          .values({
            name: "Phase 2.1 Test Customer",
            countryCode: "+91",
            phone: "9876543210",
            email: "phase21.test@royalpravas.example",
            destination: "Goa, Gokarna",
            destinations: ["Goa", "Gokarna"],
            departureCity: "Pune",
            departureDate: "2027-04-10",
            returnDate: "2027-04-14",
            tripDuration: "5 Days / 4 Nights",
            adults: 2,
            children: 1,
            childrenAges: ["6 yrs"],
            seniorCitizens: 0,
            budget: "₹20,000–₹40,000",
            budgetType: "Per Person",
            tripType: "Family Trip",
            transportationPreferences: ["Private Cab"],
            accommodationPreference: "4-Star Hotel",
            travelExperiences: ["Relaxation & Leisure"],
            enquirySource: "trip_planner",
            idempotencyKey: leadKey,
            status: "new",
          })
          .returning();

        let createdPlanId: number | null = null;

        try {
          // 10. Unauthorised access rejection
          const unauthCaller = tripPlanRouter.createCaller({
            req: {} as Request,
            resHeaders: new Headers(),
            user: undefined,
          });
          await expect(
            unauthCaller.createFromLead({ leadId: tempLead!.id }),
          ).rejects.toThrow("Authentication required");

          const customerCaller = tripPlanRouter.createCaller(
            makeAdminCtx({ role: "user", isMasterAdmin: false }),
          );
          await expect(
            customerCaller.getByLeadId({ leadId: tempLead!.id }),
          ).rejects.toThrow("Insufficient permissions");

          const subAdminWithoutPerm = tripPlanRouter.createCaller(
            makeAdminCtx({
              isMasterAdmin: false,
              permissions: {
                managePackages: true,
                manageBookings: false,
                manageLeads: true,
                manageLocalTours: false,
              },
            }),
          );
          await expect(
            subAdminWithoutPerm.createFromLead({ leadId: tempLead!.id }),
          ).rejects.toThrow("Access Denied");

          const adminCaller = tripPlanRouter.createCaller(
            makeAdminCtx({
              id: validUserId ?? 1,
              isMasterAdmin: false,
              permissions: {
                managePackages: false,
                manageBookings: false,
                manageLeads: false,
                manageLocalTours: true,
              },
            }),
          );
          // If no user exists in users table, clear id on ctx via undefined-like fallback?
          // Wait: createdBy FK references users.id, so use validUserId if present or null-safe caller:
          const safeAdminCaller = validUserId
            ? adminCaller
            : tripPlanRouter.createCaller({
                req: {} as Request,
                resHeaders: new Headers(),
                user: {
                  ...makeAdminCtx().user!,
                  id: undefined as unknown as number,
                },
              });

          // Before creating, getByLeadId returns null
          expect(
            await safeAdminCaller.getByLeadId({ leadId: tempLead!.id }),
          ).toBeNull();

          // 1. Create trip plan from valid lead
          const first = await safeAdminCaller.createFromLead({
            leadId: tempLead!.id,
            internalNotes: "VIP family repeat enquiry",
          });
          createdPlanId = first.tripPlan.id;
          expect(first.created).toBe(true);
          expect(first.tripPlan.leadId).toBe(tempLead!.id);
          expect(first.tripPlan.status).toBe("draft");
          expect(first.lead.name).toBe("Phase 2.1 Test Customer");
          expect(first.lead.destinations).toEqual(["Goa", "Gokarna"]);

          // 2. Prevent duplicate trip plans (idempotent)
          const second = await safeAdminCaller.createFromLead({
            leadId: tempLead!.id,
            title: "Should Not Overwrite",
          });
          expect(second.created).toBe(false);
          expect(second.tripPlan.id).toBe(createdPlanId);
          expect(second.tripPlan.title).toBe(first.tripPlan.title);

          // 3. Retrieve by lead ID and list
          const byLead = await safeAdminCaller.getByLeadId({
            leadId: tempLead!.id,
          });
          expect(byLead?.tripPlan.id).toBe(createdPlanId);

          const listed = await safeAdminCaller.list({
            search: "Phase 2.1 Test Customer",
          });
          expect(listed.items.some((r) => r.tripPlan.id === createdPlanId)).toBe(
            true,
          );

          // 4. Update trip plan details
          const updated = await safeAdminCaller.update({
            id: createdPlanId,
            title: "Goa & Gokarna Family Retreat",
            status: "planning",
            internalNotes: "Confirmed 4-star beach resort options",
          });
          expect(updated.tripPlan.title).toBe("Goa & Gokarna Family Retreat");
          expect(updated.tripPlan.status).toBe("planning");
          expect(updated.tripPlan.internalNotes).toBe(
            "Confirmed 4-star beach resort options",
          );

          // 5 & 11. Create, edit, reorder, and delete itinerary days (with transaction rollback check)
          const day1 = await safeAdminCaller.createDay({
            tripPlanId: createdPlanId,
            title: "Arrival in Goa",
            date: "2027-04-10",
            summary: "Airport pickup and beach check-in",
          });
          const day2 = await safeAdminCaller.createDay({
            tripPlanId: createdPlanId,
            title: "North Goa Sightseeing",
            date: "2027-04-11",
          });
          const day3 = await safeAdminCaller.createDay({
            tripPlanId: createdPlanId,
            title: "Extra Day",
          });
          expect(day1.dayNumber).toBe(1);
          expect(day2.dayNumber).toBe(2);
          expect(day3.dayNumber).toBe(3);

          // Invalid reorder must fail cleanly without corrupting day numbers
          await expect(
            safeAdminCaller.reorderDays({
              tripPlanId: createdPlanId,
              dayIds: [day1.id, day2.id], // missing day3
            }),
          ).rejects.toThrow("exact");

          await safeAdminCaller.reorderDays({
            tripPlanId: createdPlanId,
            dayIds: [day2.id, day1.id, day3.id],
          });
          await safeAdminCaller.updateDay({
            id: day2.id,
            title: "North Goa Heritage & Beaches",
          });
          await safeAdminCaller.deleteDay({ id: day3.id });

          // 6. Add, update, reorder, and delete itinerary items
          const item1 = await safeAdminCaller.createItem({
            itineraryDayId: day1.id,
            category: "transportation",
            title: "Private Cab Pickup",
            location: "Mopa Airport",
            estimatedCost: "1500.00",
          });
          const item2 = await safeAdminCaller.createItem({
            itineraryDayId: day1.id,
            category: "sightseeing",
            title: "Fort Aguada Sunset",
            location: "Sinquerim",
            details: { kind: "activity", estimatedDuration: "2 hours" },
          });
          expect(
            item2.details?.kind === "activity"
              ? item2.details.estimatedDuration
              : undefined,
          ).toBe("2 hours");
          await safeAdminCaller.updateItem({
            id: item2.id,
            startTime: "05:00 PM",
            endTime: "06:30 PM",
          });
          await safeAdminCaller.reorderItems({
            itineraryDayId: day1.id,
            itemIds: [item2.id, item1.id],
          });
          await safeAdminCaller.deleteItem({ id: item1.id });

          // 7 & 8. Create, update, delete cost items & verify exact decimal aggregation
          const cost1 = await safeAdminCaller.createCostItem({
            tripPlanId: createdPlanId,
            category: "accommodation",
            description: "4-Star Beach Resort (2 Rooms)",
            quantity: "4",
            unit: "nights",
            unitCost: "6250.25",
          });
          expect(cost1.totalCost).toBe("25001.00");

          const cost2 = await safeAdminCaller.createCostItem({
            tripPlanId: createdPlanId,
            category: "transportation",
            description: "Innova Crysta AC Cab",
            quantity: "5",
            unit: "days",
            unitCost: "3200.50",
          });
          expect(cost2.totalCost).toBe("16002.50");

          const updatedCost1 = await safeAdminCaller.updateCostItem({
            id: cost1.id,
            quantity: "4.50",
          });
          expect(updatedCost1.totalCost).toBe("28126.13"); // 4.5 * 6250.25 = 28126.125 -> 28126.13

          const summary = await safeAdminCaller.getCostSummary({
            tripPlanId: createdPlanId,
          });
          expect(summary.totalCost).toBe("44128.63");
          expect(summary.itemCount).toBe(2);

          await safeAdminCaller.deleteCostItem({ id: cost2.id });

          // 9. Reject invalid inputs
          await expect(
            safeAdminCaller.getById({ id: 999999999 }),
          ).rejects.toThrow("not found");

          // 12. Original lead remains untouched
          const workspace = await safeAdminCaller.getById({
            id: createdPlanId,
          });
          expect(workspace.lead.status).toBe("new");
          expect(workspace.days).toHaveLength(2);
          expect(workspace.days[0]!.title).toBe("North Goa Heritage & Beaches");
          expect(workspace.days[1]!.items).toHaveLength(1);
        } finally {
          if (createdPlanId !== null) {
            await db
              .delete(schema.tripPlans)
              .where(eq(schema.tripPlans.id, createdPlanId));
          }
          await db
            .delete(schema.leads)
            .where(eq(schema.leads.id, tempLead!.id));
        }

        const [afterLeadCountRow] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.leads);
        expect(afterLeadCountRow?.count).toBe(beforeLeadCount);
      },
    );
  },
);
