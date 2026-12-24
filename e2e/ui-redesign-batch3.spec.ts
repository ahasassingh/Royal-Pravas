import { test, expect } from "@playwright/test";

const SCREENSHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots";

const FIXTURE_PACKAGE = {
  id: 901,
  title: "Kerala Backwaters Escape",
  destination: "Kerala",
  duration: "5 Days / 4 Nights",
  departureDate: "2027-02-15",
  returnDate: "2027-02-19",
  price: "38000.00",
  confirmationFee: "5000.00",
  availableSeats: 12,
  totalSeats: 20,
  heroImage: "/images/kerala.jpg",
  description:
    "Scenic Munnar tea gardens, Periyar wildlife, and Alleppey houseboat cruise.",
  inclusions: [
    "4-star Hotel & Houseboat stay",
    "Private AC Transport",
    "Daily Breakfast & Dinner Meals",
    "Guided Sightseeing",
  ],
  exclusions: ["Airfare", "Personal expenses"],
  itinerary: [
    {
      day: 1,
      title: "Arrival in Kochi & Transfer to Munnar",
      description: "Pickup from Kochi and scenic drive to Munnar.",
    },
    {
      day: 2,
      title: "Munnar Sightseeing",
      description: "Tea Museum, Mattupetty Dam, and Echo Point.",
    },
  ],
  hotelDetails: [
    {
      name: "Munnar Tea Valley Resort",
      category: "4-Star Hotel",
      location: "Munnar",
    },
  ],
  isActive: true,
  isDepartureExpired: false,
  enquiryOnlyMode: true,
  createdAt: "2026-12-01T00:00:00.000Z",
};

test.describe("UI Redesign Batch 3 — UI-6 & UI-7", () => {
  test("UI-6: Holiday Packages empty state & populated fixture listing + detail", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Live /packages (empty upcoming state or real inventory)
    await page.goto("/packages");
    await expect(
      page.getByRole("heading", { name: /Discover Your Next Holiday/i }),
    ).toBeVisible({ timeout: 25000 });

    if (
      await page
        .getByRole("heading", { name: /Planning Your Next Holiday\?/i })
        .isVisible()
        .catch(() => false)
    ) {
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/ui6-packages-empty-state.png`,
        fullPage: true,
      });
    }

    // 2. Fixture-based populated /packages listing & filters (batch-aware)
    await page.route("**/api/trpc/*package.listUpcoming*", async (route) => {
      const procPart =
        route.request().url().split("/api/trpc/")[1]?.split("?")[0] ?? "";
      const procs = procPart.split(",");
      if (procs.length === 1) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([
            { result: { data: { json: [FIXTURE_PACKAGE] } } },
          ]),
        });
        return;
      }
      const res = await route.fetch();
      const orig = (await res.json()) as Array<unknown>;
      const patched = procs.map((p, idx) =>
        p === "package.listUpcoming" || p === "package.list"
          ? { result: { data: { json: [FIXTURE_PACKAGE] } } }
          : orig[idx],
      );
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(patched),
      });
    });

    await page.goto("/packages");
    await expect(page.getByText(/1 package/i)).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui6-packages-listing.png`,
      fullPage: true,
    });

    // Search & filter check
    const searchInput = page.getByPlaceholder(
      /Search destinations or holiday packages/i,
    );
    await searchInput.fill("Kerala");
    await expect(page.getByText(/1 package/i)).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui6-package-filters.png`,
    });

    // 3. Fixture-based /packages/901 detail page (batch-aware)
    await page.route("**/api/trpc/*package.getById*", async (route) => {
      const procPart =
        route.request().url().split("/api/trpc/")[1]?.split("?")[0] ?? "";
      const procs = procPart.split(",");
      if (procs.length === 1) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([{ result: { data: { json: FIXTURE_PACKAGE } } }]),
        });
        return;
      }
      const res = await route.fetch();
      const orig = (await res.json()) as Array<unknown>;
      const patched = procs.map((p, idx) =>
        p === "package.getById"
          ? { result: { data: { json: FIXTURE_PACKAGE } } }
          : p === "package.listUpcoming"
            ? { result: { data: { json: [FIXTURE_PACKAGE] } } }
            : orig[idx],
      );
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(patched),
      });
    });

    await page.goto("/packages/901");
    await expect(
      page.getByRole("heading", { name: /Kerala Backwaters Escape/i }),
    ).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByRole("button", { name: /Request a Quote/i }),
    ).toBeVisible();
    // Enquiry-only guard: no Reserve My Seat / Razorpay button
    await expect(
      page.getByRole("button", { name: /Reserve My Seat/i }),
    ).toHaveCount(0);

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui6-package-detail.png`,
    });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui6-sticky-quotation.png`,
    });

    // Expand all itinerary days
    await page.getByRole("button", { name: /Expand All Days/i }).click();
    await expect(page.getByText(/Tea Museum, Mattupetty Dam/i)).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui6-package-itinerary.png`,
    });

    // Photo lightbox
    await page.getByRole("button", { name: /View Photo/i }).click();
    await expect(
      page.getByRole("dialog", { name: /Package photo viewer/i }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui6-package-gallery.png`,
    });
    await page.keyboard.press("Escape");
  });

  test("UI-7: AI Trip Planner 3-step flow, mocked AI generation & AI-to-Enquiry handoff", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.route("**/api/trpc/ai.generateTrip*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            result: {
              data: {
                json: {
                  summary:
                    "A balanced 4-day Kerala getaway covering Munnar and Alleppey.",
                  estimatedBudget: "₹45,000 - ₹60,000 (Group Estimate)",
                  dayByDayPlan: [
                    {
                      day: 1,
                      title: "Arrival in Kochi & Drive to Munnar",
                      description:
                        "Scenic mountain transfer with waterfall stops.",
                      highlights: ["Cheeyappara Waterfalls", "Tea Estates"],
                    },
                    {
                      day: 2,
                      title: "Munnar Local Sightseeing",
                      description: "Explore Eravikulam and Mattupetty Dam.",
                      highlights: ["Mattupetty Dam", "Tea Museum"],
                    },
                  ],
                  suggestedHotels: [
                    {
                      name: "Munnar Hills Resort",
                      category: "Mid-Range",
                      description: "Comfortable valley-view property",
                      estimatedPrice: "₹6,500 / night",
                    },
                  ],
                  suggestedActivities: [
                    {
                      name: "Backwater Shikara Ride",
                      description: "Peaceful canal cruise",
                      duration: "2 hours",
                      price: "₹1,500",
                    },
                  ],
                  travelTips: ["Carry light rainwear for Munnar hills."],
                },
              },
            },
          },
        ]),
      });
    });

    await page.route("**/api/trpc/lead.create*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          { result: { data: { json: { id: 88801, deduplicated: false } } } },
        ]),
      });
    });

    await page.goto("/ai-planner");
    await expect(
      page.getByRole("heading", { name: /Plan Your Dream Trip with AI/i }),
    ).toBeVisible({ timeout: 25000 });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui7-ai-introduction.png`,
    });

    // Step 1
    await page.getByRole("button", { name: "Kerala", exact: true }).click();
    const dateInputs = page.locator('input[type="date"]');
    await dateInputs.nth(0).fill("2027-02-10");
    await dateInputs.nth(1).fill("2027-02-13");
    await expect(page.getByText(/4 Days \/ 3 Nights/i)).toBeVisible();
    await page.getByRole("button", { name: /Continue to Travellers/i }).click();

    // Step 2
    await expect(
      page.getByRole("heading", { name: /Who's travelling with you/i }),
    ).toBeVisible();
    await page.getByRole("button", { name: /Honeymoon/i }).click();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui7-ai-preferences.png`,
    });
    await page.getByRole("button", { name: /Continue to Budget/i }).click();

    // Step 3
    await page.getByRole("button", { name: /Generate My Itinerary/i }).click();

    // Result
    await expect(
      page.getByRole("heading", { name: /Kerala Trip Plan/i }),
    ).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui7-ai-result.png`,
      fullPage: true,
    });

    // AI-to-Enquiry handoff
    await page
      .getByRole("button", { name: /Get a Quote for This Trip/i })
      .click();
    await expect(
      page.getByRole("heading", { name: /Get a Quote for This Trip/i }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui7-ai-enquiry.png`,
    });

    await page.getByPlaceholder(/Full Name \*/i).fill("Test Planner");
    await page
      .getByPlaceholder(/Phone \/ WhatsApp Number \*/i)
      .fill("+91 9876543210");
    await page
      .getByPlaceholder(/Email Address \*/i)
      .fill("planner@example.com");
    await page.getByRole("button", { name: /Submit Quote Request/i }).click();

    await expect(
      page.getByRole("heading", { name: /Thank You for Reaching Out!/i }),
    ).toBeVisible({ timeout: 10000 });
  });

  test("UI-7: Contact page (Quick & Detailed Enquiry, Office Links, Mobile Overflow)", async ({
    page,
  }) => {
    await page.route("**/api/trpc/lead.submitQuickEnquiry*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          { result: { data: { json: { id: 88802, deduplicated: false } } } },
        ]),
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/contact");
    await expect(
      page.getByRole("heading", { name: /Let's Plan Your Next Journey/i }),
    ).toBeVisible({ timeout: 25000 });

    await expect(page.getByRole("link", { name: /Call Now/i })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Chat on WhatsApp/i }).first(),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Send Email/i })).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui7-contact.png`,
    });

    // Quick enquiry
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui7-quick-enquiry.png`,
    });

    // Switch to Detailed Trip Planning
    await page.getByRole("button", { name: /Detailed Trip Planning/i }).click();
    await expect(
      page.getByText(/Step 1 of 4/i),
    ).toBeVisible({ timeout: 10000 });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui7-detailed-enquiry.png`,
    });

    // Switch back to Quick Enquiry and submit mocked callback
    await page.getByRole("button", { name: /Quick Enquiry/i }).click();
    await page.getByPlaceholder(/Enter your full name/i).fill("Test Caller");
    await page
      .getByPlaceholder(/e\.g\., \+91 98765 43210/i)
      .fill("+91 9876543210");
    await page.getByRole("button", { name: /Request a Callback/i }).click();

    await expect(
      page.getByRole("heading", { name: /Thank You for Reaching Out!/i }),
    ).toBeVisible({ timeout: 10000 });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/ui7-success.png`,
    });

    // Mobile overflow check at 360x800
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/contact");
    await expect(
      page.getByRole("heading", { name: /Let's Plan Your Next Journey/i }),
    ).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(overflow).toBe(false);
  });
});
