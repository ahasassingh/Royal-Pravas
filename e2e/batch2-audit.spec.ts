import { test, expect } from "@playwright/test";

const SCREENSHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots";

const MOBILE_VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
] as const;

test.describe("Batch 2 Functional Regression & Visual Audit (No evaluateCustomItinerary Mock)", () => {
  test("Visual & Functional: Desktop UI-4 listing, choice modal, and UI-5 real routing + conversion + confirmation invalidation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Desktop Local Tours listing (wait for actual cards, not skeleton)
    await page.goto("/local-tours");
    await expect(
      page.getByRole("heading", { name: /Explore Local Tours from Pune/i }),
    ).toBeVisible({ timeout: 30000 });
    await expect(
      page.getByRole("heading", { name: /Mahabaleshwar/i }).first(),
    ).toBeVisible({ timeout: 20000 });

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/audit-ui4-listing-desktop.png`,
      fullPage: true,
    });

    // 2. Destination choice modal
    const mahaBtn = page
      .getByRole("button", { name: /Explore Mahabaleshwar/i })
      .first();
    await mahaBtn.click();
    await expect(
      page.getByText(/How would you like to explore/i),
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/audit-ui4-modal-desktop.png`,
    });

    // Navigate via Customize My Tour
    await page.getByRole("link", { name: /Build My Tour/i }).click();
    await expect(
      page.getByRole("heading", { name: /How long would you like to travel/i }),
    ).toBeVisible({ timeout: 20000 });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/audit-ui5-mode-desktop.png`,
    });

    // Zero conversion popup on initial load
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // 3. Choose One-Day Tour
    await page.getByTestId("tour-mode-one-day").click();
    await expect(
      page.getByRole("heading", { name: /1\. Trip Details/i }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("same-pickup-drop-checkbox")).toBeChecked();

    // Test traveller counters & preservation across steps
    await page.getByRole("button", { name: "Increase adults" }).click();
    await expect(page.getByText(/Travellers \(3 guests\)/i)).toBeVisible();

    // Set manual pickup with landmark so real routing/evaluation runs
    await page.getByTestId("pickup-location-input").fill("Wakad Chowk, Pune");
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/audit-ui5-step1-desktop.png`,
    });

    // Continue to Step 2
    await page.getByTestId("step-1-continue").click();
    await expect(
      page.getByRole("heading", {
        name: /2\. Choose Sightseeing Places \(0 selected\)/i,
      }),
    ).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByTestId("empty-attraction-selection-state"),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Back to Step 1 and verify input preservation
    await page.getByRole("button", { name: /Back to Trip Details/i }).click();
    await expect(page.getByText(/Travellers \(3 guests\)/i)).toBeVisible();
    await expect(page.getByTestId("pickup-location-input")).toHaveValue(
      "Wakad Chowk, Pune",
    );
    await page.getByTestId("step-1-continue").click();

    // Select 1 attraction -> fits in One-Day Mahabaleshwar
    const toggles = page.locator('[data-testid^="attraction-toggle-"]');
    await expect(toggles.first()).toBeVisible({ timeout: 15000 });
    await toggles.nth(0).click();
    await expect(
      page.getByRole("heading", {
        name: /2\. Choose Sightseeing Places \(1 selected\)/i,
      }),
    ).toBeVisible();

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/audit-ui5-step2-desktop.png`,
    });

    // Step 3: Real itinerary timeline (NO MOCK)
    await page.getByTestId("step-2-continue").click();
    await expect(
      page.getByRole("heading", { name: /3\. Your Day-by-Day Itinerary/i }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("step-3-continue")).toBeEnabled({
      timeout: 20000,
    });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/audit-ui5-step3-desktop.png`,
    });

    // Step 4: Vehicle & Enquiry Form (do NOT submit to prod DB)
    await page.getByTestId("step-3-continue").click();
    await expect(
      page.getByRole("heading", { name: /4\. Choose Your Vehicle/i }),
    ).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByRole("button", { name: /Get My Personalised Quote/i }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/audit-ui5-step4-desktop.png`,
    });

    // Go back to Step 2 and select many attractions to trigger genuine One-Day conversion modal
    await page.getByRole("button", { name: /Back to Itinerary/i }).click();
    await page.getByRole("button", { name: /Back to Places/i }).click();

    const count = await toggles.count();
    for (let i = 1; i < Math.min(count, 8); i++) {
      await toggles.nth(i).click();
      const dialogVisible = await page
        .getByRole("dialog")
        .isVisible()
        .catch(() => false);
      if (dialogVisible) break;
    }

    const conversionModal = page.getByRole("dialog");
    await expect(conversionModal).toBeVisible({ timeout: 20000 });
    await expect(
      page.getByRole("heading", { name: /A Little More Time to Explore/i }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/audit-ui5-conversion-modal-desktop.png`,
    });

    // Convert to Multi-Day Tour and verify selected attractions survive
    const selectedBefore = await page
      .getByRole("heading", { name: /2\. Choose Sightseeing Places/i })
      .textContent();
    await page
      .getByRole("button", { name: /Convert to Multi-Day Tour/i })
      .click();
    await expect(conversionModal).toBeHidden();
    await expect(page.getByText(/Multi-Day Tour \(2\+ Days\)/i)).toBeVisible();
    const selectedAfter = await page
      .getByRole("heading", { name: /2\. Choose Sightseeing Places/i })
      .textContent();
    expect(selectedAfter).toBe(selectedBefore);

    // Go to Step 3, confirm Multi-Day schedule, then modify attractions to verify confirmation invalidates
    await page.getByTestId("step-2-continue").click();
    const confirmBtn = page.getByRole("button", { name: /Confirm Schedule/i });
    await expect(confirmBtn).toBeVisible({ timeout: 20000 });
    await confirmBtn.click();
    await expect(page.getByText(/^Confirmed$/i)).toBeVisible();

    // Material input change: remove 1 attraction -> confirmation must invalidate
    await page.getByRole("button", { name: /Back to Places/i }).click();
    await toggles.nth(0).click();
    await page.getByTestId("step-2-continue").click();
    await expect(
      page.getByRole("button", { name: /Confirm Schedule/i }),
    ).toBeVisible({ timeout: 20000 });
  });

  for (const vp of MOBILE_VIEWPORTS) {
    test(`Mobile journey & overflow check at ${vp.width}x${vp.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(vp);

      await page.goto("/local-tours");
      await expect(
        page.getByRole("heading", { name: /Explore Local Tours from Pune/i }),
      ).toBeVisible({ timeout: 30000 });
      await expect(
        page.getByRole("heading", { name: /Mahabaleshwar/i }).first(),
      ).toBeVisible({ timeout: 20000 });

      const overflowListing = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2,
      );
      expect(overflowListing).toBe(false);

      if (vp.width === 390) {
        await page.screenshot({
          path: `${SCREENSHOT_DIR}/audit-ui4-listing-mobile.png`,
          fullPage: true,
        });
      }

      // Check WhatsApp button visibility
      await expect(page.getByTestId("floating-whatsapp-button")).toBeVisible();

      // Open destination choice modal & check no overflow
      await page
        .getByRole("button", { name: /Explore Pune Local Sightseeing/i })
        .first()
        .click();
      await expect(
        page.getByText(/How would you like to explore/i),
      ).toBeVisible();
      await page.getByRole("link", { name: /Build My Tour/i }).click();

      await expect(
        page.getByRole("heading", {
          name: /How long would you like to travel/i,
        }),
      ).toBeVisible({ timeout: 20000 });
      const overflowMode = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2,
      );
      expect(overflowMode).toBe(false);

      await page.getByTestId("tour-mode-one-day").click();
      await expect(
        page.getByRole("heading", { name: /1\. Trip Details/i }),
      ).toBeVisible({ timeout: 15000 });
      const overflowStep1 = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2,
      );
      expect(overflowStep1).toBe(false);

      await page.getByTestId("step-1-continue").click();
      await expect(
        page.getByRole("heading", {
          name: /2\. Choose Sightseeing Places \(0 selected\)/i,
        }),
      ).toBeVisible({ timeout: 15000 });

      const toggles = page.locator('[data-testid^="attraction-toggle-"]');
      await expect(toggles.first()).toBeVisible({ timeout: 15000 });
      await toggles.nth(0).click();

      // Sticky bottom summary visible on mobile (<1024px)
      await expect(page.getByText(/1 place selected/i)).toBeVisible();
      const overflowStep2 = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2,
      );
      expect(overflowStep2).toBe(false);
    });
  }
});
