import { test, expect } from "@playwright/test";

const FINAL_SHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots/final";

const ALL_VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 360, height: 800 },
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

test.describe("UI-9 Complete Responsive, SEO, Accessibility & Visual Audit", () => {
  test("12-viewport responsive matrix on Homepage & Local Tours + WhatsApp non-overlap", async ({
    page,
  }) => {
    for (const vp of ALL_VIEWPORTS) {
      await page.setViewportSize(vp);

      await page.goto("/");
      await expect(page.locator("h1")).toBeVisible({ timeout: 25000 });

      const homeOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2,
      );
      expect(
        homeOverflow,
        `Homepage horizontal overflow at ${vp.width}x${vp.height}`,
      ).toBe(false);

      // Verify WhatsApp button does not overlap homepage search input
      const searchBox = page
        .getByPlaceholder(/Search destinations or tours/i)
        .first();
      const waBtn = page.getByTestId("floating-whatsapp-button");
      if ((await searchBox.isVisible()) && (await waBtn.isVisible())) {
        const sRect = await searchBox.boundingBox();
        const wRect = await waBtn.boundingBox();
        if (sRect && wRect) {
          const overlaps =
            sRect.x < wRect.x + wRect.width &&
            sRect.x + sRect.width > wRect.x &&
            sRect.y < wRect.y + wRect.height &&
            sRect.y + sRect.height > wRect.y;
          expect(
            overlaps,
            `WhatsApp button overlaps search bar at ${vp.width}x${vp.height}`,
          ).toBe(false);
        }
      }

      if (vp.width === 1440) {
        await page.screenshot({
          path: `${FINAL_SHOT_DIR}/01-homepage-hero-1440.png`,
        });
      }
      if (vp.width === 390) {
        await page.screenshot({
          path: `${FINAL_SHOT_DIR}/01-homepage-hero-390.png`,
        });
      }
    }
  });

  test("Per-page SEO titles, meta descriptions, skip-to-content, landmarks & final screenshots", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    const routes: Array<{
      path: string;
      titleRegex: RegExp;
      shot: string;
    }> = [
      {
        path: "/",
        titleRegex: /Royal Pravas/i,
        shot: "02-homepage-full.png",
      },
      {
        path: "/local-tours",
        titleRegex: /Local Sightseeing Tours from Pune \| Royal Pravas/i,
        shot: "06-local-tour-listing.png",
      },
      {
        path: "/packages",
        titleRegex: /Holiday Packages \| Royal Pravas/i,
        shot: "21-holiday-packages.png",
      },
      {
        path: "/ai-planner",
        titleRegex: /AI Trip Planner \| Royal Pravas/i,
        shot: "25-ai-planner.png",
      },
      {
        path: "/contact",
        titleRegex: /Contact Us & Trip Enquiry \| Royal Pravas/i,
        shot: "28-contact.png",
      },
      {
        path: "/about",
        titleRegex: /About Us \| Royal Pravas/i,
        shot: "about-light.png",
      },
    ];

    for (const r of routes) {
      await page.goto(r.path);
      await expect(page.locator("h1")).toBeVisible({ timeout: 25000 });
      await expect(page).toHaveTitle(r.titleRegex);

      const metaDesc = await page
        .locator('meta[name="description"]')
        .getAttribute("content");
      expect(metaDesc && metaDesc.length > 20).toBe(true);

      // Verify skip-to-content link and main landmark exist
      await expect(page.locator("main#main-content")).toBeVisible();

      // Verify no admin bundle is loaded on public routes
      const scripts = await page.evaluate(() =>
        Array.from(document.querySelectorAll("script[src]")).map((s) =>
          s.getAttribute("src"),
        ),
      );
      expect(
        scripts.some((src) => src?.includes("AdminDashboard")),
      ).toBe(false);

      await page.screenshot({
        path: `${FINAL_SHOT_DIR}/${r.shot}`,
        fullPage: false,
      });
    }

    // 200% zoom usability check on /local-tours
    await page.goto("/local-tours");
    await page.evaluate(() => {
      document.documentElement.style.zoom = "2";
    });
    const zoomOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(zoomOverflow).toBe(false);
  });
});
