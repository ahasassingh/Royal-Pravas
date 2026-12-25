import { test, expect, type Page } from "@playwright/test";

const SHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots/admin-batch1";

const SYNTHETIC_ADMIN_USER = {
  id: 1,
  unionId: "synthetic-master-admin",
  name: "Demo Admin",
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

const SYNTHETIC_DASHBOARD_SUMMARY = {
  permissions: {
    canLeads: true,
    canBookings: true,
    canPackages: true,
    canLocalTours: true,
    isMasterAdmin: true,
  },
  businessDateIso: "2026-12-25",
  metrics: {
    newEnquiriesTotal: 4,
    newGeneralLeads: 2,
    newLocalEnquiries: 2,
    contactedOrInProgressTotal: 5,
    contactedGeneralLeads: 2,
    inProgressLocalEnquiries: 3,
    upcomingTripsTotal: 2,
    upcomingHolidayBookings: 0,
    upcomingLocalBookings: 2,
    confirmedBookingsTotal: 3,
    confirmedHolidayBookings: 0,
    confirmedLocalBookings: 3,
  },
  financials: {
    enquiryOnlyMode: true,
    collectedHolidayRevenueInr: 0,
    confirmedLocalQuotedPaise: 2450000,
  },
  attentionItems: [
    {
      id: "new-general-leads",
      severity: "amber",
      title: "2 trip enquiries waiting for review",
      description: "General trip planning, AI planner, and callback enquiries with status 'new'.",
      count: 2,
      route: "/admin/enquiries/leads",
      actionLabel: "Review Enquiries",
    },
    {
      id: "lt-availability-pending",
      severity: "amber",
      title: "2 local tour enquiries need availability check",
      description: "Confirm vehicle and hotel availability before issuing final quotations.",
      count: 2,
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
      travelDate: "2027-01-20",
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
      travelDate: "2027-01-10",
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

const SYNTHETIC_SETTINGS_SUMMARY = {
  managedNote: "Managed through deployment settings",
  enquiryOnlyMode: true,
  onlinePaymentsEnabled: false,
  supabaseAuth: "Configured",
  database: "Configured",
  smtpNotifications: "Configured",
  adminNotificationRecipientConfigured: true,
  aiPlanner: {
    status: "Configured",
    model: "gemini-3.8-flash",
  },
  localToursRouting: {
    provider: "ORS",
    dynamicRoutingEnabled: true,
    providerKeyStatus: "Configured",
    customerPricingEnabled: false,
  },
};

async function installAdminMocks(page: Page) {
  await page.route("**/api/trpc/**", async (route) => {
    const procPart =
      route.request().url().split("/api/trpc/")[1]?.split("?")[0] ?? "";
    const procs = procPart.split(",");

    const resolveProc = (proc: string) => {
      if (proc === "auth.me") return SYNTHETIC_ADMIN_USER;
      if (proc === "admin.getDashboardSummary")
        return SYNTHETIC_DASHBOARD_SUMMARY;
      if (proc === "admin.getSettingsSummary")
        return SYNTHETIC_SETTINGS_SUMMARY;
      if (proc === "admin.listUnifiedEnquiries") {
        return {
          items: [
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
              travelStartDate: "2027-01-20",
              travelEndDate: null,
              travellerCount: 2,
              budgetSummary: null,
              originalStatus: "new",
              normalizedDisplayStatus: "new",
              quoteAcceptanceStatus: null,
              tripPlanId: null,
              notificationStatus: null,
              availableActions: ["update_lead_status", "start_planning"],
            },
          ],
          totalCount: 1,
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
            all: 1,
            new: 1,
            contacted: 0,
            quoted: 0,
            booked_converted: 0,
            closed: 0,
          },
        };
      }
      if (proc === "lead.list") {
        return [
          {
            id: 501,
            name: "Rohan Deshmukh",
            phone: "+91 9800000001",
            email: "rohan@example.com",
            destination: "Kerala",
            enquirySource: "quick_enquiry",
            status: "new",
            adults: 2,
            children: 0,
            seniorCitizens: 0,
            createdAt: "2026-12-25T05:30:00.000Z",
          },
        ];
      }
      if (proc === "tripPlan.list") {
        return { items: [], total: 0, page: 1, pageSize: 20, totalPages: 1 };
      }
      if (proc === "tripPlan.listByLeadIds") {
        return {};
      }
      if (proc === "package.list" || proc === "booking.list" || proc === "admin.listSubAdmins") {
        return [];
      }
      return null;
    };

    if (procs.length === 1) {
      const data = resolveProc(procs[0]);
      if (data !== null) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([{ result: { data: { json: data } } }]),
        });
        return;
      }
    } else {
      const allHandled = procs.every((p) => resolveProc(p) !== null);
      if (allHandled) {
        const body = procs.map((p) => ({
          result: { data: { json: resolveProc(p) } },
        }));
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(body),
        });
        return;
      }
    }
    await route.continue();
  });
}

test.describe("Admin Panel Redesign Batch 1 (AD-0, AD-1, AD-2)", () => {
  test("Desktop: Sidebar, Collapse, Command Palette, Dashboard Overview, Quick Enquiry Source & Settings", async ({
    page,
  }) => {
    await installAdminMocks(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: /Demo Admin/i }),
    ).toBeVisible({ timeout: 25000 });

    await page.screenshot({
      path: `${SHOT_DIR}/AD2-dashboard-full.png`,
      fullPage: true,
    });
    await page.screenshot({
      path: `${SHOT_DIR}/AD1-sidebar-expanded.png`,
    });

    // Collapse sidebar
    await page.getByRole("button", { name: /Collapse sidebar/i }).click();
    await page.screenshot({
      path: `${SHOT_DIR}/AD1-sidebar-collapsed.png`,
    });
    await page.getByRole("button", { name: /Expand sidebar/i }).click();

    // Command Palette (Ctrl+K)
    await page.getByTestId("admin-command-trigger").click();
    await expect(
      page.getByRole("dialog", { name: /Admin command palette/i }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD1-command-palette.png`,
    });
    await page.keyboard.press("Escape");

    // Quick Enquiry source classification in Leads tab
    await page.goto("/admin/enquiries/leads");
    await expect(
      page.locator("span", { hasText: /^Quick Enquiry$/ }).first(),
    ).toBeVisible({
      timeout: 15000,
    });

    // Read-only Settings view
    await page.goto("/admin/administration/settings");
    await expect(
      page.getByRole("heading", { name: /^Settings$/i }),
    ).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByText(/server environment settings/i).first(),
    ).toBeVisible();
    await page.getByRole("button", { name: /AI Services/i }).click();
    await expect(page.getByText(/gemini-3\.8-flash/i)).toBeVisible();
  });

  test("Tablet 803x1021 & Mobile 390x844: Responsive Shell, Drawer & Zero Overflow", async ({
    page,
  }) => {
    await installAdminMocks(page);

    // 803x1021 tablet check
    await page.setViewportSize({ width: 803, height: 1021 });
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: /Demo Admin/i }),
    ).toBeVisible({ timeout: 25000 });
    const tabletOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(tabletOverflow).toBe(false);
    await page.screenshot({
      path: `${SHOT_DIR}/AD1-tablet-803.png`,
    });

    // 390x844 mobile check + drawer
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: /Demo Admin/i }),
    ).toBeVisible({ timeout: 25000 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(mobileOverflow).toBe(false);
    await page.screenshot({
      path: `${SHOT_DIR}/AD2-dashboard-mobile.png`,
    });

    await page.getByRole("button", { name: /Open admin navigation/i }).click();
    await expect(
      page.getByRole("dialog", { name: /Mobile admin navigation/i }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD1-mobile-drawer.png`,
    });
    await page.keyboard.press("Escape");
  });
});
