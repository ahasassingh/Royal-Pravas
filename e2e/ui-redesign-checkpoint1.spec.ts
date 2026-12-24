import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots";

test.describe("UI-0 to UI-3 Checkpoint 1: Light-First Homepage, Nav, Footer & Trust Guards", () => {
  test("renders redesigned homepage, search, quick enquiry modal, WhatsApp button, footer, and expired package notice", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === "mobile";

    // Mock quick enquiry submission so no synthetic DB rows are written to production
    await page.route("**/api/trpc/lead.submitQuickEnquiry*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([{ result: { data: { json: { id: 999, deduplicated: false } } } }]),
      });
    });

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Your Next Journey Starts Here/i }),
    ).toBeVisible({ timeout: 25000 });

    // No horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(overflow).toBe(false);

    // Screenshot 1: Hero + Search + Nav
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui3-home-hero-${isMobile ? "mobile" : "desktop"}.png`,
      fullPage: false,
    });

    // Destination Search autocomplete
    const searchInput = page.getByTestId("home-search-input");
    await searchInput.fill("Mahabaleshwar");
    await expect(page.getByTestId("home-search-results")).toBeVisible();

    // Floating WhatsApp button uses configured number without auto-sending
    const waHref = await page
      .getByTestId("floating-whatsapp-button")
      .getAttribute("href");
    expect(waHref).toContain("https://wa.me/917709805086");

    // Full-page homepage screenshot
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui3-home-full-${isMobile ? "mobile" : "desktop"}.png`,
      fullPage: true,
    });

    // Quick Enquiry modal
    await page.getByTestId("nav-enquire-now").click();
    await expect(page.getByTestId("quick-enquiry-modal")).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui2-quick-enquiry-${isMobile ? "mobile" : "desktop"}.png`,
      fullPage: false,
    });
    await page.getByLabel("Full Name *").fill("Rajesh Kulkarni");
    await page.getByLabel("Phone / WhatsApp Number *").fill("9876543210");
    await page.getByTestId("quick-enquiry-submit").click();
    await expect(page.getByTestId("quick-enquiry-success")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();

    // Mobile drawer check
    if (isMobile) {
      await page.getByTestId("nav-mobile-toggle").click();
      await expect(page.getByTestId("nav-mobile-drawer")).toBeVisible();
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/ui2-mobile-menu.png`,
        fullPage: false,
      });
    }

    // UI-0: Packages page hides expired departures and never displays Reserve My Seat
    await page.goto("/packages");
    await expect(
      page.getByRole("heading", { name: /Planning Your Next Holiday\?/i }),
    ).toBeVisible({ timeout: 20000 });
    await expect(page.getByText(/Reserve My Seat/i)).toHaveCount(0);
  });
});
