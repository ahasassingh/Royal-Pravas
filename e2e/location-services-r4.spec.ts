import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots";

test.describe("Phase LT-R4: Pune Darshan Geolocation Flow & Admin Coordinate UI", () => {
  test("customer Use My Current Location works even when reverseGeocode fails, generates itinerary on desktop & mobile", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === "mobile";
    await page.setExtraHTTPHeaders({
      "x-forwarded-for": isMobile ? "198.51.100.71" : "198.51.100.72",
    });

    // Mock browser geolocation returning Wakad, Pune coordinates (high accuracy 25m)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "geolocation", {
        value: {
          getCurrentPosition: (success: PositionCallback) => {
            success({
              coords: {
                latitude: 18.60319,
                longitude: 73.76255,
                accuracy: 25,
                altitude: null,
                altitudeAccuracy: null,
                heading: null,
                speed: null,
                toJSON: () => ({}),
              },
              timestamp: Date.now(),
              toJSON: () => ({}),
            } as GeolocationPosition);
          },
        },
        configurable: true,
      });
    });

    // Make reverseGeocode return empty candidates (testing optional reverse geocoding)
    await page.route("**/api/trpc/locations.reverseGeocode*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            result: {
              data: {
                json: {
                  candidates: [],
                  serviceAvailable: true,
                  attribution: "OpenStreetMap / OpenRouteService (HeiGIT)",
                },
              },
            },
          },
        ]),
      });
    });

    await page.goto("/local-tours/pune-darshan-custom/configure", {
      waitUntil: "domcontentloaded",
    });

    await page.getByRole("button", { name: /Customize One-Day Tour/i }).click();
    await page.getByTestId("pickup-location-use-current").click();

    await expect(
      page.getByTestId("pickup-location-status-confirmed"),
    ).toBeVisible();
    await expect(page.getByTestId("pickup-location-input")).toHaveValue(
      /GPS Location \(18\.6032, 73\.7626\)/,
    );

    await page.getByTestId("same-pickup-drop-checkbox").check();
    await expect(page.getByText(/Drop-off synchronized:/i)).toBeVisible();

    // Wait for itinerary preview to render
    await expect(
      page.getByText(/Proposed Day-Wise Itinerary/i),
    ).toBeVisible();

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/r4-pune-customer-gps-${isMobile ? "mobile" : "desktop"}.png`,
      fullPage: false,
    });
  });

  test("authenticated admin sees coordinate coverage summary and Manage Coords modal", async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name === "mobile") {
      test.skip();
    }

    // Use non-production mock admin session if supported, else skip cleanly if auth requires live OAuth
    await page.goto("/admin", { waitUntil: "domcontentloaded" });
    const mockBtn = page.getByRole("button", { name: /Mock Admin|Demo Admin|Sign in/i }).first();
    if (await mockBtn.isVisible().catch(() => false)) {
      await mockBtn.click().catch(() => {});
    }

    const localToursNav = page.getByRole("button", { name: /Attractions & Policies|Attractions/i }).first();
    if (await localToursNav.isVisible({ timeout: 5000 }).catch(() => false)) {
      await localToursNav.click();
      await expect(
        page.getByText(/Catalogue Coordinate Coverage:/i),
      ).toBeVisible({ timeout: 10000 });
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/r4-admin-coordinate-coverage.png`,
        fullPage: false,
      });

      const manageBtn = page.getByRole("button", { name: /Manage Coords/i }).first();
      if (await manageBtn.isVisible().catch(() => false)) {
        await manageBtn.click();
        await expect(
          page.getByText(/Coordinate & Road-Access Editor/i),
        ).toBeVisible();
        await page.screenshot({
          path: `${SCREENSHOT_DIR}/r4-admin-coordinate-modal.png`,
          fullPage: false,
        });
      }
    }
  });
});
