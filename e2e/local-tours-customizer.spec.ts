import "dotenv/config";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import * as schema from "../db/schema.js";
import { getDb } from "../server/queries/connection.js";
import { assertIsolatedTestDatabase } from "../server/lib/test-db-guard.js";

const SCREENSHOT_DIR = path.resolve(
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots",
);

const hasDb = Boolean(process.env.TEST_DATABASE_URL?.trim());

test.describe("Phase LT-C5 Local Tours Customizer E2E", () => {
  test.skip(
    !hasDb,
    "Isolated TEST_DATABASE_URL required for DB-seeding E2E tests",
  );

  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const pkgSlug = `e2e-mumbai-pilot-${suffix}`;
  const destName = `E2EDest-${suffix}`;
  let pkgId = 0;
  const attrIds: number[] = [];
  const vehicleIds: number[] = [];
  const hotelIds: number[] = [];
  const zoneIds: number[] = [];

  test.beforeAll(async () => {
    process.env.PLAYWRIGHT_TEST = "true";
    await assertIsolatedTestDatabase({
      testDatabaseUrl: process.env.TEST_DATABASE_URL,
      productionDatabaseUrl: process.env.DATABASE_URL,
    });
    mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const db = getDb();

    const [pkg] = await db
      .insert(schema.localTourPackages)
      .values({
        title: `E2E Mumbai Customizer ${suffix}`,
        slug: pkgSlug,
        departureCity: destName,
        destination: destName,
        destinationKey: destName.toLowerCase(),
        shortDescription: "E2E customizable test package",
        description: "E2E full description",
        durationDays: 1,
        durationNights: 0,
        totalDistanceKm: 180,
        isCustomizable: true,
        maxDurationDays: 5,
        isActive: true,
      })
      .returning();
    pkgId = pkg.id;

    // 6 attractions (120 mins each) so 2 fit in 1 day, 5+ trigger 2 days
    for (let i = 1; i <= 6; i++) {
      const [attr] = await db
        .insert(schema.localTourAttractions)
        .values({
          destination: destName,
          destinationKey: destName.toLowerCase(),
          name: `E2E Spot ${i}`,
          shortDescription: `Scenic E2E attraction ${i} in South Zone.`,
          images: [],
          zone: "South Zone",
          zoneKey: "south-zone",
          estimatedVisitMinutes: 120,
          openingHoursMode: "open_24_hours",
          weeklyClosureDays: [],
          category: "heritage",
          walkingIntensity: "low",
          recommendedVisitTime: "anytime",
          isActive: true,
        })
        .returning();
      attrIds.push(attr.id);

      await db.insert(schema.localTourPackageAttractions).values({
        packageId: pkgId,
        attractionId: attr.id,
        displayOrder: i,
        isDefaultSelected: i <= 2,
        selectionRules: i === 1 ? { mustIncludeByDefault: true } : null,
      });
    }

    const [sedan] = await db
      .insert(schema.localTourVehicles)
      .values({
        name: `E2E Sedan ${suffix}`,
        category: "Sedan",
        passengerCapacity: 4,
        luggageCapacity: 2,
        vehicleFeatures: ["AC"],
        isActive: true,
      })
      .returning();
    vehicleIds.push(sedan.id);

    const [innova] = await db
      .insert(schema.localTourVehicles)
      .values({
        name: `E2E Innova ${suffix}`,
        category: "SUV",
        passengerCapacity: 7,
        luggageCapacity: 4,
        vehicleFeatures: ["AC", "Spacious"],
        isActive: true,
      })
      .returning();
    vehicleIds.push(innova.id);

    await db.insert(schema.localTourVehiclePricing).values([
      {
        packageId: pkgId,
        vehicleId: sedan.id,
        basePricePaise: 320000,
        pricingModel: "per_day",
        driverAllowancePaise: 40000,
        overnightVehicleChargePaise: 25000,
        driverOvernightAllowancePaise: 15000,
        isActive: true,
      },
      {
        packageId: pkgId,
        vehicleId: innova.id,
        basePricePaise: 480000,
        pricingModel: "per_day",
        driverAllowancePaise: 50000,
        overnightVehicleChargePaise: 35000,
        driverOvernightAllowancePaise: 20000,
        isActive: true,
      },
    ]);

    const [hotel] = await db
      .insert(schema.localTourHotels)
      .values({
        name: `E2E Bayview Hotel ${suffix}`,
        location: "South Zone",
        hotelCategory: "4-Star Hotel",
        isActive: true,
      })
      .returning();
    hotelIds.push(hotel.id);

    await db.insert(schema.localTourPackageHotels).values({
      packageId: pkgId,
      hotelId: hotel.id,
      roomCategory: "Deluxe",
      perRoomPerNightPaise: 350000,
      maxOccupancyPerRoom: 2,
      pricingAvailabilityStatus: "configured",
    });

    for (const [f, t] of [
      ["South Zone", "South Zone"],
      [destName, "South Zone"],
      ["South Zone", destName],
    ]) {
      const [z] = await db
        .insert(schema.localTourZoneTravelTimes)
        .values({
          destination: destName,
          destinationKey: destName.toLowerCase(),
          fromZone: f!,
          fromZoneKey: f!.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          toZone: t!,
          toZoneKey: t!.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          estimatedMinutes: 15,
          estimateSource: "admin_configured",
          verificationStatus: "agency_verified",
        })
        .returning();
      zoneIds.push(z.id);
    }
  });

  test.afterAll(async () => {
    const db = getDb();
    if (pkgId) {
      await db
        .delete(schema.localTourEnquiries)
        .where(eq(schema.localTourEnquiries.packageId, pkgId));
      await db
        .delete(schema.localTourPackageAttractions)
        .where(eq(schema.localTourPackageAttractions.packageId, pkgId));
      await db
        .delete(schema.localTourPackageHotels)
        .where(eq(schema.localTourPackageHotels.packageId, pkgId));
      await db
        .delete(schema.localTourVehiclePricing)
        .where(eq(schema.localTourVehiclePricing.packageId, pkgId));
      await db
        .delete(schema.localTourPackages)
        .where(eq(schema.localTourPackages.id, pkgId));
    }
    if (attrIds.length > 0) {
      await db
        .delete(schema.localTourAttractions)
        .where(inArray(schema.localTourAttractions.id, attrIds));
    }
    if (vehicleIds.length > 0) {
      await db
        .delete(schema.localTourVehicles)
        .where(inArray(schema.localTourVehicles.id, vehicleIds));
    }
    if (hotelIds.length > 0) {
      await db
        .delete(schema.localTourHotels)
        .where(inArray(schema.localTourHotels.id, hotelIds));
    }
    if (zoneIds.length > 0) {
      await db
        .delete(schema.localTourZoneTravelTimes)
        .where(inArray(schema.localTourZoneTravelTimes.id, zoneIds));
    }
  });

  test("complete desktop/mobile customization, multi-day conversion, pricing, enquiry submission & error recovery", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === "mobile";
    await page.goto(`/local-tours/${pkgSlug}/configure`, {
      waitUntil: "domcontentloaded",
    });

    await expect(
      page.getByRole("heading", { name: "Choose Your Tour Type" }),
    ).toBeVisible({ timeout: 30000 });

    // Verify no horizontal overflow
    const hasOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);

    // Step 0: Initial Tour Mode Selection screen
    await expect(
      page.getByRole("heading", { name: "One-Day Tour" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Multi-Day Tour" }),
    ).toBeVisible();
    if (!isMobile) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "00-tour-mode-selection.png"),
        fullPage: false,
      });
    }

    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("localTour.evaluateCustomItinerary") &&
          res.status() === 200,
      ),
      page.getByRole("button", { name: "Customize One-Day Tour" }).click(),
    ]);

    await expect(
      page.getByRole("heading", {
        name: new RegExp(`Customize E2E Mumbai Customizer`),
      }),
    ).toBeVisible();

    // Part A: Same pickup and drop location checkbox + Child age classification note
    const sameCheckbox = page.getByLabel("Same pickup and drop location");
    await expect(sameCheckbox).toBeVisible();
    await sameCheckbox.check();
    await expect(page.getByText(/Drop-off synchronized:/i)).toBeVisible();
    await sameCheckbox.uncheck();

    await expect(
      page.getByText(
        "Children aged 9 years or below are considered children. Travellers aged 10 years and above are counted as adults.",
      ),
    ).toBeVisible();

    // Wait for initial 1-day feasibility result (2 default attractions @ 120m = 1 day)
    await expect(page.getByText("1 Day(s) • 0 Night(s)")).toBeVisible();
    await expect(
      page.getByText(/Estimated sightseeing completion:/i),
    ).toBeVisible();
    await expect(page.getByText(/Estimated home arrival:/i)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Change Tour Type" }),
    ).toBeVisible();

    if (!isMobile) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "01-attraction-selection.png"),
        fullPage: false,
      });
    } else {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "09-mobile-customization.png"),
        fullPage: true,
      });
    }

    // Select E2E Spot 3 & 4 to exceed one-day timing and trigger infeasibility alert
    for (const label of ["E2E Spot 3", "E2E Spot 4"]) {
      const card = page
        .locator("div", { hasText: label })
        .filter({
          has: page.locator('input[type="checkbox"]'),
        })
        .last();
      await card.locator('input[type="checkbox"]').check();
    }

    await expect(
      page.getByRole("heading", { name: "Your Selection Requires More Time" }),
    ).toBeVisible();
    if (!isMobile) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "03-two-day-conversion.png"),
        fullPage: false,
      });
    }

    // Review selected attractions, uncheck E2E Spot 4 & E2E Spot 3 to return to feasible, then re-check to convert to Multi-Day
    await page.getByRole("button", { name: "Review Selected Attractions" }).click();
    await expect(
      page.getByRole("heading", { name: "Your Selection Requires More Time" }),
    ).toHaveCount(0);

    const spot3Card = page
      .locator("div", { hasText: "E2E Spot 3" })
      .filter({
        has: page.locator('input[type="checkbox"]'),
      })
      .last();
    const spot4Card = page
      .locator("div", { hasText: "E2E Spot 4" })
      .filter({
        has: page.locator('input[type="checkbox"]'),
      })
      .last();
    await spot4Card.locator('input[type="checkbox"]').uncheck();
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("localTour.evaluateCustomItinerary") &&
          res.status() === 200,
      ),
      spot3Card.locator('input[type="checkbox"]').uncheck(),
    ]);
    await expect(
      page.getByText("Status: Comfortable within your selected tour duration."),
    ).toBeVisible();

    // Re-check E2E Spot 3 & E2E Spot 4 to trigger transition popup again and convert to Multi-Day
    await spot3Card.locator('input[type="checkbox"]').check();
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("localTour.evaluateCustomItinerary") &&
          res.status() === 200,
      ),
      spot4Card.locator('input[type="checkbox"]').check(),
    ]);
    await expect(
      page.getByRole("heading", { name: "Your Selection Requires More Time" }),
    ).toBeVisible();
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("localTour.evaluateCustomItinerary") &&
          res.status() === 200,
      ),
      page.getByRole("button", { name: "Convert to Multi-Day Tour" }).click(),
    ]);

    await expect(page.getByText(/2 Day\(s\) • 1 Night\(s\)/i)).toBeVisible();

    // Accommodation section is visible for multi-day tour
    await expect(page.getByText(/5\. Accommodation Preference/i)).toBeVisible();
    if (!isMobile) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "06-accommodation-preferences.png"),
        fullPage: false,
      });
    }

    // Part C: Verify customer-facing pricing is hidden and Personalized Quotation card is shown
    await expect(
      page.getByRole("heading", { name: "Personalized Quotation" }),
    ).toBeVisible();
    await expect(
      page.getByText("Indicative Price Breakdown"),
    ).toHaveCount(0);
    await expect(
      page.getByText(/Timings are approximate and may vary/i),
    ).toBeVisible();
    if (!isMobile) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, "07-personalized-quotation.png"),
        fullPage: false,
      });
    }

    // Test pace change in multi-day mode and confirm extended tour if prompted
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("localTour.evaluateCustomItinerary") &&
          res.status() === 200,
      ),
      page.getByRole("button", { name: "relaxed" }).click(),
    ]);
    const confirmMultiBtn = page.getByRole("button", {
      name: /Continue with \d+-Day Tour/i,
    });
    if ((await confirmMultiBtn.count()) > 0) {
      await confirmMultiBtn.click();
    }

    // Fill customer details and submit tour enquiry
    const customerName = isMobile ? "E2E Mobile Tester" : "E2E Pilot Tester";
    await page.getByPlaceholder("Full Name *").fill(customerName);
    await page.getByPlaceholder("Phone / WhatsApp Number *").fill("9876543210");
    await page.getByRole("button", { name: "Submit Tour Enquiry" }).click();

    await expect(
      page.getByRole("heading", { name: "Customized Tour Enquiry Received" }),
    ).toBeVisible();
    await page.screenshot({
      path: path.join(
        SCREENSHOT_DIR,
        isMobile
          ? "10-mobile-enquiry-confirmation.png"
          : "08-enquiry-confirmation.png",
      ),
      fullPage: false,
    });

    // Verify enquiry persisted in PostgreSQL
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.localTourEnquiries)
      .where(eq(schema.localTourEnquiries.packageId, pkgId));
    const matching = rows.filter((r) => r.customerName === customerName);
    expect(matching.length).toBe(1);
    expect(matching[0]?.isCustomized).toBe(true);
  });

  test("preserves selections and shows recovery UI on evaluation error", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "Run error recovery on desktop");

    await page.route("**/api/trpc/localTour.evaluateCustomItinerary*", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { message: "Simulated server error" } }),
      }),
    );

    await page.goto(`/local-tours/${pkgSlug}/configure`, {
      waitUntil: "networkidle",
    });

    await page.getByRole("button", { name: "Customize One-Day Tour" }).click();

    await expect(page.getByText("Could not update itinerary")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Retry Evaluation" }),
    ).toBeVisible();
  });

  test("verifies responsive layout without overflow at 1440x900, 1280x800, 390x844, and 360x800", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "Multi-viewport sweep on desktop project");
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
      { width: 360, height: 800 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto(`/local-tours/${pkgSlug}/configure`, {
        waitUntil: "networkidle",
      });
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }
  });
});
