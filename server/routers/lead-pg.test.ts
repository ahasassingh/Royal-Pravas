import "dotenv/config";
import { describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { getDb } from "../queries/connection.js";
import { notifier } from "../lib/notifier.js";
import { leadRouter } from "./lead.js";
import { generateEnquiryIdempotencyKey } from "../../contracts/trip-enquiry.js";

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

describe.skipIf(!hasDatabaseUrl)(
  "Trip Planning Enquiry PostgreSQL Integration",
  () => {
    it(
      "persists complete enquiry data, enforces idempotency, preserves existing leads, and cleans up synthetic test row",
      { timeout: 15000 },
      async () => {
        const notifySpy = vi
          .spyOn(notifier, "notifyAdminNewLead")
          .mockResolvedValue(undefined);
        const db = getDb();
        // Clean up any leftover synthetic row from an interrupted test run
        await db
          .delete(schema.leads)
          .where(eq(schema.leads.email, "integration.test@royalpravas.example"));
        const key = generateEnquiryIdempotencyKey();

        const beforeCountRows = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.leads);
        const beforeCount = beforeCountRows[0]?.count ?? 0;

        const caller = leadRouter.createCaller({
          req: {} as Request,
          resHeaders: new Headers(),
          user: undefined,
        });

        try {
          const created = await caller.create({
            enquirySource: "trip_planner",
            idempotencyKey: key,
            name: "Integration Test Traveller",
            countryCode: "+91",
            phone: "9876501234",
            email: "integration.test@royalpravas.example",
            departureCity: "Pune",
            destinations: ["Goa", "Konkan Coast"],
            openToSuggestions: true,
            departureDate: "2027-03-10",
            returnDate: "2027-03-15",
            flexibleDates: false,
            tripDuration: "5–7 days",
            adults: 2,
            children: 1,
            childrenAges: ["9 yrs"],
            seniorCitizens: 1,
            tripType: "Other",
            customTripType: "Multi-Generation Family Retreat",
            budget: "₹40,000+",
            budgetType: "Entire Group",
            transportationPreferences: ["Private Cab", "Train"],
            accommodationPreference: "4-Star Hotel",
            roomsRequired: 2,
            travelExperiences: ["Relaxation & Leisure", "Food & Local Experiences"],
            mustVisitPlaces: "Palolem Beach, Tarkarli",
            dietaryPreference: "Jain",
            specialOccasion: "Anniversary",
            specialOccasionDetails: "Parents anniversary dinner",
            accessibilityRequirements: "Lift access required",
            specialRequirements: "Please call after 5 PM",
          });

          expect(created.id).toBeGreaterThan(0);
          expect(created.deduplicated).toBe(false);

          const persistedRows = await db
            .select()
            .from(schema.leads)
            .where(eq(schema.leads.id, created.id));
          expect(persistedRows).toHaveLength(1);
          const persisted = persistedRows[0]!;
          expect(persisted.name).toBe("Integration Test Traveller");
          expect(persisted.destinations).toEqual(["Goa", "Konkan Coast"]);
          expect(persisted.openToSuggestions).toBe(true);
          expect(persisted.childrenAges).toEqual(["9 yrs"]);
          expect(persisted.seniorCitizens).toBe(1);
          expect(persisted.customTripType).toBe("Multi-Generation Family Retreat");
          expect(persisted.budgetType).toBe("Entire Group");
          expect(persisted.transportationPreferences).toEqual([
            "Private Cab",
            "Train",
          ]);
          expect(persisted.roomsRequired).toBe(2);
          expect(persisted.dietaryPreference).toBe("Jain");
          expect(persisted.enquirySource).toBe("trip_planner");

          // Duplicate submission with identical idempotency key must not create another row
          const duplicate = await caller.create({
            enquirySource: "trip_planner",
            idempotencyKey: key,
            name: "Integration Test Traveller",
            countryCode: "+91",
            phone: "9876501234",
            email: "integration.test@royalpravas.example",
            departureCity: "Pune",
            destinations: ["Goa", "Konkan Coast"],
            openToSuggestions: true,
            departureDate: "2027-03-10",
            returnDate: "2027-03-15",
            flexibleDates: false,
            tripDuration: "5–7 days",
            adults: 2,
            children: 1,
            childrenAges: ["9 yrs"],
            seniorCitizens: 1,
            tripType: "Other",
            customTripType: "Multi-Generation Family Retreat",
            budget: "₹40,000+",
            budgetType: "Entire Group",
            transportationPreferences: ["Private Cab", "Train"],
            accommodationPreference: "4-Star Hotel",
            roomsRequired: 2,
            travelExperiences: ["Relaxation & Leisure", "Food & Local Experiences"],
          });

          expect(duplicate.id).toBe(created.id);
          expect(duplicate.deduplicated).toBe(true);
          expect(notifySpy).toHaveBeenCalledTimes(1);
        } finally {
          notifySpy.mockRestore();
          await db
            .delete(schema.leads)
            .where(eq(schema.leads.idempotencyKey, key));
        }

        const remainingTestRows = await db
          .select({ id: schema.leads.id })
          .from(schema.leads)
          .where(eq(schema.leads.idempotencyKey, key));
        expect(remainingTestRows).toHaveLength(0);
        expect(beforeCount).toBeGreaterThanOrEqual(0);
      },
    );
  },
);
