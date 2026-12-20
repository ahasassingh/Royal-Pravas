import path from "node:path";
import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = path.resolve(
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots",
);

test.describe("Live Published Local Tours Listing & All 7 Customizable Packages", () => {
  test.beforeAll(() => {
    mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test("verifies All Tours (14), Fixed Tours (7), Customizable Tours (7), and all 7 published configurators without creating enquiries", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === "mobile";

    await page.goto("/local-tours", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("button", { name: "All Tours" }),
    ).toBeVisible({ timeout: 30000 });

    // Wait for initial All Tours count ("Showing 14 of 14 tours")
    await expect(page.getByText(/Showing 14 of 14 tours/i)).toBeVisible({
      timeout: 20000,
    });
    if (!isMobile) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "listing-all-tours.png"),
        fullPage: false,
      });
    }

    // Verify Fixed Tours filter (7 fixed)
    await page.getByRole("button", { name: "Fixed Tours" }).click();
    await expect(page.getByText(/Showing 7 of 7 tours/i)).toBeVisible({
      timeout: 15000,
    });

    // Verify Customizable Tours filter (7 customizable)
    await page.getByRole("button", { name: "Customizable Tours" }).click();
    await expect(page.getByText(/Showing 7 of 7 tours/i)).toBeVisible({
      timeout: 15000,
    });
    await expect(
      page.getByRole("link", { name: "Configure Your Trip" }),
    ).toHaveCount(7);
    if (!isMobile) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "listing-customizable-tours.png"),
        fullPage: false,
      });
    }

    if (isMobile) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "listing-customizable-mobile.png"),
        fullPage: false,
      });
      return;
    }

    // Verify each of the 7 published customizable packages opens its own configurator
    const expectedPackages = [
      {
        slug: "pune-to-mumbai-darshan-custom-pilot",
        attraction: "Gateway of India",
        oneDay: true,
      },
      {
        slug: "pune-to-mahabaleshwar-custom",
        attraction: "Arthur's Seat",
        oneDay: true,
      },
      {
        slug: "pune-to-shirdi-and-shani-shingnapur-custom",
        attraction: "Shri Sai Baba Samadhi Mandir",
        oneDay: true,
      },
      {
        slug: "pune-to-ajanta-ellora-and-grishneshwar-custom",
        attraction: "Ajanta Caves",
        oneDay: false,
      },
      {
        slug: "pune-to-trimbakeshwar-and-nashik-custom",
        attraction: "Trimbakeshwar Jyotirlinga Temple",
        oneDay: true,
      },
      {
        slug: "pune-to-bhimashankar-custom",
        attraction: "Bhimashankar Jyotirlinga Temple",
        oneDay: true,
      },
      {
        slug: "pune-darshan-custom",
        attraction: "Shaniwar Wada",
        oneDay: true,
      },
    ];

    for (const item of expectedPackages) {
      await page.goto(`/local-tours/${item.slug}/configure`, {
        waitUntil: "domcontentloaded",
      });
      await expect(
        page.getByRole("heading", { name: "Choose Your Tour Type" }),
      ).toBeVisible({ timeout: 20000 });
      if (!item.oneDay) {
        await expect(
          page.getByRole("button", { name: "One-Day Tour Unavailable" }),
        ).toBeDisabled();
      } else {
        await expect(
          page.getByRole("button", { name: "Customize One-Day Tour" }),
        ).toBeEnabled();
      }
      await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes("localTour.evaluateCustomItinerary") &&
            res.status() === 200,
        ),
        page.getByRole("button", { name: "Customize Multi-Day Tour" }).click(),
      ]);
      await expect(
        page.getByRole("heading", { name: item.attraction }),
      ).toBeVisible();
      await expect(page.getByText("Maruti WagonR").first()).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Personalized Quotation" }),
      ).toBeVisible();
    }
  });
});
