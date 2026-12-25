import { test, expect, type Page } from "@playwright/test";

const SHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots/admin-batch2";

const SYNTHETIC_ADMIN_USER = {
  id: 1,
  unionId: "synthetic-master-admin",
  name: "Ahasas",
  email: "admin-preview@royalpravas.example",
  avatar: "",
  role: "admin",
  isMasterAdmin: true,
  permissions: {
    managePackages: true,
    manageBookings: true,
    manageLeads: true,
    manageLocalTours: true,
  },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  lastSignInAt: "2026-01-01T00:00:00.000Z",
};

const DASHBOARD_SUMMARY = {
  permissions: {
    canLeads: true,
    canBookings: true,
    canPackages: true,
    canLocalTours: true,
    isMasterAdmin: true,
  },
  businessDateIso: "2026-12-25",
  sectionErrors: {},
  metrics: {
    newEnquiriesTotal: 6,
    newGeneralLeads: 5,
    newLocalEnquiries: 1,
    contactedOrInProgressTotal: 2,
    contactedGeneralLeads: 1,
    inProgressLocalEnquiries: 1,
    upcomingTripsTotal: 1,
    upcomingHolidayBookings: 0,
    upcomingLocalBookings: 1,
    confirmedBookingsTotal: 2,
    confirmedHolidayBookings: 1,
    confirmedLocalBookings: 1,
  },
  financials: {
    enquiryOnlyMode: true,
    collectedHolidayRevenueInr: 45000,
    confirmedLocalQuotedPaise: 1250000,
  },
  attentionItems: [
    {
      id: "new-general-leads",
      severity: "amber",
      title: "5 trip enquiries waiting for review",
      description:
        "General trip planning, AI planner, and callback enquiries with status 'new'.",
      count: 5,
      route: "/admin/enquiries/leads",
      actionLabel: "Review Enquiries",
    },
    {
      id: "lt-new-enquiries",
      severity: "amber",
      title: "1 new local tour enquiry waiting for review",
      description:
        "New local tour requests ready for quotation preparation and customer follow-up.",
      count: 1,
      route: "/admin/enquiries/local-tours",
      actionLabel: "Review Local Enquiries",
    },
  ],
  recentEnquiries: [
    {
      compositeId: "lead-501",
      recordId: 501,
      domain: "general_lead",
      customerName: "Rohan Deshmukh",
      destination: "Kerala",
      source: "quick_enquiry",
      travelDate: "2026-12-22",
      status: "new",
      createdAt: "2026-12-25T05:30:00.000Z",
    },
    {
      compositeId: "lt-enq-701",
      recordId: 701,
      domain: "local_tour",
      customerName: "Meera Kulkarni",
      destination: "Pune to Mahabaleshwar",
      source: "local_tour_custom",
      travelDate: "2026-12-28",
      status: "contacted",
      createdAt: "2026-12-25T04:15:00.000Z",
    },
  ],
  upcomingTrips: [
    {
      compositeId: "lt-book-801",
      recordId: 801,
      domain: "local_tour_booking",
      customerName: "Vikram Joshi",
      destination: "Pune to Shirdi & Shani Shingnapur",
      travelDate: "2027-01-05",
      travellers: 4,
      status: "confirmed",
    },
  ],
};

const UNIFIED_ITEMS = [
  {
    recordType: "lead",
    recordId: 501,
    uniqueKey: "lead:501",
    enquiryReference: "TR-501",
    customerName: "Rohan Deshmukh",
    destinationSummary: "Kerala",
    source: "quick_enquiry",
    sourceLabel: "Quick Enquiry",
    createdAt: "2026-12-25T05:30:00.000Z",
    travelStartDate: "2026-12-22",
    travelEndDate: "2026-12-23",
    travellerCount: 2,
    budgetSummary: null,
    originalStatus: "new",
    normalizedDisplayStatus: "new",
    quoteAcceptanceStatus: null,
    tripPlanId: null,
    notificationStatus: null,
    availableActions: ["update_lead_status", "start_planning"],
  },
  {
    recordType: "lead",
    recordId: 502,
    uniqueKey: "lead:502",
    enquiryReference: "TR-502",
    customerName: "Ananya Verma",
    destinationSummary: "Goa",
    source: "ai_planner",
    sourceLabel: "AI Trip Planner",
    createdAt: "2026-12-25T04:45:00.000Z",
    travelStartDate: "2027-01-10",
    travelEndDate: "2027-01-14",
    travellerCount: 4,
    budgetSummary: "₹60,000",
    originalStatus: "contacted",
    normalizedDisplayStatus: "contacted",
    quoteAcceptanceStatus: null,
    tripPlanId: 42,
    notificationStatus: null,
    availableActions: ["update_lead_status", "continue_planning"],
  },
  {
    recordType: "lead",
    recordId: 503,
    uniqueKey: "lead:503",
    enquiryReference: "TR-503",
    customerName: "Siddharth Rao",
    destinationSummary: "Rajasthan",
    source: "trip_planner",
    sourceLabel: "Trip Planning Form",
    createdAt: "2026-12-24T12:00:00.000Z",
    travelStartDate: "2027-02-01",
    travelEndDate: "2027-02-07",
    travellerCount: 3,
    budgetSummary: "₹1,20,000",
    originalStatus: "quote_sent",
    normalizedDisplayStatus: "quoted",
    quoteAcceptanceStatus: null,
    tripPlanId: null,
    notificationStatus: null,
    availableActions: ["update_lead_status", "start_planning"],
  },
  {
    recordType: "local_tour_enquiry",
    recordId: 701,
    uniqueKey: "local_tour_enquiry:701",
    enquiryReference: "LT-701",
    customerName: "Meera Kulkarni",
    destinationSummary: "Pune to Mahabaleshwar",
    source: "local_tour_custom",
    sourceLabel: "Local Tour (Custom)",
    createdAt: "2026-12-24T09:00:00.000Z",
    travelStartDate: "2026-12-28",
    travelEndDate: "2026-12-29",
    travellerCount: 4,
    budgetSummary: "₹14,500",
    originalStatus: "quoted",
    normalizedDisplayStatus: "quoted",
    quoteAcceptanceStatus: "pending",
    tripPlanId: null,
    notificationStatus: "sent",
    availableActions: [
      "manage_availability",
      "manage_quote",
      "record_quote_decision",
      "edit_agency_revision",
    ],
  },
];

const WORKSPACE_DATA = {
  tripPlan: {
    id: 42,
    leadId: 502,
    title: "Goa Coastal Family Escape",
    status: "planning",
    currency: "INR",
    internalNotes: "Client prefers North Goa beachside resort near Candolim.",
    updatedAt: "2026-12-25T06:00:00.000Z",
    createdAt: "2026-12-24T10:00:00.000Z",
  },
  lead: {
    id: 502,
    name: "Ananya Verma",
    countryCode: "+91",
    phone: "9800000002",
    email: "ananya.preview@example.com",
    destination: "Goa",
    destinations: ["Goa"],
    openToSuggestions: false,
    departureCity: "Pune",
    travelDates: "2027-01-10 to 2027-01-14",
    departureDate: "2027-01-10",
    returnDate: "2027-01-14",
    flexibleDates: false,
    tripDuration: "5 Days / 4 Nights",
    adults: 2,
    children: 2,
    childrenAges: ["6 yrs", "9 yrs"],
    seniorCitizens: 0,
    budget: "₹60,000",
    budgetType: "Total",
    tripType: "Family Trip",
    transportationPreferences: ["Private Innova Crysta"],
    hotelCategory: "4-Star Resort",
    roomPreference: "1 Family Suite",
    numberOfRooms: 1,
    travelPace: "Relaxed",
    travelExperiences: ["Beaches", "Heritage Forts"],
    mustVisitPlaces: "Aguada Fort, Baga Beach",
    dietaryPreference: "Vegetarian",
    specialOccasion: "None",
    specialRequirements: "Child-friendly pace",
    generatedItinerary: {
      title: "5-Day Goa Family Plan",
      days: [
        {
          day: 1,
          title: "Arrival & North Goa Sunset",
          activities: ["Check-in at resort", "Sunset at Candolim Beach"],
        },
      ],
    },
    enquirySource: "ai_planner",
    status: "contacted",
    createdAt: "2026-12-25T04:45:00.000Z",
  },
  days: [
    {
      id: 101,
      tripPlanId: 42,
      dayNumber: 1,
      title: "Arrival & North Goa Sunset",
      date: "2027-01-10",
      summary: "Arrive in Goa, transfer to resort, evening beach walk.",
      items: [
        {
          id: 1001,
          itineraryDayId: 101,
          category: "transportation",
          title: "Mopa Airport Pickup — Innova Crysta",
          location: "Mopa Airport to Candolim",
          startTime: "11:00",
          endTime: "12:15",
          description: "Private AC transfer",
          estimatedCost: "2500.00",
          currency: "INR",
          notes: "Flight arrives 10:30 AM",
          sortOrder: 0,
          details: { transportType: "Private Cab", vehicle: "Innova Crysta" },
        },
        {
          id: 1002,
          itineraryDayId: 101,
          category: "accommodation",
          title: "Lemon Tree Amarante Beach Resort",
          location: "Candolim, North Goa",
          startTime: "14:00",
          endTime: null,
          description: "4-night family stay",
          estimatedCost: "32000.00",
          currency: "INR",
          notes: "Breakfast included",
          sortOrder: 1,
          details: {
            hotelName: "Lemon Tree Amarante",
            roomCategory: "Family Suite",
            numberOfRooms: 1,
            mealPlan: "CP",
            checkInDate: "2027-01-10",
            checkOutDate: "2027-01-14",
          },
        },
        {
          id: 1003,
          itineraryDayId: 101,
          category: "sightseeing",
          title: "Fort Aguada & Sunset Point",
          location: "Sinquerim, Goa",
          startTime: "16:30",
          endTime: "18:30",
          description: "Scenic coastal fort visit",
          estimatedCost: "500.00",
          currency: "INR",
          notes: "Entry tickets at gate",
          sortOrder: 2,
          details: { duration: "2 hours" },
        },
      ],
    },
  ],
  costItems: [
    {
      id: 901,
      tripPlanId: 42,
      category: "accommodation",
      description: "Lemon Tree Amarante (4 Nights)",
      quantity: "4",
      unit: "nights",
      unitCost: "8000.00",
      totalCost: "32000.00",
      currency: "INR",
      notes: "Confirmed rate",
    },
    {
      id: 902,
      tripPlanId: 42,
      category: "transportation",
      description: "Innova Crysta Disposal (5 Days)",
      quantity: "1",
      unit: "package",
      unitCost: "14500.00",
      totalCost: "14500.00",
      currency: "INR",
      notes: "Includes driver allowance",
    },
  ],
  costSummary: {
    currency: "INR",
    itemCount: 2,
    totalCost: "46500.00",
    byCategory: [
      { category: "accommodation", totalCost: "32000.00" },
      { category: "transportation", totalCost: "14500.00" },
    ],
  },
  aiDraft: {
    id: 12,
    tripPlanId: 42,
    status: "pending_review",
    model: "gemini-3.8-flash",
    additionalInstructions: "Child-friendly pace",
    generatedAt: "2026-12-25T05:00:00.000Z",
    draftPayload: {
      title: "5-Day Goa Family Plan",
      summary: "Relaxed North & South Goa family itinerary.",
      destinationSequence: ["Pune", "North Goa", "South Goa"],
      generalRecommendations: [
        "Carry light cotton clothing and sunscreen.",
        "Start sightseeing by 9:00 AM to avoid midday heat.",
      ],
      days: [
        {
          dayNumber: 1,
          title: "Arrival & Candolim Sunset",
          summary: "Easy check-in and beach walk.",
          estimatedTravelDuration: "1 hr",
          practicalNotes: "Airport transfer included.",
          accommodationSuggestion: "Lemon Tree Amarante Beach Resort",
          transportSuggestion: "Private Innova Crysta",
          mealSuggestion: "Goan vegetarian thali",
          activities: [
            {
              category: "sightseeing",
              title: "Candolim Beach Evening",
              location: "Candolim",
              startTime: "17:00",
              duration: "90 min",
              description: "Relaxed sunset stroll",
              estimatedCost: "0.00",
            },
          ],
        },
      ],
    },
  },
};

async function setupBatch2Mocks(page: Page) {
  await page.route("**/api/trpc/**", async (route) => {
    const url = route.request().url();
    const afterTrpc = url.split("/api/trpc/")[1]?.split("?")[0] ?? "";
    const procs = afterTrpc.split(",");

    const resolveProc = (proc: string): unknown => {
      if (proc === "auth.me") return SYNTHETIC_ADMIN_USER;
      if (proc === "admin.getDashboardSummary") return DASHBOARD_SUMMARY;
      if (proc === "admin.listUnifiedEnquiries") {
        return {
          items: UNIFIED_ITEMS,
          totalCount: UNIFIED_ITEMS.length,
          page: 1,
          pageSize: 20,
          totalPages: 1,
          permissions: {
            canLeads: true,
            canLocalTours: true,
            canTripPlanning: true,
            isMasterAdmin: true,
          },
          counts: {
            all: 4,
            new: 1,
            contacted: 1,
            quoted: 2,
            booked_converted: 0,
            closed: 0,
          },
        };
      }
      if (proc === "admin.getUnifiedEnquiryDetail") {
        const inputParam = new URL(url).searchParams.get("input") ?? "";
        if (inputParam.includes("local_tour_enquiry")) {
          return {
            recordType: "local_tour_enquiry",
            packageTitle: "Pune to Mahabaleshwar",
            packageSlug: "pune-to-mahabaleshwar",
            vehicleName: "Toyota Innova Crysta",
            vehicleCategory: "SUV",
            bookingId: null,
            enquiry: {
              id: 701,
              customerName: "Meera Kulkarni",
              phone: "9800000003",
              email: "meera.preview@example.com",
              travelDate: "2026-12-28",
              returnDate: "2026-12-29",
              adults: 2,
              children: 2,
              passengerCount: 4,
              pickupLocation: "Kothrud, Pune",
              dropLocation: "Kothrud, Pune",
              indicativePricePaise: 1450000,
              quotedPricePaise: 1450000,
              vehicleAvailabilityConfirmed: true,
              hotelAvailabilityConfirmed: true,
              quoteAdjustmentReason: "Standard peak weekend rate",
              quoteAcceptanceStatus: "pending",
              quoteAcceptanceMethod: null,
              quoteRejectionReason: null,
              recommendedDays: 2,
              recommendedNights: 1,
              preferredHotelCategory: "3-Star Valley View",
              roomsRequested: 1,
              isCustomized: true,
              accommodationArrangement: "agency_arranged",
              pricingCompletenessStatus: "complete",
              notificationStatus: "sent",
              notificationError: null,
              agencyRevisionNotes: "Added Mapro Garden stop.",
              acknowledgedPricingFingerprint: "fp-demo-701",
              confirmedItineraryRevision: "rev-1",
              status: "quoted",
              adminNotes: "Customer prefers morning 7 AM pickup.",
              message: "Family weekend trip",
              createdAt: "2026-12-24T09:00:00.000Z",
              attractionSnapshots: [
                { name: "Parsi Point" },
                { name: "Arthur's Seat" },
                { name: "Venna Lake" },
              ],
              customItinerarySnapshot: {
                title: "2-Day Mahabaleshwar Custom Tour",
                days: [
                  {
                    day: 1,
                    title: "Pune to Mahabaleshwar",
                    activities: ["Parsi Point", "Venna Lake"],
                  },
                ],
              },
            },
          };
        }
        if (inputParam.includes("501")) {
          return {
            recordType: "lead",
            tripPlanId: null,
            lead: {
              ...WORKSPACE_DATA.lead,
              id: 501,
              name: "Rohan Deshmukh",
              email: "",
              phone: "9800000001",
              destination: "Kerala",
              destinations: ["Kerala"],
              enquirySource: "quick_enquiry",
              departureDate: "2026-12-22",
              returnDate: "2026-12-23",
              generatedItinerary: null,
              status: "new",
            },
          };
        }
        if (inputParam.includes("503")) {
          return {
            recordType: "lead",
            tripPlanId: null,
            lead: {
              ...WORKSPACE_DATA.lead,
              id: 503,
              name: "Siddharth Rao",
              phone: "9800000004",
              destination: "Rajasthan",
              destinations: ["Rajasthan"],
              enquirySource: "trip_planner",
              departureDate: "2027-02-01",
              returnDate: "2027-02-07",
              generatedItinerary: null,
              status: "quote_sent",
            },
          };
        }
        return {
          recordType: "lead",
          tripPlanId: 42,
          lead: WORKSPACE_DATA.lead,
        };
      }
      if (proc === "tripPlan.list") {
        return {
          items: [
            {
              tripPlan: WORKSPACE_DATA.tripPlan,
              lead: WORKSPACE_DATA.lead,
            },
          ],
          total: 1,
          page: 1,
          pageSize: 20,
          totalPages: 1,
        };
      }
      if (proc === "tripPlan.getById") return WORKSPACE_DATA;
      return [];
    };

    const body = procs.map((p) => ({
      result: { data: { json: resolveProc(p) } },
    }));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
}

test.describe("Admin Panel Redesign Batch 2 (AD-3 & AD-4)", () => {
  test("Captures refined Dashboard and AD-3 Unified Enquiry Inbox & Drawers", async ({
    page,
  }) => {
    await setupBatch2Mocks(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    // AD-2 Refined Dashboard
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: /Ahasas/ }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("22 Dec 2026").first()).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD2-refined-dashboard.png`,
      fullPage: true,
    });

    // AD-3 Unified Inbox
    await page.goto("/admin/enquiries");
    await expect(page.getByText("Rohan Deshmukh").first()).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: `${SHOT_DIR}/AD3-unified-inbox.png`,
      fullPage: true,
    });

    // Filters Expanded
    await page.getByRole("button", { name: /^Filters$/i }).click();
    await page.screenshot({
      path: `${SHOT_DIR}/AD3-enquiry-filters.png`,
    });
    await page.getByRole("button", { name: /^Filters$/i }).click();

    // Quick Enquiry Drawer (501)
    await page.getByText("Rohan Deshmukh").first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText("TR-501").first()).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD3-quick-enquiry-drawer.png`,
    });
    await page.keyboard.press("Escape");

    // AI Enquiry Drawer (502)
    await page.getByText("Ananya Verma").first().click();
    await expect(
      page.getByText("Customer's AI-Generated Itinerary"),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD3-ai-enquiry-drawer.png`,
    });
    await page.keyboard.press("Escape");

    // General Trip Planning Drawer (503)
    await page.getByText("Siddharth Rao").first().click();
    await expect(page.getByText("TR-503").first()).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD3-general-enquiry-drawer.png`,
    });
    await page.keyboard.press("Escape");

    // Local Tour Enquiry Drawer (701) + Custom Itinerary + Quotation Management
    await page.getByText("Meera Kulkarni").first().click();
    await expect(page.getByText("LT-701").first()).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD3-local-enquiry-details.png`,
    });
    await page.getByText("Original Customer Itinerary Snapshot").click();
    await page.screenshot({
      path: `${SHOT_DIR}/AD3-custom-itinerary.png`,
    });
    await page.getByText("Record Customer Quotation Decision").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `${SHOT_DIR}/AD3-quotation-management.png`,
    });
    await page.keyboard.press("Escape");

    // Mobile Inbox 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    await page.screenshot({
      path: `${SHOT_DIR}/AD3-mobile-inbox.png`,
      fullPage: true,
    });
  });

  test("Captures AD-4 Trip Plans List & Redesigned 6-Tab Workspace", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    await setupBatch2Mocks(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    // Trip Plans List
    await page.goto("/admin/trip-planning");
    await expect(page.getByText("Goa Coastal Family Escape")).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: `${SHOT_DIR}/AD4-trip-plans-list.png`,
      fullPage: true,
    });

    // Workspace Overview
    await page.goto("/admin/trip-planning/42");
    await expect(
      page.getByRole("heading", { name: "Goa Coastal Family Escape" }),
    ).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByText("Internal notes — visible to authorized staff only."),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD4-workspace-overview.png`,
      fullPage: true,
    });

    // Itinerary Builder + AI Generator + AI Draft Review
    await page.getByRole("button", { name: /Itinerary Builder/i }).click();
    await expect(page.getByText("Day-Wise Itinerary Builder")).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD4-itinerary-builder.png`,
      fullPage: true,
    });
    const aiToggleBtn = page.getByRole("button", {
      name: /Review AI Draft|Generate with AI/i,
    });
    if ((await page.getByText("Regenerate Entire Draft").count()) === 0) {
      await aiToggleBtn.click();
    }
    await expect(
      page
        .getByText("Generate with AI")
        .or(page.getByText("Regenerate Entire Draft"))
        .first(),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD4-ai-generator.png`,
      fullPage: true,
    });
    await page.screenshot({
      path: `${SHOT_DIR}/AD4-ai-draft-review.png`,
      fullPage: true,
    });

    // Accommodation
    await page.getByRole("button", { name: /Accommodation/i }).click();
    await page.screenshot({
      path: `${SHOT_DIR}/AD4-accommodation.png`,
      fullPage: true,
    });

    // Transportation
    await page.getByRole("button", { name: /Transportation/i }).click();
    await page.screenshot({
      path: `${SHOT_DIR}/AD4-transportation.png`,
      fullPage: true,
    });

    // Activities & Sightseeing
    await page.getByRole("button", { name: /Activities & Sightseeing/i }).click();
    await page.screenshot({
      path: `${SHOT_DIR}/AD4-activities.png`,
      fullPage: true,
    });

    // Cost Breakdown
    await page.getByRole("button", { name: /Cost Breakdown/i }).click();
    await expect(page.getByText(/46,500/).first()).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD4-cost-breakdown.png`,
      fullPage: true,
    });

    // Mobile Workspace 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    expect(pageErrors).toEqual([]);
    await page.screenshot({
      path: `${SHOT_DIR}/AD4-mobile-workspace.png`,
      fullPage: true,
    });
  });
});
