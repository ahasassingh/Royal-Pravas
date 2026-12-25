import { test, expect, type Page } from "@playwright/test";

const SHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots/admin-batch3";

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

const PACKAGES = [
  {
    id: 16,
    title: "Pune to Mumbai Darshan",
    slug: "pune-to-mumbai-darshan",
    departureCity: "Pune",
    destination: "Mumbai",
    destinationKey: "mumbai",
    shortDescription: "Classic one-day sightseeing tour of Mumbai.",
    description: "Full-day Mumbai sightseeing from Pune.",
    durationDays: 1,
    nights: 0,
    totalDistanceKm: "310",
    heroImage: "/images/local-tours/mumbai-darshan.jpg",
    inclusions: ["Private AC Vehicle", "Driver Allowance"],
    exclusions: ["Monument Entry Fees"],
    importantInformation: "Early 6:30 AM departure recommended.",
    cancellationPolicy: "Free cancellation up to 48 hours prior.",
    isActive: true,
    isCustomizable: false,
    isFeatured: true,
    oneDaySupported: true,
    maxDurationDays: 1,
    dynamicRoutingEnabled: true,
    attractionCount: 6,
    activeAttractionCount: 6,
    verifiedAttractionCount: 6,
    missingCoordsCount: 0,
    needsReviewCount: 0,
    roadAccessReviewCount: 0,
    missingPhotosCount: 0,
    vehicleRatesCount: 3,
    hotelAssignmentsCount: 0,
    zoneTravelCount: 6,
    intercityTravelCount: 1,
    updatedAt: "2026-12-20T00:00:00.000Z",
  },
  {
    id: 194,
    title: "Customizable Pune to Mumbai Darshan",
    slug: "custom-pune-to-mumbai-darshan",
    departureCity: "Pune",
    destination: "Mumbai",
    destinationKey: "mumbai",
    shortDescription: "Customize your Mumbai sightseeing stops and duration.",
    description: "Choose your own Mumbai attractions.",
    durationDays: 1,
    nights: 0,
    totalDistanceKm: "310",
    heroImage: "/images/local-tours/mumbai-darshan.jpg",
    inclusions: ["Private AC Vehicle"],
    exclusions: ["Meals"],
    importantInformation: null,
    cancellationPolicy: null,
    isActive: true,
    isCustomizable: true,
    isFeatured: true,
    oneDaySupported: true,
    maxDurationDays: 4,
    dynamicRoutingEnabled: true,
    attractionCount: 6,
    activeAttractionCount: 6,
    verifiedAttractionCount: 5,
    missingCoordsCount: 0,
    needsReviewCount: 1,
    roadAccessReviewCount: 0,
    missingPhotosCount: 0,
    vehicleRatesCount: 3,
    hotelAssignmentsCount: 1,
    zoneTravelCount: 6,
    intercityTravelCount: 1,
    updatedAt: "2026-12-20T00:00:00.000Z",
  },
];

const ATTRACTIONS = [
  {
    id: 101,
    name: "Gateway of India",
    destination: "Mumbai",
    destinationKey: "mumbai",
    zone: "South Mumbai",
    zoneKey: "south-mumbai",
    category: "heritage",
    shortDescription: "Iconic waterfront arch monument in Colaba.",
    estimatedVisitMinutes: 45,
    recommendedVisitTime: "morning",
    openingHoursMode: "open_24_hours",
    openingTime: null,
    closingTime: null,
    weeklyClosureDays: [],
    indicativeEntryFeePaise: 0,
    walkingIntensity: "low",
    accessibilityInfo: "Flat promenade",
    transportMode: "road",
    images: ["/images/local-tours/mumbai-darshan.jpg"],
    isActive: true,
    latitude: "18.92198",
    longitude: "72.83465",
    coordinateSource: "manual_agency",
    coordinateVerificationStatus: "agency_verified",
    roadAccessible: true,
    roadAccessLabel: "Apollo Bunder Drop-off",
    roadAccessLatitude: "18.92220",
    roadAccessLongitude: "72.83420",
    sameStopGroupKey: null,
    updatedAt: "2026-12-20T00:00:00.000Z",
  },
  {
    id: 102,
    name: "Elephanta Caves",
    destination: "Mumbai",
    destinationKey: "mumbai",
    zone: "South Mumbai",
    zoneKey: "south-mumbai",
    category: "heritage",
    shortDescription: "UNESCO rock-cut caves reached by ferry from Gateway.",
    estimatedVisitMinutes: 180,
    recommendedVisitTime: "morning",
    openingHoursMode: "fixed_hours",
    openingTime: "09:00",
    closingTime: "17:30",
    weeklyClosureDays: ["monday"],
    indicativeEntryFeePaise: 4000,
    walkingIntensity: "high",
    accessibilityInfo: "Steps to cave entrance",
    transportMode: "ferry_or_non_road",
    images: [],
    isActive: true,
    latitude: "18.96335",
    longitude: "72.93149",
    coordinateSource: "manual_agency",
    coordinateVerificationStatus: "agency_verified",
    roadAccessible: false,
    roadAccessLabel: "Gateway of India Ferry Jetty",
    roadAccessLatitude: "18.92180",
    roadAccessLongitude: "72.83470",
    sameStopGroupKey: "gateway-jetty",
    updatedAt: "2026-12-20T00:00:00.000Z",
  },
  {
    id: 103,
    name: "Marine Drive",
    destination: "Mumbai",
    destinationKey: "mumbai",
    zone: "South Mumbai",
    zoneKey: "south-mumbai",
    category: "scenic",
    shortDescription: "Queen's Necklace coastal promenade.",
    estimatedVisitMinutes: 40,
    recommendedVisitTime: "evening",
    openingHoursMode: "open_24_hours",
    openingTime: null,
    closingTime: null,
    weeklyClosureDays: [],
    indicativeEntryFeePaise: 0,
    walkingIntensity: "low",
    accessibilityInfo: null,
    transportMode: "road",
    images: [],
    isActive: true,
    latitude: "18.94389",
    longitude: "72.82315",
    coordinateSource: "ors_geocoded",
    coordinateVerificationStatus: "needs_review",
    roadAccessible: true,
    roadAccessLabel: null,
    roadAccessLatitude: null,
    roadAccessLongitude: null,
    sameStopGroupKey: null,
    updatedAt: "2026-12-20T00:00:00.000Z",
  },
];

const PLANNING_POLICY = {
  dynamicRoutingEnabled: true,
  defaultTravelPace: "balanced",
  oneDaySupported: true,
  maxDurationDays: 4,
  comfortableDailyMinutes: 480,
  maxDailyMinutes: 660,
  lunchBreakMinutes: 45,
  otherRestMinutes: 20,
  trafficBufferPercent: 15,
  childSeniorBufferMinutes: 15,
  recommendedAttractionsPerDay: 4,
  maxAttractionsPerDay: 6,
  driverConstraints: {
    maxDriverDutyMinutes: 720,
    maxDrivingMinutes: 540,
    continuousDrivingLimitMinutes: 240,
    requiredDriverRestMinutes: 30,
    minOvernightRestMinutes: 540,
  },
};

async function setupBatch3Mocks(page: Page) {
  await page.route("**/api/trpc/**", async (route) => {
    const url = route.request().url();
    const afterTrpc = url.split("/api/trpc/")[1]?.split("?")[0] ?? "";
    const procs = afterTrpc.split(",");

    const resolveProc = (proc: string): unknown => {
      if (proc === "auth.me") return SYNTHETIC_ADMIN_USER;
      if (proc === "localTour.admin.listDestinationSummaries") return PACKAGES;
      if (proc === "localTour.admin.listPackages") return PACKAGES;
      if (proc === "localTour.admin.getPackage") {
        return PACKAGES[1];
      }
      if (proc === "localTour.admin.listAttractions") return ATTRACTIONS;
      if (proc === "localTour.admin.getLocationDiagnostics") {
        return {
          provider: "ors",
          orsApiKeyConfigured: true,
          dynamicRoutingEnabled: true,
          geocodingConfigured: true,
          routingConfigured: true,
          geocodingBaseUrl: "https://api.openrouteservice.org",
          routingBaseUrl: "https://api.openrouteservice.org",
          rateLimitSecretConfigured: true,
        };
      }
      if (proc === "localTour.admin.getPackagePlanningConfig") {
        return {
          packageId: 194,
          isCustomizable: true,
          oneDaySupported: true,
          maxDurationDays: 4,
          dynamicRoutingEnabled: true,
          planningPolicy: PLANNING_POLICY,
          attractions: ATTRACTIONS.map((a, idx) => ({
            id: 500 + idx,
            packageId: 194,
            attractionId: a.id,
            displayOrder: idx,
            isDefaultSelected: false,
            isMandatory: false,
            visitDurationOverrideMinutes: null,
            attraction: a,
          })),
        };
      }
      if (proc === "localTour.admin.listZoneTravelTimes") {
        return [
          {
            id: 1,
            destination: "Mumbai",
            destinationKey: "mumbai",
            fromZone: "South Mumbai",
            fromZoneKey: "south-mumbai",
            toZone: "Central Mumbai",
            toZoneKey: "central-mumbai",
            estimatedMinutes: 35,
            estimatedDistanceKm: "14.2",
            estimateSource: "admin_configured",
            verificationStatus: "agency_verified",
            notes: "Via Eastern Freeway",
          },
          {
            id: 2,
            destination: "Mumbai",
            destinationKey: "mumbai",
            fromZone: "Central Mumbai",
            fromZoneKey: "central-mumbai",
            toZone: "South Mumbai",
            toZoneKey: "south-mumbai",
            estimatedMinutes: 45,
            estimatedDistanceKm: "14.2",
            estimateSource: "admin_configured",
            verificationStatus: "agency_verified",
            notes: "Evening southbound traffic",
          },
        ];
      }
      if (proc === "localTour.admin.listIntercityTravelTimes") {
        return [
          {
            id: 11,
            originCity: "Pune",
            originCityKey: "pune",
            destination: "Mumbai",
            destinationKey: "mumbai",
            destinationEntryZone: null,
            destinationEntryZoneKey: null,
            estimatedMinutes: 195,
            estimatedDistanceKm: "149",
            estimateSource: "admin_configured",
            verificationStatus: "agency_verified",
            notes: "Pune–Mumbai Expressway",
          },
        ];
      }
      if (proc === "localTour.admin.simulateFeasibility") {
        return {
          recommendedDays: 1,
          overnightNights: 0,
          feasibilityStatus: "comfortable",
          selectedAttractionCount: 2,
          scheduledAttractionCount: 2,
          totalDriverDrivingMinutes: 390,
          totalVisitMinutes: 85,
          unscheduledAttractions: [],
          warnings: [],
          proposedDays: [
            {
              dayNumber: 1,
              date: "2027-01-15",
              title: "Day 1 — Mumbai",
              startTime: "07:00",
              endTime: "19:30",
              driverDutyMinutes: 750,
              blocks: [
                {
                  category: "intercity_travel",
                  title: "Pune (Wakad) to Gateway of India",
                  startTime: "07:00",
                  endTime: "10:15",
                  durationMinutes: 195,
                  estimatedDistanceKm: 152,
                  travelEstimateSource: "provider_routing",
                },
                {
                  category: "sightseeing",
                  title: "Gateway of India",
                  startTime: "10:15",
                  endTime: "11:00",
                  durationMinutes: 45,
                },
                {
                  category: "local_travel",
                  title: "Gateway of India to Marine Drive",
                  startTime: "11:00",
                  endTime: "11:15",
                  durationMinutes: 15,
                  estimatedDistanceKm: 3.4,
                  travelEstimateSource: "provider_routing",
                },
                {
                  category: "sightseeing",
                  title: "Marine Drive",
                  startTime: "11:15",
                  endTime: "11:55",
                  durationMinutes: 40,
                },
              ],
            },
          ],
        };
      }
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

test.describe("Admin Panel Redesign Batch 3 (AD-5 & AD-6)", () => {
  test("AD-5 Destinations, Workspace, Overview, Variants, Editor & Mobile", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await setupBatch3Mocks(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/local-tours/destinations");
    await expect(page.getByText("Local Tour Destinations")).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: `${SHOT_DIR}/AD5-destination-list.png`,
      fullPage: true,
    });

    // Destination Workspace -> Overview
    await page.getByRole("button", { name: "Manage" }).first().click();
    await expect(
      page.getByRole("heading", { name: "Mumbai", exact: true }),
    ).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `${SHOT_DIR}/AD5-destination-workspace.png`,
      fullPage: true,
    });
    await page.screenshot({
      path: `${SHOT_DIR}/AD5-destination-overview.png`,
      fullPage: true,
    });

    // Package Variants tab
    await page.getByRole("button", { name: /^Packages$/i }).click();
    await expect(
      page.getByText("Package Variants in Mumbai"),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD5-package-variants.png`,
      fullPage: true,
    });

    // Package Editor Drawer
    await page.getByRole("button", { name: /Edit Package/i }).click();
    await expect(
      page.getByRole("dialog", { name: /Edit tour package/i }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD5-package-editor.png`,
    });
    await page.keyboard.press("Escape");

    // Mobile 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/local-tours/destinations");
    await expect(page.getByText("Local Tour Destinations")).toBeVisible();
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    expect(pageErrors).toEqual([]);
    await page.screenshot({
      path: `${SHOT_DIR}/AD5-mobile-destinations.png`,
      fullPage: true,
    });
  });

  test("AD-6 Attractions, Coordinates, Planning Rules, Travel Times & Test Tour Planner", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await setupBatch3Mocks(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/local-tours/attractions");
    await expect(page.getByText("Gateway of India").first()).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-attraction-catalogue.png`,
      fullPage: true,
    });

    // Filter
    await page
      .getByLabel("Filter by location status")
      .selectOption("needs_review");
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-attraction-filtering.png`,
      fullPage: true,
    });
    await page.getByLabel("Filter by location status").selectOption("all");

    // Attraction Editor Drawer
    await page.getByRole("button", { name: /^Edit$/i }).first().click();
    await expect(
      page.getByRole("dialog", { name: /Edit attraction/i }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-attraction-editor.png`,
    });
    await page.keyboard.press("Escape");

    // Coordinate & Road Access Drawer
    await page.getByRole("button", { name: /^Location$/i }).nth(1).click();
    await expect(
      page.getByRole("dialog", { name: /Manage attraction coordinates/i }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-coordinate-editor.png`,
    });
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-road-access-map.png`,
    });
    await page.keyboard.press("Escape");

    // Package Assignments
    await page.getByRole("button", { name: "Package Assignments" }).click();
    await expect(
      page.getByText(/Assigned to Package/i),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-attraction-assignments.png`,
      fullPage: true,
    });

    // Planning Rules & Driver Safety
    await page.getByRole("button", { name: "Planning Rules" }).click();
    await expect(page.getByText("Tour Planning Rules")).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-planning-rules.png`,
      fullPage: true,
    });
    await page.getByText(/Driver Safety/i).scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-driver-safety.png`,
    });

    // Travel Times: Table, Matrix, Intercity
    await page.getByRole("button", { name: "Travel Times" }).click();
    await expect(
      page.getByRole("cell", { name: "South Mumbai" }).first(),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-travel-time-table.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: "Matrix View" }).click();
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-travel-time-matrix.png`,
      fullPage: true,
    });
    await page
      .getByRole("button", { name: /Intercity Travel Times/i })
      .click();
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-intercity-travel.png`,
      fullPage: true,
    });

    // Test Tour Planner + Results + Diagnostics
    await page.getByRole("button", { name: "Test Tour Planner" }).click();
    await expect(
      page.getByRole("heading", { name: "Test Tour Planner" }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-test-tour-planner.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: /Run Test Tour/i }).click();
    await expect(page.getByText("Simulation Summary")).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-simulation-results.png`,
      fullPage: true,
    });
    await page.getByText("Travel Calculation Details").click();
    await expect(page.getByText("Road Routing Provider").first()).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-routing-diagnostics.png`,
      fullPage: true,
    });

    // Tablet 803x1021
    await page.setViewportSize({ width: 803, height: 1021 });
    await page.goto("/admin/local-tours/destinations/pune--mumbai");
    await expect(
      page.getByRole("heading", { name: "Mumbai", exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-tablet-803.png`,
      fullPage: true,
    });

    // Mobile 390x844 Attractions
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/local-tours/attractions");
    await expect(
      page.locator("text=Gateway of India >> visible=true").first(),
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
    await page.screenshot({
      path: `${SHOT_DIR}/AD6-mobile-attractions.png`,
      fullPage: true,
    });
  });
});
