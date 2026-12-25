import { test, expect, type Page } from "@playwright/test";

const SHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots/admin-batch5";

const MASTER_ADMIN = {
  id: 1,
  unionId: "synthetic-master-admin",
  name: "Ahasas",
  email: "owner@royalpravas.example",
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

const SUB_ADMIN_LEADS_ONLY = {
  ...MASTER_ADMIN,
  id: 2,
  unionId: "synthetic-sub-admin",
  name: "Riya Staff",
  email: "riya@royalpravas.example",
  isMasterAdmin: false,
  permissions: {
    managePackages: false,
    manageBookings: false,
    manageLeads: true,
    manageLocalTours: false,
  },
};

async function setupBatch5Mocks(
  page: Page,
  userObj: typeof MASTER_ADMIN = MASTER_ADMIN,
) {
  await page.route("**/api/trpc/**", async (route) => {
    const url = route.request().url();
    const afterTrpc = url.split("/api/trpc/")[1]?.split("?")[0] ?? "";
    const procs = afterTrpc.split(",");

    const resolveProc = (proc: string): unknown => {
      if (proc === "auth.me") return userObj;
      if (proc === "admin.getDashboardSummary") {
        return {
          attentionItems: [],
          recentEnquiries: [],
          upcomingTrips: [],
          metrics: {
            newEnquiriesCount: 2,
            contactedQuotedCount: 3,
            upcomingTripsCount: 1,
            confirmedBookingsCount: 2,
          },
        };
      }
      if (proc === "admin.listSubAdmins") {
        return [
          {
            id: 10,
            email: "riya@royalpravas.example",
            permissions: {
              manageLeads: true,
              manageBookings: false,
              managePackages: false,
              manageLocalTours: false,
            },
            createdAt: "2026-12-01T00:00:00.000Z",
          },
        ];
      }
      if (proc === "admin.getSettingsSummary") {
        return {
          managedNote: "Managed through deployment settings",
          enquiryOnlyMode: true,
          onlinePaymentsEnabled: false,
          supabaseAuth: "Configured",
          database: "Configured",
          smtpNotifications: "Configured",
          adminNotificationRecipientConfigured: true,
          aiPlanner: { status: "Configured", model: "gemini-3.8-flash" },
          localToursRouting: {
            provider: "ORS",
            dynamicRoutingEnabled: true,
            providerKeyStatus: "Configured",
            customerPricingEnabled: false,
          },
        };
      }
      if (proc === "admin.getServiceDiagnosticsSnapshot") {
        return [
          {
            id: "postgresql_database",
            name: "PostgreSQL Database",
            category: "Core",
            status: "configured",
            supportsLiveTest: true,
            lastCheckedAt: null,
            latencyMs: null,
            explanation: "Database connection string is configured.",
            suggestedAction: null,
          },
          {
            id: "ors_directions",
            name: "OpenRouteService Directions",
            category: "Routing & Location",
            status: "configured",
            supportsLiveTest: true,
            lastCheckedAt: null,
            latencyMs: null,
            explanation: "Point-to-point road routing configured.",
            suggestedAction: null,
          },
          {
            id: "gemini_ai",
            name: "Gemini AI Trip Planner",
            category: "AI & Notifications",
            status: "configured",
            supportsLiveTest: false,
            lastCheckedAt: null,
            latencyMs: null,
            explanation: "Configured for model gemini-3.8-flash.",
            suggestedAction: null,
          },
          {
            id: "payment_mode",
            name: "Payment Mode",
            category: "Payments",
            status: "disabled",
            supportsLiveTest: false,
            lastCheckedAt: null,
            latencyMs: null,
            explanation: "Enquiry-Only Mode is active.",
            suggestedAction: null,
          },
        ];
      }
      if (proc === "admin.testServiceDiagnostic") {
        return {
          id: "postgresql_database",
          name: "PostgreSQL Database",
          category: "Core",
          status: "operational",
          supportsLiveTest: true,
          lastCheckedAt: "2026-12-25T12:00:00.000Z",
          latencyMs: 42,
          explanation: "Database health check succeeded.",
          suggestedAction: null,
        };
      }
      if (proc === "admin.getLocalTourHealthSummary") {
        return {
          totalDestinations: 7,
          totalPackages: 14,
          totalAttractions: 104,
          verifiedAttractions: 104,
          missingCoordinates: 0,
          roadAccessReviews: 0,
          missingPhotos: 12,
          packagesDynamicEnabled: 14,
          packagesDynamicUnavailable: 0,
          missingVehicleRatesCount: 0,
          missingHotelAssignmentsCount: 0,
          globalDynamicRoutingEnabled: true,
          routingProviderConfigured: true,
          routingProviderName: "ORS",
          customerPricingEnabled: false,
          destinationBreakdown: [
            {
              identifier: "pune::mumbai",
              title: "Mumbai",
              departureCity: "Pune",
              packageCount: 2,
              attractionCount: 20,
              missingCoords: 0,
              missingImgs: 2,
              missingRates: 0,
            },
          ],
        };
      }
      if (proc === "localTour.admin.listDestinationSummaries") {
        return [
          {
            id: 16,
            title: "Pune to Mumbai Darshan",
            slug: "pune-to-mumbai-darshan",
            departureCity: "Pune",
            destination: "Mumbai",
            destinationKey: "mumbai",
            shortDescription: "Day tour",
            durationDays: 1,
            nights: 0,
            totalDistanceKm: 310,
            heroImage: null,
            isActive: true,
            isCustomizable: false,
            isFeatured: false,
            oneDaySupported: true,
            maxDurationDays: 1,
            dynamicRoutingEnabled: true,
            attractionCount: 20,
            activeAttractionCount: 20,
            verifiedAttractionCount: 20,
            missingCoordsCount: 0,
            needsReviewCount: 0,
            roadAccessReviewCount: 0,
            missingPhotosCount: 2,
            vehicleRatesCount: 3,
            hotelAssignmentsCount: 0,
            zoneTravelCount: 6,
            intercityTravelCount: 1,
          },
        ];
      }
      if (proc === "localTour.admin.listVehicles") {
        return [{ id: 1, name: "Swift Dzire", isActive: true }];
      }
      if (proc === "localTour.admin.listPackages") {
        return [
          {
            id: 16,
            title: "Pune to Mumbai Darshan",
            isCustomizable: false,
          },
        ];
      }
      if (proc === "localTour.admin.getPackage") {
        return {
          id: 16,
          title: "Pune to Mumbai Darshan",
          isCustomizable: false,
          itineraryDays: [
            {
              id: 1,
              packageId: 16,
              dayNumber: 1,
              title: "Mumbai Highlights",
              description: "Full-day sightseeing from Pune.",
              items: [
                {
                  id: 101,
                  dayId: 1,
                  title: "Gateway of India",
                  locationName: "Apollo Bunder, Mumbai",
                  arrivalTime: "11:00",
                  departureTime: "11:45",
                  activityType: "sightseeing",
                  description: null,
                },
              ],
            },
          ],
        };
      }
      return [];
    };

    const isBatch = url.includes("batch=1") || procs.length > 1;
    const body = isBatch
      ? procs.map((p) => ({ result: { data: { json: resolveProc(p) } } }))
      : { result: { data: { json: resolveProc(procs[0] ?? "") } } };

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
}

test.describe("Admin Panel Redesign Batch 5 (AD-9 & AD-10)", () => {
  test("AD-9 Team & Permissions, Settings, Service Diagnostics, Health, Overview & Itinerary Builder", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await setupBatch5Mocks(page, MASTER_ADMIN);

    await page.setViewportSize({ width: 1440, height: 900 });

    // Team & Permissions
    await page.goto("/admin/administration/team");
    await expect(
      page.getByRole("heading", { name: "Team & Permissions" }),
    ).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `${SHOT_DIR}/AD9-team-permissions.png`,
      fullPage: true,
    });

    await page.getByRole("button", { name: /Add Team Member/i }).click();
    await expect(
      page.getByRole("dialog", { name: /Add team member/i }),
    ).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/AD9-team-drawer.png` });
    await page.keyboard.press("Escape");

    // Settings
    await page.goto("/admin/administration/settings");
    await expect(
      page.getByRole("heading", { name: "Settings" }),
    ).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `${SHOT_DIR}/AD9-settings.png`,
      fullPage: true,
    });

    // Service Diagnostics & Health
    await page.goto("/admin/administration/diagnostics");
    await expect(
      page.getByRole("heading", { name: "Service Diagnostics" }),
    ).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: /Test Service/i }).first().click();
    await expect(page.getByText("Operational").first()).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD9-service-diagnostics.png`,
      fullPage: true,
    });

    // Light Local Tours Overview
    await page.goto("/admin/local-tours");
    await expect(
      page.getByRole("heading", { name: "Local Tours Overview" }),
    ).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `${SHOT_DIR}/AD9-local-tours-overview.png`,
      fullPage: true,
    });

    // Light Itinerary Builder
    await page.goto("/admin/local-tours/itineraries");
    await expect(
      page.getByRole("heading", { name: "Fixed Tour Itineraries" }),
    ).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `${SHOT_DIR}/AD9-itinerary-builder.png`,
      fullPage: true,
    });

    // 12-viewport responsive matrix on key admin route
    const viewports = [
      { width: 320, height: 568 },
      { width: 360, height: 800 },
      { width: 375, height: 812 },
      { width: 390, height: 844 },
      { width: 430, height: 932 },
      { width: 768, height: 1024 },
      { width: 803, height: 1021 },
      { width: 811, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1280, height: 720 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ];
    await page.goto("/admin/administration/diagnostics");
    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(overflow, `Overflow at ${vp.width}x${vp.height}`).toBe(false);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: `${SHOT_DIR}/AD10-mobile-diagnostics.png`,
      fullPage: true,
    });

    expect(pageErrors).toEqual([]);
  });

  test("AD-10 Permission-Restricted Admin View blocks unauthorized routes", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await setupBatch5Mocks(page, SUB_ADMIN_LEADS_ONLY);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/administration/diagnostics");
    await expect(
      page.getByRole("heading", { name: "Access Restricted" }),
    ).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `${SHOT_DIR}/AD10-permission-restricted.png`,
      fullPage: true,
    });
    expect(pageErrors).toEqual([]);
  });
});
