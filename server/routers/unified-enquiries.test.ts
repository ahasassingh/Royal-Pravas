import "dotenv/config";
import { describe, expect, it } from "vitest";
import {
  formatEnquiryDate,
  formatEnquiryDateRange,
  getDisplayStatusLabel,
  getUnifiedSourcePresentation,
  normalizeLeadStatus,
  normalizeLocalEnquiryStatus,
} from "../../contracts/unified-enquiry.js";
import {
  getUnifiedEnquiryDetail,
  queryUnifiedEnquiries,
} from "../lib/unified-enquiries.js";
import { getDb } from "../queries/connection.js";

function createUnifiedMockDb({
  leadStats = { all: 1, newCount: 1, contactedCount: 0, quotedCount: 0, bookedCount: 0, closedCount: 0 },
  ltStats = { all: 1, newCount: 1, contactedCount: 0, quotedCount: 0, convertedCount: 0, closedCount: 0 },
  leadCount = 1,
  ltCount = 1,
  unionKeys = [
    { record_type: "lead", record_id: 125 },
    { record_type: "local_tour_enquiry", record_id: 125 },
  ],
  leadRows = [
    {
      id: 125,
      name: "Aarav Kulkarni",
      destination: "Goa",
      destinations: ["Goa"],
      enquirySource: "quick_enquiry",
      departureDate: "2026-12-22",
      returnDate: "2026-12-23",
      travelDates: null,
      adults: 2,
      children: 0,
      seniorCitizens: 0,
      budget: "₹35,000",
      estimatedBudget: null,
      status: "new",
      createdAt: new Date("2026-12-25T10:00:00.000Z"),
    },
  ],
  tripPlanRows = [{ id: 88, leadId: 125 }],
  ltRows = [
    {
      id: 125,
      customerName: "Meera Joshi",
      travelDate: "2026-12-28",
      returnDate: null,
      passengerCount: 4,
      indicativePricePaise: 650000,
      quotedPricePaise: null,
      status: "new",
      quoteAcceptanceStatus: "pending",
      isCustomized: true,
      notificationStatus: "sent",
      createdAt: new Date("2026-12-25T09:00:00.000Z"),
      packageTitle: "Pune to Mahabaleshwar",
      bookingId: null,
    },
  ],
} = {}) {
  let selectIdx = 0;
  const responses: unknown[][] = [
    [leadStats],
    [ltStats],
    [{ count: leadCount }],
    [{ count: ltCount }],
    leadRows,
    tripPlanRows,
    ltRows,
  ];

  const makeChain = (): Record<string, unknown> => {
    const chain: Record<string, unknown> = {
      from: () => chain,
      leftJoin: () => chain,
      where: () => chain,
      orderBy: () => chain,
      limit: () => chain,
      then: (
        onFulfilled?: (v: unknown) => unknown,
        onRejected?: (e: unknown) => unknown,
      ) => {
        const res = responses[selectIdx] ?? [];
        selectIdx += 1;
        return Promise.resolve(res).then(onFulfilled, onRejected);
      },
    };
    return chain;
  };

  return {
    select: () => makeChain(),
    execute: () => Promise.resolve(unionKeys),
  } as unknown as ReturnType<typeof getDb>;
}

describe("Unified Enquiry Contract & Presentation", () => {
  it("formats dates and date ranges without timezone shifts", () => {
    expect(formatEnquiryDate("2026-12-22")).toBe("22 Dec 2026");
    expect(formatEnquiryDateRange("2026-12-22", "2026-12-23")).toBe(
      "22–23 Dec 2026",
    );
    expect(formatEnquiryDateRange("2026-12-28", "2027-01-02")).toBe(
      "28 Dec 2026 – 2 Jan 2027",
    );
  });

  it("maps statuses and sources accurately across both tables", () => {
    expect(getDisplayStatusLabel("new")).toBe("New");
    expect(getDisplayStatusLabel("quote_sent")).toBe("Quotation Sent");
    expect(getDisplayStatusLabel("quoted")).toBe("Quoted");
    expect(getDisplayStatusLabel("converted")).toBe("Converted");
    expect(getDisplayStatusLabel("booked")).toBe("Booked");

    expect(normalizeLeadStatus("quote_sent")).toBe("quoted");
    expect(normalizeLeadStatus("booked")).toBe("booked_converted");
    expect(normalizeLocalEnquiryStatus("quoted")).toBe("quoted");
    expect(normalizeLocalEnquiryStatus("converted")).toBe("booked_converted");

    expect(getUnifiedSourcePresentation("lead", "quick_enquiry").sourceLabel).toBe(
      "Quick Enquiry",
    );
    expect(
      getUnifiedSourcePresentation("local_tour_enquiry", "local_tour_custom")
        .sourceLabel,
    ).toBe("Local Tour (Custom)");
  });
});

describe("Unified Enquiry Backend Authorization & Global Pagination", () => {
  it("distinguishes identical numerical IDs from leads and local_tour_enquiries", async () => {
    const db = createUnifiedMockDb();
    const res = await queryUnifiedEnquiries({
      db,
      user: { role: "admin", isMasterAdmin: true, permissions: {} },
      input: {
        source: "all",
        operationalStatus: "all",
        notificationStatus: "all",
        sort: "newest",
        page: 1,
        pageSize: 20,
      },
    });

    expect(res.totalCount).toBe(2);
    expect(res.items.map((i) => i.uniqueKey)).toEqual([
      "lead:125",
      "local_tour_enquiry:125",
    ]);
    expect(res.items[0]?.tripPlanId).toBe(88);
    expect(res.items[0]?.availableActions).toContain("continue_planning");
    expect(res.items[1]?.availableActions).toContain("edit_agency_revision");
  });

  it("blocks unauthorized direct record access across domains", async () => {
    const db = createUnifiedMockDb();

    await expect(
      getUnifiedEnquiryDetail({
        db,
        user: {
          role: "admin",
          isMasterAdmin: false,
          permissions: { manageLeads: true, manageLocalTours: false },
        },
        recordType: "local_tour_enquiry",
        recordId: 125,
      }),
    ).rejects.toThrow(/Access Denied/i);

    await expect(
      getUnifiedEnquiryDetail({
        db,
        user: {
          role: "admin",
          isMasterAdmin: false,
          permissions: { manageLeads: false, manageLocalTours: true },
        },
        recordType: "lead",
        recordId: 125,
      }),
    ).rejects.toThrow(/Access Denied/i);

    await expect(
      queryUnifiedEnquiries({
        db,
        user: {
          role: "admin",
          isMasterAdmin: false,
          permissions: { manageBookings: true },
        },
        input: {
          source: "all",
          operationalStatus: "all",
          notificationStatus: "all",
          sort: "newest",
          page: 1,
          pageSize: 20,
        },
      }),
    ).rejects.toThrow(/do not have permission/i);
  });
});

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());
describe.skipIf(!hasDatabaseUrl)(
  "Unified Enquiries Live Read-Only PostgreSQL Verification",
  () => {
    it(
      "executes UNION ALL pagination and counts cleanly against live PostgreSQL",
      { timeout: 15000 },
      async () => {
        const db = getDb();
        const res = await queryUnifiedEnquiries({
          db,
          user: { role: "admin", isMasterAdmin: true, permissions: {} },
          input: {
            source: "all",
            operationalStatus: "all",
            notificationStatus: "all",
            sort: "newest",
            page: 1,
            pageSize: 20,
          },
        });
        expect(res.totalCount).toBeGreaterThanOrEqual(0);
        expect(Array.isArray(res.items)).toBe(true);
      },
    );
  },
);
