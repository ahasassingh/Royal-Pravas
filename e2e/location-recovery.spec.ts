import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots";

test.describe("Location Services Recovery & Interactive Map Picker", () => {
  test("map pin selection, GPS accuracy tiers, 503 fallback, and same pickup/drop sync", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === "mobile";

    // Stub OSM tile requests cleanly so offline/sandboxed Playwright never stalls on external map tiles
    await page.route("https://tile.openstreetmap.org/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          "base64",
        ),
      });
    });

    // Simulate 503 on autocomplete while reverseGeocode succeeds
    await page.route("**/api/trpc/locations.autocomplete*", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify([
          {
            error: {
              json: {
                message:
                  "Location search is temporarily unavailable. You can enter your address manually or pick on the map.",
                code: -32603,
                data: {
                  code: "SERVICE_UNAVAILABLE",
                  httpStatus: 503,
                  path: "locations.autocomplete",
                },
              },
            },
          },
        ]),
      });
    });

    await page.route("**/api/trpc/locations.reverseGeocode*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            result: {
              data: {
                json: {
                  candidates: [
                    {
                      providerName: "ors",
                      providerLocationId: "osm:way:999",
                      label: "Wakad Chowk, Pune",
                      formattedAddress:
                        "Wakad Chowk, Pimpri-Chinchwad, Pune, MH, India",
                      latitude: 18.5913,
                      longitude: 73.7389,
                      precision: "street",
                      confidence: "high",
                      source: "browser_geolocation",
                      locality: "Wakad",
                      city: "Pune",
                      region: "Maharashtra",
                      postalCode: "411057",
                    },
                  ],
                  serviceAvailable: true,
                  attribution: "OpenStreetMap / OpenRouteService (HeiGIT)",
                },
              },
            },
          },
        ]),
      });
    });

    // Mock navigator.geolocation with high-accuracy GPS (22m)
    await page.addInitScript(() => {
      const mockPos = {
        coords: {
          latitude: 18.5913,
          longitude: 73.7389,
          accuracy: 22,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
        },
        timestamp: Date.now(),
      };
      Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: {
          getCurrentPosition: (success: (pos: typeof mockPos) => void) => {
            success(mockPos);
          },
          watchPosition: () => 1,
          clearWatch: () => {},
        },
      });
    });

    await page.goto("/local-tours/pune-darshan-custom/configure");
    const oneDayBtn = page.getByTestId("tour-mode-one-day");
    await expect(oneDayBtn).toBeVisible({ timeout: 30000 });
    await oneDayBtn.click();

    const pickupInput = page.getByTestId("pickup-location-input");
    await expect(pickupInput).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // 1. Trigger autocomplete 503 and verify graceful non-blocking fallback message
    await pickupInput.fill("Wakad");
    await expect(page.getByTestId("pickup-location-error")).toContainText(
      /temporarily unavailable|map/i,
      { timeout: 8000 },
    );

    // 2. Test Use My Current Location with 22m high-accuracy GPS
    await page.getByTestId("pickup-location-use-current").click();
    await expect(
      page.getByTestId("pickup-location-status-confirmed"),
    ).toContainText(/GPS pinned \(±22m\)/, { timeout: 8000 });

    // 3. Open interactive Leaflet map picker, verify canvas, and confirm pin
    await page.getByTestId("pickup-location-map-toggle").click();
    await expect(page.getByTestId("pickup-location-map-modal")).toBeVisible({
      timeout: 8000,
    });
    await expect(page.getByTestId("pickup-location-map-canvas")).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/recovery-map-picker-${isMobile ? "mobile" : "desktop"}.png`,
    });
    await page.getByTestId("pickup-location-map-confirm").click();
    await expect(page.getByTestId("pickup-location-map-modal")).toBeHidden();
    await expect(
      page.getByTestId("pickup-location-status-confirmed"),
    ).toContainText(/Location (pinned|selected)/);

    // 4. Enable Same pickup and drop location and verify drop stays synchronized
    await page.getByTestId("same-pickup-drop-checkbox").check();
    await expect(page.getByText(/Drop-off synchronized:/i)).toBeVisible();

    // 5. Continue to Step 2 and verify zero initial attraction selection
    await page.getByTestId("step-1-continue").click();
    await expect(
      page.getByText(/2\. Choose Sightseeing Places \(0 selected\)/i),
    ).toBeVisible();
    await expect(
      page.getByTestId("empty-attraction-selection-state"),
    ).toBeVisible();
  });
});
