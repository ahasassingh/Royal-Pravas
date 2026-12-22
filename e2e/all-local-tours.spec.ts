import "dotenv/config";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { DEFAULT_LOCAL_TOUR_PLANNING_POLICY } from "../contracts/local-tour-customizer.js";
import * as schema from "../db/schema.js";
import { ALL_DESTINATION_CATALOGUES } from "../server/data/local-tour-catalogues/index.js";
import { getDb } from "../server/queries/connection.js";
import { assertIsolatedTestDatabase } from "../server/lib/test-db-guard.js";

const SCREENSHOT_DIR = path.resolve(
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots",
);

const hasDb = Boolean(process.env.TEST_DATABASE_URL?.trim());

test.describe("All 7 Local Tour Destinations Parameterized E2E", () => {
  test.skip(
    !hasDb,
    "Isolated TEST_DATABASE_URL required for DB-seeding E2E tests",
  );

  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const seededByKey = new Map<
    string,
    { pkgId: number; slug: string; title: string }
  >();

  test.beforeAll(async () => {
    process.env.PLAYWRIGHT_TEST = "true";
    await assertIsolatedTestDatabase({
      testDatabaseUrl: process.env.TEST_DATABASE_URL,
      productionDatabaseUrl: process.env.DATABASE_URL,
    });
    mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const db = getDb();

    for (const cat of ALL_DESTINATION_CATALOGUES) {
      const slug = `e2e-dest-${cat.destinationKey}-${suffix}`;
      const title = `E2E ${cat.destination} ${suffix}`;
      const [pkg] = await db
        .insert(schema.localTourPackages)
        .values({
          title,
          slug,
          departureCity: cat.departureCity ?? "Pune",
          destination: cat.destination,
          destinationKey: cat.destinationKey,
          shortDescription: `E2E verification for ${cat.destination}`,
          description: `Isolated E2E verification package for ${cat.destination}`,
          durationDays: 1,
          durationNights: 0,
          isCustomizable: true,
          maxDurationDays: cat.maxDurationDays,
          planningPolicy: {
            ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
            ...(cat.planningPolicyOverrides ?? {}),
          },
          isActive: true,
        })
        .returning();

      const attrs = await db
        .select()
        .from(schema.localTourAttractions)
        .where(eq(schema.localTourAttractions.destinationKey, cat.destinationKey));

      const defaultSet = new Set(cat.defaultSelectedNames);
      const mustSet = new Set(cat.mustIncludeNames ?? []);
      const attrOrder = new Map(
        cat.attractions.map((a, idx) => [a.name, idx + 1]),
      );
      const sortedAttrs = [...attrs].sort(
        (a, b) => (attrOrder.get(a.name) ?? 999) - (attrOrder.get(b.name) ?? 999),
      );
      if (sortedAttrs.length > 0) {
        await db.insert(schema.localTourPackageAttractions).values(
          sortedAttrs.map((a, idx) => ({
            packageId: pkg.id,
            attractionId: a.id,
            displayOrder: attrOrder.get(a.name) ?? idx + 1,
            isDefaultSelected: defaultSet.has(a.name),
            selectionRules: mustSet.has(a.name)
              ? { mustIncludeByDefault: true }
              : null,
          })),
        );
      }

      seededByKey.set(cat.destinationKey, { pkgId: pkg.id, slug, title });
    }
  });

  test.afterAll(async () => {
    const db = getDb();
    const pkgIds = Array.from(seededByKey.values()).map((v) => v.pkgId);
    if (pkgIds.length > 0) {
      await db
        .delete(schema.localTourEnquiries)
        .where(inArray(schema.localTourEnquiries.packageId, pkgIds));
      await db
        .delete(schema.localTourPackageAttractions)
        .where(inArray(schema.localTourPackageAttractions.packageId, pkgIds));
      await db
        .delete(schema.localTourPackages)
        .where(inArray(schema.localTourPackages.id, pkgIds));
    }
  });

  for (const cat of ALL_DESTINATION_CATALOGUES) {
    test(`verifies ${cat.destinationKey} customization, vehicle fleet fallback, accommodation, hidden pricing & enquiry submission`, async ({
      page,
    }, testInfo) => {
      const isMobile = testInfo.project.name === "mobile";
      if (isMobile && cat.destinationKey !== "ajanta-ellora" && cat.destinationKey !== "pune") {
        test.skip();
      }

      const seeded = seededByKey.get(cat.destinationKey);
      if (!seeded) throw new Error(`Missing seeded package for ${cat.destinationKey}`);

      await page.goto(`/local-tours/${seeded.slug}/configure`, {
        waitUntil: "domcontentloaded",
      });

      await expect(
        page.getByRole("heading", { name: "Choose Your Tour Type" }),
      ).toBeVisible({ timeout: 30000 });

      const oneDaySupported = cat.planningPolicyOverrides?.oneDaySupported !== false;
      if (!oneDaySupported) {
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

      if (cat.destinationKey === "ajanta-ellora") {
        // Ensure travel date avoids Ajanta Monday closure & Ellora Tuesday closure
        const dateInput = page.locator('input[type="date"]').first();
        await Promise.all([
          page.waitForResponse(
            (res) =>
              res.url().includes("localTour.evaluateCustomItinerary") &&
              res.status() === 200,
          ),
          dateInput.fill("2026-12-24"),
        ]);
      }

      await expect(
        page.getByRole("heading", { name: new RegExp(`Customize E2E`) }),
      ).toBeVisible();

      // Verify expected destination attraction appears and no Mumbai leakage
      const firstDefault = cat.defaultSelectedNames[0]!;
      await expect(
        page.getByRole("heading", { name: firstDefault }),
      ).toBeVisible();
      if (cat.destinationKey !== "mumbai") {
        await expect(page.getByText("Gateway of India")).toHaveCount(0);
      }

      // Verify active fleet fallback is selectable even without configured rates
      await expect(page.getByText("Maruti WagonR").first()).toBeVisible();

      // Verify accommodation preferences & hidden pricing
      await expect(page.getByText(/5\. Accommodation Preference/i)).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Personalized Quotation" }),
      ).toBeVisible();

      await page.screenshot({
        path: path.join(
          SCREENSHOT_DIR,
          `dest-${cat.destinationKey}${isMobile ? "-mobile" : ""}.png`,
        ),
        fullPage: false,
      });

      const confirmBtn = page.getByRole("button", {
        name: /Continue with \d+-Day Tour/i,
      });
      if ((await confirmBtn.count()) > 0) {
        await confirmBtn.click();
      }

      const customerName = `E2E ${cat.destinationKey} ${isMobile ? "Mobile" : "Desktop"}`;
      await page.getByPlaceholder("Full Name *").fill(customerName);
      await page.getByPlaceholder("Phone / WhatsApp Number *").fill("9876543210");
      await page.getByRole("button", { name: "Submit Tour Enquiry" }).click();

      await expect(
        page.getByRole("heading", { name: "Customized Tour Enquiry Received" }),
      ).toBeVisible({ timeout: 20000 });

      const db = getDb();
      const rows = await db
        .select()
        .from(schema.localTourEnquiries)
        .where(eq(schema.localTourEnquiries.packageId, seeded.pkgId));
      const match = rows.find((r) => r.customerName === customerName);
      expect(match).toBeTruthy();
      expect(match?.isCustomized).toBe(true);
    });
  }
});
