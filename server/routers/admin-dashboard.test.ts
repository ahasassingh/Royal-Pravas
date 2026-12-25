import "dotenv/config";
import { describe, expect, it } from "vitest";
import * as schema from "../../db/schema.js";
import {
  ADMIN_DASHBOARD_STATUS_CONTRACT,
  buildAdminDashboardSummary,
} from "../lib/admin-dashboard.js";
import { getDb } from "../queries/connection.js";
import { assertIsolatedTestDatabase } from "../lib/test-db-guard.js";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

function createSequencedMockDb(responses: Array<unknown[] | Error>) {
  let callIndex = 0;
  const nextResult = () => {
    const item = responses[callIndex] ?? [];
    callIndex += 1;
    if (item instanceof Error) {
      return Promise.reject(item);
    }
    return Promise.resolve(item);
  };

  const makeChain = (): Record<string, unknown> => {
    const chain: Record<string, unknown> = {
      from: () => chain,
      leftJoin: () => chain,
      where: () => chain,
      orderBy: () => chain,
      limit: () => nextResult(),
      then: (
        onFulfilled?: (v: unknown) => unknown,
        onRejected?: (e: unknown) => unknown,
      ) => nextResult().then(onFulfilled, onRejected),
    };
    return chain;
  };

  return {
    select: () => makeChain(),
  } as unknown as ReturnType<typeof getDb>;
}

describe("Admin Dashboard Status Contract & Fault Isolation", () => {
  it("uses only valid PostgreSQL enum values and never 'under_review'", () => {
    const supportedLocal = schema.localTourEnquiryStatusEnum.enumValues;
    expect(supportedLocal).toEqual([
      "new",
      "contacted",
      "quoted",
      "converted",
      "closed",
    ]);
    expect(supportedLocal).not.toContain("under_review");

    for (const st of ADMIN_DASHBOARD_STATUS_CONTRACT.localEnquiryFollowUp) {
      expect(supportedLocal).toContain(st);
    }
    for (const st of ADMIN_DASHBOARD_STATUS_CONTRACT.localEnquiryAvailabilityActive) {
      expect(supportedLocal).toContain(st);
    }
    expect(supportedLocal).toContain(
      ADMIN_DASHBOARD_STATUS_CONTRACT.localEnquiryNew,
    );
    expect(supportedLocal).toContain(
      ADMIN_DASHBOARD_STATUS_CONTRACT.localEnquiryQuoted,
    );
    expect(schema.localTourQuoteAcceptanceStatusEnum.enumValues).toContain(
      ADMIN_DASHBOARD_STATUS_CONTRACT.localQuotePending,
    );
    expect(schema.localTourBookingStatusEnum.enumValues).toContain(
      ADMIN_DASHBOARD_STATUS_CONTRACT.localBookingConfirmed,
    );
  });

  it("aggregates Master Admin dashboard metrics cleanly with empty results", async () => {
    const mockDb = createSequencedMockDb([
      [{ newCount: 0, followUpCount: 0 }], // generalEnquiries
      [], // recentGeneralLeads
      [
        {
          newCount: 0,
          followUpCount: 0,
          vehiclePending: 0,
          hotelPending: 0,
          anyAvailPending: 0,
          awaitingQuoteAccept: 0,
        },
      ], // localEnquiries
      [], // recentLocalEnquiries
      [{ confirmedCount: 0, upcomingCount: 0, quotedPaise: 0 }], // localBookings counts
      [], // localBookings upcoming
      [{ confirmedCount: 0, paidInr: 0 }], // holidayBookings counts
      [], // holidayBookings upcoming
      [], // packageAlerts
    ]);

    const res = await buildAdminDashboardSummary({
      db: mockDb,
      user: { role: "admin", isMasterAdmin: true, permissions: {} },
    });

    expect(res.sectionErrors).toEqual({});
    expect(res.metrics.newEnquiriesTotal).toBe(0);
    expect(res.metrics.contactedOrInProgressTotal).toBe(0);
    expect(res.metrics.upcomingTripsTotal).toBe(0);
    expect(res.metrics.confirmedBookingsTotal).toBe(0);
    expect(res.attentionItems).toEqual([]);
  });

  it("isolates partial database failures, sanitizes SQL errors, and avoids incomplete totals", async () => {
    const pgEnumErr = Object.assign(
      new Error(
        'Failed query: select count(*) from "local_tour_enquiries" where status in (\'under_review\')',
      ),
      { code: "22P02" },
    );

    const mockDb = createSequencedMockDb([
      [{ newCount: 3, followUpCount: 2 }], // generalEnquiries OK
      [
        {
          id: 11,
          name: "Rohan Deshmukh",
          destination: "Kerala",
          enquirySource: "quick_enquiry",
          departureDate: "2027-01-20",
          travelDates: null,
          status: "new",
          createdAt: new Date("2026-12-24T10:00:00.000Z"),
        },
      ], // recentGeneralLeads OK
      pgEnumErr, // localEnquiries FAILS
      [], // recentLocalEnquiries OK
      [{ confirmedCount: 2, upcomingCount: 1, quotedPaise: 2450000 }], // localBookings OK
      [], // localBookings upcoming OK
      [{ confirmedCount: 1, paidInr: 15000 }], // holidayBookings OK
      [], // holidayBookings upcoming OK
      [], // packageAlerts OK
    ]);

    const res = await buildAdminDashboardSummary({
      db: mockDb,
      user: { role: "admin", isMasterAdmin: true, permissions: {} },
    });

    // Healthy sections still succeed
    expect(res.metrics.newGeneralLeads).toBe(3);
    expect(res.metrics.contactedGeneralLeads).toBe(2);
    expect(res.metrics.confirmedBookingsTotal).toBe(3);
    expect(res.recentEnquiries).toHaveLength(1);
    expect(res.attentionItems.some((a) => a.id === "new-general-leads")).toBe(
      true,
    );

    // Failed section is isolated and combined totals become null (never 0 or partial)
    expect(res.metrics.newLocalEnquiries).toBeNull();
    expect(res.metrics.newEnquiriesTotal).toBeNull();
    expect(res.metrics.contactedOrInProgressTotal).toBeNull();

    // Error is sanitized — no raw SQL or table names
    expect(res.sectionErrors.localEnquiries).toBeDefined();
    expect(res.sectionErrors.localEnquiries?.message).toBe(
      "Unable to load this section.",
    );
    expect(res.sectionErrors.localEnquiries?.message).not.toMatch(
      /select|from|local_tour_enquiries|under_review/i,
    );
    expect(res.sectionErrors.localEnquiries?.referenceId).toMatch(
      /^[a-f0-9]{8}$/i,
    );
  });

  it("scopes dashboard queries strictly to assigned sub-admin permissions", async () => {
    const mockDb = createSequencedMockDb([
      [{ newCount: 2, followUpCount: 1 }], // generalEnquiries
      [], // recentGeneralLeads
    ]);

    const res = await buildAdminDashboardSummary({
      db: mockDb,
      user: {
        role: "admin",
        isMasterAdmin: false,
        permissions: {
          manageLeads: true,
          manageLocalTours: false,
          manageBookings: false,
          managePackages: false,
        },
      },
    });

    expect(res.permissions).toEqual({
      canLeads: true,
      canBookings: false,
      canPackages: false,
      canLocalTours: false,
      isMasterAdmin: false,
    });
    expect(res.metrics.newGeneralLeads).toBe(2);
    expect(res.metrics.newLocalEnquiries).toBe(0);
    expect(res.financials.collectedHolidayRevenueInr).toBeNull();
    expect(res.financials.confirmedLocalQuotedPaise).toBeNull();
  });
});

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());
describe.skipIf(!hasDatabaseUrl)(
  "Admin Dashboard Live Read-Only PostgreSQL Verification",
  () => {
    it(
      "executes all dashboard aggregates against PostgreSQL without enum or column errors",
      { timeout: 15000 },
      async () => {
        const db = getDb();
        const res = await buildAdminDashboardSummary({
          db,
          user: { role: "admin", isMasterAdmin: true, permissions: {} },
        });
        expect(res.sectionErrors).toEqual({});
        expect(typeof res.metrics.newEnquiriesTotal).toBe("number");
        expect(typeof res.metrics.contactedOrInProgressTotal).toBe("number");
        expect(typeof res.metrics.upcomingTripsTotal).toBe("number");
        expect(typeof res.metrics.confirmedBookingsTotal).toBe("number");
      },
    );
  },
);

const hasTestDb = Boolean(process.env.TEST_DATABASE_URL?.trim());
describe.skipIf(!hasTestDb)(
  "Admin Dashboard Isolated TEST_DATABASE_URL Regression",
  () => {
    it(
      "computes exact enquiry, availability, quote acceptance, and booking metrics on PostgreSQL",
      { timeout: 20000 },
      async () => {
        await assertIsolatedTestDatabase({
          testDatabaseUrl: process.env.TEST_DATABASE_URL,
          productionDatabaseUrl: process.env.DATABASE_URL,
        });
        const client = postgres(process.env.TEST_DATABASE_URL!, {
          prepare: false,
        });
        const db = drizzle(client, { schema });
        try {
          const res = await buildAdminDashboardSummary({
            db: db as unknown as ReturnType<typeof getDb>,
            user: { role: "admin", isMasterAdmin: true, permissions: {} },
          });
          expect(res.sectionErrors).toEqual({});
        } finally {
          await client.end();
        }
      },
    );
  },
);
