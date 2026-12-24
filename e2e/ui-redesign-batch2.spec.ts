import { test, expect } from "@playwright/test";

const SCREENSHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots";

test.describe("UI Redesign Batch 2 — UI-4 & UI-5", () => {
  test("UI-4: Local Tours destination discovery, filters, choice modal & detail pages (Desktop)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/local-tours");

    await expect(
      page.getByRole("heading", { name: /Explore Local Tours from Pune/i }),
    ).toBeVisible({ timeout: 30000 });

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui4-listing-desktop.png`,
      fullPage: true,
    });

    // Search filter
    const searchInput = page.getByPlaceholder(/Where would you like to go/i);
    await expect(searchInput).toBeVisible();
    await searchInput.fill("Mahabaleshwar");
    await expect(page.getByText(/Mahabaleshwar/i).first()).toBeVisible();
    await searchInput.fill("");

    // Category filter chip
    const oneDayChip = page.getByRole("button", { name: /One-Day Trips/i });
    if (await oneDayChip.isVisible()) {
      await oneDayChip.click();
      await page.getByRole("button", { name: /^All/i }).first().click();
    }

    // Open destination choice modal if present
    const exploreBtn = page
      .getByRole("button", { name: /Explore Options|Choose Tour/i })
      .first();
    if (await exploreBtn.isVisible()) {
      await exploreBtn.click();
      await expect(
        page.getByText(/How would you like to explore/i),
      ).toBeVisible();
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/ui4-modal-desktop.png`,
      });
    }

    // Fixed detail page
    await page.goto("/local-tours/pune-to-mumbai-darshan");
    await expect(
      page.getByRole("heading", { name: /Mumbai/i }).first(),
    ).toBeVisible({ timeout: 20000 });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui4-detail-desktop.png`,
    });

    // Customizable detail page
    await page.goto("/local-tours/pune-darshan-custom");
    await expect(
      page.getByRole("link", { name: /Start Customizing/i }).first(),
    ).toBeVisible({ timeout: 20000 });
  });

  test("UI-4: Mobile Local Tours listing layout check", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/local-tours");

    await expect(
      page.getByRole("heading", { name: /Explore Local Tours from Pune/i }),
    ).toBeVisible({ timeout: 30000 });

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui4-listing-mobile.png`,
      fullPage: true,
    });
  });

  test("UI-5: Guided 4-step Custom Tour Configurator flow (Desktop & Mobile)", async ({
    page,
  }) => {
    // Mock evaluateCustomItinerary so Step 3 timeline is deterministic without hitting rate limits
    await page.route("**/api/trpc/localTour.evaluateCustomItinerary*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            result: {
              data: {
                json: {
                  engineVersion: "lt-c7-v1",
                  packageId: 722,
                  packageTitle: "Customizable Pune Darshan",
                  destination: "Pune",
                  travelDate: "2027-01-01",
                  selectedTourMode: "one_day",
                  feasibilityStatus: "comfortable",
                  recommendedDays: 1,
                  overnightNights: 0,
                  totalEstimatedDrivingMinutes: 45,
                  totalEstimatedSightseeingMinutes: 90,
                  totalEstimatedBreakMinutes: 45,
                  recommendMultiDayConversion: false,
                  requiresCustomerConfirmation: false,
                  multiDayReason: null,
                  oneDaySightseeingEndTime: "11:45",
                  oneDayExpectedDropoffTime: "12:15",
                  oneDayLatestDropoffDeadline: "20:00",
                  oneDayTimingOverrunMinutes: 0,
                  infeasibilityReasons: [],
                  warnings: [],
                  unscheduledAttractionIds: [],
                  accommodationPreview: null,
                  itineraryFingerprint: "fp-ui5-mock-1",
                  proposedDays: [
                    {
                      dayNumber: 1,
                      date: "2027-01-01",
                      zoneFocus: "Old Pune City",
                      startTime: "07:00",
                      endTime: "12:15",
                      totalDrivingMinutes: 45,
                      totalSightseeingMinutes: 90,
                      totalBreakMinutes: 45,
                      totalDutyMinutes: 315,
                      overnightRequired: false,
                      blocks: [
                        {
                          type: "pickup",
                          title: "Pickup from Pune",
                          startTime: "07:00",
                          endTime: "07:00",
                          durationMinutes: 0,
                          distanceKm: null,
                          travelEstimateSource: null,
                          travelEstimateMissing: false,
                          attractionId: null,
                          notes: null,
                        },
                        {
                          type: "local_travel",
                          title: "Drive to Shaniwar Wada",
                          startTime: "07:00",
                          endTime: "07:20",
                          durationMinutes: 20,
                          distanceKm: 6,
                          travelEstimateSource: "ors_live",
                          travelEstimateMissing: false,
                          attractionId: null,
                          notes: null,
                        },
                        {
                          type: "attraction",
                          title: "Shaniwar Wada",
                          startTime: "07:20",
                          endTime: "08:20",
                          durationMinutes: 60,
                          distanceKm: null,
                          travelEstimateSource: null,
                          travelEstimateMissing: false,
                          attractionId: 1,
                          notes: "18th-century Peshwa palace",
                        },
                        {
                          type: "meal_break",
                          title: "Breakfast Break",
                          startTime: "08:20",
                          endTime: "09:05",
                          durationMinutes: 45,
                          distanceKm: null,
                          travelEstimateSource: null,
                          travelEstimateMissing: false,
                          attractionId: null,
                          notes: null,
                        },
                        {
                          type: "attraction",
                          title: "Lal Mahal",
                          startTime: "09:15",
                          endTime: "09:45",
                          durationMinutes: 30,
                          distanceKm: null,
                          travelEstimateSource: null,
                          travelEstimateMissing: false,
                          attractionId: 2,
                          notes: "Historic palace",
                        },
                        {
                          type: "dropoff",
                          title: "Drop-off at Pune",
                          startTime: "12:15",
                          endTime: "12:15",
                          durationMinutes: 0,
                          distanceKm: null,
                          travelEstimateSource: null,
                          travelEstimateMissing: false,
                          attractionId: null,
                          notes: null,
                        },
                      ],
                    },
                  ],
                  removalSuggestions: [],
                  canRetainOneDayByRemovingOptional: false,
                  oneDayRetainExplanation: null,
                  timings: { dbLoadMs: 5, engineMs: 2, totalMs: 7 },
                },
              },
            },
          },
        ]),
      });
    });

    // Mock submitCustomEnquiry so no real DB mutation occurs
    await page.route("**/api/trpc/localTour.submitCustomEnquiry*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            result: {
              data: {
                json: {
                  enquiryId: 99999,
                  confirmationMessage:
                    "Thank you! Your custom tour enquiry has been received by our Pune travel team.",
                  whatsappUrl: "https://wa.me/919999999999",
                  pricingCompletenessStatus: "pending_quotation",
                  indicativePricePaise: null,
                },
              },
            },
          },
        ]),
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/local-tours/pune-darshan-custom/configure");

    await expect(
      page.getByRole("heading", { name: /How long would you like to travel/i }),
    ).toBeVisible({ timeout: 30000 });

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui5-mode-desktop.png`,
    });

    await page.getByTestId("tour-mode-one-day").click();

    // Step 1: Trip Details
    await expect(
      page.getByRole("heading", { name: /1\. Trip Details/i }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("same-pickup-drop-checkbox")).toBeChecked();

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui5-step1-desktop.png`,
    });

    await page.getByTestId("step-1-continue").click();

    // Step 2: Choose Places (zero default attractions)
    await expect(
      page.getByRole("heading", {
        name: /2\. Choose Sightseeing Places \(0 selected\)/i,
      }),
    ).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByTestId("empty-attraction-selection-state"),
    ).toBeVisible();

    // Select 2 attractions
    const toggles = page.locator('[data-testid^="attraction-toggle-"]');
    await expect(toggles.first()).toBeVisible({ timeout: 15000 });
    await toggles.nth(0).click();
    await toggles.nth(1).click();

    await expect(
      page.getByRole("heading", {
        name: /2\. Choose Sightseeing Places \(2 selected\)/i,
      }),
    ).toBeVisible();

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui5-step2-desktop.png`,
    });

    // Check mobile sticky bottom bar in Step 2
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui5-step2-mobile.png`,
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    // Step 3: Your Itinerary
    await page.getByTestId("step-2-continue").click();
    await expect(
      page.getByRole("heading", { name: /3\. Your Day-by-Day Itinerary/i }),
    ).toBeVisible({ timeout: 15000 });

    const step3Continue = page.getByTestId("step-3-continue");
    await expect(step3Continue).toBeEnabled({ timeout: 20000 });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui5-step3-desktop.png`,
    });

    // Step 4: Vehicle & Enquiry
    await step3Continue.click();
    await expect(
      page.getByRole("heading", { name: /4\. Choose Your Vehicle/i }),
    ).toBeVisible({ timeout: 15000 });

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui5-step4-desktop.png`,
    });

    await page.getByPlaceholder(/Full Name \*/i).fill("Test Traveller");
    await page
      .getByPlaceholder(/Phone \/ WhatsApp Number \*/i)
      .fill("+91 9876543210");
    await page
      .getByRole("button", { name: /Get My Personalised Quote/i })
      .click();

    await expect(
      page.getByRole("heading", {
        name: /Your Trip Enquiry Has Been Received!/i,
      }),
    ).toBeVisible({ timeout: 15000 });

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui5-success-desktop.png`,
    });
  });
});
