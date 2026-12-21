import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots";

test.describe("Phase LT-R1: Location Autocomplete & Pickup/Drop UI", () => {
  test("autocomplete selection, same pickup/drop sync, manual fallback, and geolocation denial", async ({
    page,
    context,
  }, testInfo) => {
    const isMobile = testInfo.project.name === "mobile";

    // Mock tRPC locations.autocomplete & locations.geocode so E2E is deterministic
    await page.route("**/api/trpc/locations.autocomplete*", async (route) => {
      const result = {
        result: {
          data: {
            json: {
              suggestions: [
                {
                  providerName: "ors",
                  providerLocationId: "osm:node:1001",
                  label: "Kothrud Stand",
                  formattedAddress: "Kothrud Stand, Pune, Maharashtra, India",
                  latitude: 18.5074,
                  longitude: 73.8077,
                  precision: "exact",
                  confidence: "high",
                  source: "autocomplete",
                  locality: "Kothrud",
                  city: "Pune",
                  region: "Maharashtra",
                  postalCode: "411038",
                },
              ],
              serviceAvailable: true,
              attribution: "OpenStreetMap / OpenRouteService (HeiGIT)",
            },
          },
        },
      };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([result]),
      });
    });

    await page.route("**/api/trpc/locations.geocode*", async (route) => {
      const result = {
        result: {
          data: {
            json: {
              candidates: [],
              serviceAvailable: true,
              attribution: "OpenStreetMap / OpenRouteService (HeiGIT)",
            },
          },
        },
      };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([result]),
      });
    });

    await page.goto("/local-tours/pune-darshan-custom/configure", {
      waitUntil: "domcontentloaded",
    });

    const oneDayBtn = page.getByRole("button", {
      name: /Customize One-Day Tour/i,
    });
    await expect(oneDayBtn).toBeVisible();
    await oneDayBtn.click();

    const pickupInput = page.getByTestId("pickup-location-input");
    await expect(pickupInput).toBeVisible();
    await pickupInput.fill("Kothrud");

    const suggestion = page.getByTestId("pickup-location-suggestion-0");
    await expect(suggestion).toBeVisible();
    await expect(
      page
        .getByTestId("pickup-location-suggestions")
        .getByText(/OpenStreetMap \/ OpenRouteService \(HeiGIT\)/i),
    ).toBeVisible();

    if (!isMobile) {
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/r1-pickup-autocomplete-desktop.png`,
        fullPage: false,
      });
    }

    await suggestion.click();
    await expect(
      page.getByTestId("pickup-location-status-confirmed"),
    ).toBeVisible();

    // Same pickup & drop sync
    const sameCheckbox = page.getByTestId("same-pickup-drop-checkbox");
    await sameCheckbox.check();
    await expect(page.getByText(/Drop-off synchronized:/i)).toBeVisible();
    await expect(page.getByTestId("drop-location-input")).toHaveCount(0);

    // Uncheck restores independent drop input
    await sameCheckbox.uncheck();
    await expect(page.getByTestId("drop-location-input")).toBeVisible();

    // Manual address fallback
    await page.getByTestId("drop-location-manual-toggle").click();
    await expect(page.getByTestId("drop-location-manual-panel")).toBeVisible();
    await page.getByTestId("drop-location-manual-locality").fill("Baner");
    await page.getByTestId("drop-location-manual-pin").fill("411045");
    await page.getByTestId("drop-location-manual-apply").click();
    await expect(page.getByTestId("drop-location-input")).toHaveValue(/Baner/);

    // Geolocation denial graceful error
    await context.clearPermissions();
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "geolocation", {
        value: {
          getCurrentPosition: (
            _success: PositionCallback,
            error?: PositionErrorCallback,
          ) => {
            error?.({
              code: 1,
              message: "User denied Geolocation",
              PERMISSION_DENIED: 1,
              POSITION_UNAVAILABLE: 2,
              TIMEOUT: 3,
            } as GeolocationPositionError);
          },
        },
        configurable: true,
      });
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page
      .getByRole("button", { name: /Customize One-Day Tour/i })
      .click();
    await page.getByTestId("pickup-location-use-current").click();
    await expect(page.getByTestId("pickup-location-error")).toBeVisible();

    if (isMobile) {
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/r1-pickup-mobile.png`,
        fullPage: false,
      });
    }
  });
});
