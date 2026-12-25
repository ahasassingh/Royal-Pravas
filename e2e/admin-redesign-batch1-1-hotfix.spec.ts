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

const BASE_SUMMARY = {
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
      description:
        "General trip planning, AI planner, and callback enquiries with status 'new'.",
      count: 2,
      route: "/admin/enquiries/leads",
      actionLabel: "Review Enquiries",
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

async function setupDashboardMock(
  page: Page,
  mode: "healthy" | "partial_error" | "raw_sql_500",
) {
  await page.route("**/api/trpc/**", async (route) => {
    const url = route.request().url();
    const afterTrpc = url.split("/api/trpc/")[1]?.split("?")[0] ?? "";
    const procs = afterTrpc.split(",");

    const results = procs.map((proc) => {
      if (proc === "auth.me") {
        return { result: { data: { json: SYNTHETIC_ADMIN_USER } } };
      }
      if (proc === "admin.getDashboardSummary") {
        if (mode === "raw_sql_500") {
          return {
            error: {
              json: {
                message:
                  'Failed query: select count(*) from "local_tour_enquiries" where status in (\'under_review\')',
                code: -32603,
                data: {
                  code: "INTERNAL_SERVER_ERROR",
                  httpStatus: 500,
                  path: "admin.getDashboardSummary",
                },
              },
            },
          };
        }
        if (mode === "partial_error") {
          return {
            result: {
              data: {
                json: {
                  ...BASE_SUMMARY,
                  sectionErrors: {
                    localEnquiries: {
                      message: "Unable to load this section.",
                      referenceId: "a1b2c3d4",
                    },
                    financials: {
                      message: "Unable to load this section.",
                      referenceId: "e5f60708",
                    },
                  },
                  metrics: {
                    ...BASE_SUMMARY.metrics,
                    newEnquiriesTotal: null,
                    newLocalEnquiries: null,
                    contactedOrInProgressTotal: null,
                    inProgressLocalEnquiries: null,
                  },
                  financials: {
                    enquiryOnlyMode: true,
                    collectedHolidayRevenueInr: 0,
                    confirmedLocalQuotedPaise: null,
                  },
                },
              },
            },
          };
        }
        return { result: { data: { json: BASE_SUMMARY } } };
      }
      return { result: { data: { json: [] } } };
    });

    if (mode === "raw_sql_500" && procs.includes("admin.getDashboardSummary")) {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify(results),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(results),
    });
  });
}

test.describe("Admin Batch 1.1 Hotfix Verification", () => {
  test("Desktop 1440px, Tablet 768-820px & 1024-1280px Header, and Mobile 390px", async ({
    page,
  }) => {
    await setupDashboardMock(page, "healthy");

    // 1. Desktop 1440x900
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: /Demo Admin/i }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Contacted & Quoted")).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/HOTFIX-desktop-dashboard.png`,
      fullPage: true,
    });

    // 2. Responsive header matrix: < 1024px (768, 803, 811, 820)
    for (const width of [768, 803, 811, 820]) {
      await page.setViewportSize({ width, height: 1021 });
      const title = page
        .locator('nav[aria-label="Admin breadcrumbs"] span')
        .last();
      await expect(title).toHaveText("Dashboard");
      const notTruncated = await title.evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1,
      );
      expect(notTruncated).toBe(true);
      await expect(
        page.getByRole("button", { name: /Open quick search/i }),
      ).toBeVisible();
      await expect(page.getByTestId("admin-command-trigger")).toBeHidden();
    }

    // Capture 811px tablet dashboard and header
    await page.setViewportSize({ width: 811, height: 1021 });
    await page.screenshot({
      path: `${SHOT_DIR}/HOTFIX-tablet-811.png`,
      fullPage: true,
    });
    await page.locator("header").screenshot({
      path: `${SHOT_DIR}/HOTFIX-header-811.png`,
    });

    // 3. Desktop widths >= 1024px (1024, 1280, 1440)
    for (const width of [1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const cmdBtn = page.getByTestId("admin-command-trigger");
      await expect(cmdBtn).toBeVisible();
      const kbdBox = await cmdBtn.locator("kbd").boundingBox();
      expect(kbdBox?.height ?? 0).toBeLessThanOrEqual(26);
      await expect(
        page.locator("header").getByText("View Website"),
      ).toBeVisible();
    }

    // 4. Mobile 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);
    await page.screenshot({
      path: `${SHOT_DIR}/HOTFIX-mobile-dashboard.png`,
      fullPage: true,
    });
  });

  test("Partial failure recovery shows Unavailable and preserves healthy sections", async ({
    page,
  }) => {
    await setupDashboardMock(page, "partial_error");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin");

    await expect(
      page.getByRole("heading", { name: /Demo Admin/i }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Unavailable").first()).toBeVisible();
    await expect(page.getByText("Reference: e5f60708")).toBeVisible();
    // Healthy sections remain visible
    await expect(page.getByText("Rohan Deshmukh").first()).toBeVisible();
    await expect(page.getByText("Vikram Joshi")).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/HOTFIX-partial-failure.png`,
      fullPage: true,
    });
  });

  test("Sanitizes full 500 database errors and never exposes raw SQL", async ({
    page,
  }) => {
    await setupDashboardMock(page, "raw_sql_500");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin");

    await expect(
      page.getByText("Unable to load dashboard information"),
    ).toBeVisible({ timeout: 15000 });
    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toMatch(/Failed query/i);
    expect(bodyText).not.toMatch(/local_tour_enquiries/i);
    expect(bodyText).not.toMatch(/under_review/i);
  });
});
