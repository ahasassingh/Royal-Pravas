import { test, expect, type Page } from "@playwright/test";

const SHOT_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/5588eb8c-f2b6-44d5-87d6-52f3ed319a71/screenshots/admin-batch4";

const SYNTHETIC_ADMIN_USER = {
  id: 1,
  unionId: "synthetic-master-admin",
  name: "Ahasas",
  email: "admin-preview@royalpravas.example",
  avatar: "",
  role: "admin",
  isMasterAdmin: true,
  permissions: {
    managePackages: true,
    manageBookings: true,
    manageLeads: true,
    manageLocalTours: true,
  },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  lastSignInAt: "2026-01-01T00:00:00.000Z",
};

const VEHICLES = [
  {
    id: 1,
    name: "Swift Dzire AC Sedan",
    category: "Sedan",
    description: "Comfortable 4-seater sedan for couples & small families.",
    image: null,
    passengerCapacity: 4,
    luggageCapacity: 2,
    vehicleFeatures: ["AC", "Music System", "USB Charging"],
    isActive: true,
  },
  {
    id: 2,
    name: "Toyota Innova Crysta",
    category: "SUV",
    description: "Spacious 6-seater MPV for highway & hill-station tours.",
    image: null,
    passengerCapacity: 6,
    luggageCapacity: 4,
    vehicleFeatures: ["AC", "Pushback Seats", "Carrier", "USB"],
    isActive: true,
  },
];

const LOCAL_PACKAGES = [
  {
    id: 16,
    title: "Pune to Mumbai Darshan",
    slug: "pune-to-mumbai-darshan",
    departureCity: "Pune",
    destination: "Mumbai",
    durationDays: 1,
    durationNights: 0,
    isCustomizable: false,
    isActive: true,
    maxDurationDays: 1,
    heroImageUrl: null,
    startingPriceInr: 5000,
  },
  {
    id: 194,
    title: "Customizable Pune to Mumbai Darshan",
    slug: "custom-pune-to-mumbai-darshan",
    departureCity: "Pune",
    destination: "Mumbai",
    durationDays: 1,
    durationNights: 0,
    isCustomizable: true,
    isActive: true,
    maxDurationDays: 4,
    heroImageUrl: null,
    startingPriceInr: 5500,
  },
];

const VEHICLE_PRICING = [
  {
    id: 101,
    packageId: 16,
    vehicleId: 1,
    basePricePaise: 500000,
    includedKm: 320,
    extraKmRatePaise: 1400,
    driverAllowancePaise: 30000,
    additionalChargesPaise: 0,
    pricingModel: "fixed_package",
    fixedDurationRates: null,
    overnightVehicleChargePaise: 0,
    driverOvernightAllowancePaise: 0,
    minimumChargePaise: 500000,
    parkingChargesPaise: 0,
    tollChargesPaise: 0,
    includedChargeLabels: ["Fuel", "Driver Allowance"],
    excludedChargeLabels: ["Toll", "Parking"],
    seasonalPricingApplicable: true,
    pricingNotes: null,
    isActive: true,
    vehicle: VEHICLES[0],
  },
  {
    id: 102,
    packageId: 194,
    vehicleId: 2,
    basePricePaise: 450000,
    includedKm: 250,
    extraKmRatePaise: 1800,
    driverAllowancePaise: 30000,
    additionalChargesPaise: 0,
    pricingModel: "per_day",
    fixedDurationRates: null,
    overnightVehicleChargePaise: 50000,
    driverOvernightAllowancePaise: 30000,
    minimumChargePaise: 450000,
    parkingChargesPaise: 20000,
    tollChargesPaise: 40000,
    includedChargeLabels: ["Fuel", "Driver Allowance"],
    excludedChargeLabels: ["Entry Tickets"],
    seasonalPricingApplicable: true,
    pricingNotes: null,
    isActive: true,
    vehicle: VEHICLES[1],
  },
];

const HOTELS = [
  {
    id: 1,
    name: "Sahyadri Heritage Inn",
    location: "Mahabaleshwar",
    address: "Old Mahabaleshwar Road",
    description: "Family-friendly stay near viewpoints.",
    image: null,
    hotelCategory: "3-Star",
    contactInformation: {
      contactPerson: "Desk Manager",
      phone: "+91 00000 00001",
      email: "reservations@example.com",
    },
    amenities: ["Wi-Fi", "Breakfast", "Parking"],
    latitude: "17.9237000",
    longitude: "73.6586000",
    coordinateVerificationStatus: "verified",
    coordinateSource: "manual_agency",
    isActive: true,
  },
];

const PACKAGE_HOTELS = [
  {
    assignment: {
      id: 11,
      packageId: 194,
      hotelId: 1,
      itineraryDayId: null,
      checkInTime: "13:00",
      checkOutTime: "10:00",
      roomInformation: "Deluxe AC Room",
      roomCategory: "Deluxe",
      perRoomPerNightPaise: 450000,
      maxOccupancyPerRoom: 3,
      extraBedChargePaise: 100000,
      mealPlan: "CP (Breakfast)",
      mealPlanChargePerPersonPaise: 40000,
      pricingAvailabilityStatus: "configured",
      notes: null,
      displayOrder: 0,
    },
    hotel: HOTELS[0],
    packageTitle: "Customizable Pune to Mumbai Darshan",
    packageDestination: "Mumbai",
  },
];

const ADDONS = [
  {
    addon: {
      id: 21,
      packageId: 194,
      name: "Certified City Guide",
      description: "Full-day licensed sightseeing guide.",
      pricePaise: 150000,
      pricingType: "fixed",
      isOptional: true,
      isActive: true,
    },
    packageTitle: "Customizable Pune to Mumbai Darshan",
    packageDestination: "Mumbai",
  },
  {
    addon: {
      id: 22,
      packageId: 194,
      name: "Elephanta Ferry Ticket",
      description: "Return ferry pass from Gateway of India.",
      pricePaise: 50000,
      pricingType: "per_person",
      isOptional: true,
      isActive: true,
    },
    packageTitle: "Customizable Pune to Mumbai Darshan",
    packageDestination: "Mumbai",
  },
];

const SEASONAL_RULES = [
  {
    rule: {
      id: 31,
      packageId: 194,
      vehicleId: null,
      name: "Winter Peak Surcharge",
      ruleType: "surcharge",
      adjustmentMode: "percentage_bps",
      amountPaise: null,
      percentageBps: 1500,
      startDate: "2026-12-20",
      endDate: "2027-01-05",
      priority: 10,
      isActive: true,
      notes: "High season demand",
    },
    packageTitle: "Customizable Pune to Mumbai Darshan",
    packageDestination: "Mumbai",
    vehicleName: null,
  },
];

const HOLIDAY_PACKAGES = [
  {
    id: 1,
    title: "Majestic Kashmir Escape",
    destination: "Kashmir",
    duration: "6 Days / 5 Nights",
    departureDate: "2027-04-10",
    returnDate: "2027-04-15",
    price: "28500",
    confirmationFee: "5000",
    availableSeats: 14,
    totalSeats: 20,
    heroImage: null,
    itinerary: [
      {
        day: 1,
        title: "Arrival in Srinagar & Dal Lake Shikara",
        description: "Airport pickup and houseboat check-in.",
      },
    ],
    hotelDetails: {
      name: "Dal View Houseboat",
      destination: "Srinagar",
      category: "4-Star",
      notes: "Includes breakfast and dinner.",
    },
    inclusions: ["Accommodation", "Daily Breakfast", "Sightseeing Cab"],
    exclusions: ["Airfare", "Lunch"],
    description: "Curated family holiday across Srinagar, Gulmarg, and Pahalgam.",
    isActive: true,
    isDepartureExpired: false,
    enquiryOnlyMode: true,
  },
];

const UNIFIED_BOOKINGS = {
  items: [
    {
      unifiedId: "holiday_booking:125",
      bookingRef: "HB-125",
      recordType: "holiday_booking",
      recordId: 125,
      customerName: "Aarav Sharma (Test)",
      phone: "+91 90000 11111",
      email: "aarav.test@royalpravas.example",
      destination: "Kashmir",
      packageTitle: "Majestic Kashmir Escape",
      travelDate: "2027-04-10",
      returnDate: "2027-04-15",
      passengerCount: 4,
      bookingStatus: "confirmed",
      paymentStatus: "pending",
      amountInr: 114000,
      amountPaise: 11400000,
      createdAt: "2026-12-24T10:00:00.000Z",
    },
    {
      unifiedId: "local_tour_booking:42",
      bookingRef: "LB-42",
      recordType: "local_tour_booking",
      recordId: 42,
      customerName: "Meera Deshmukh (Test)",
      phone: "+91 90000 22222",
      email: "meera.test@royalpravas.example",
      destination: "Mumbai",
      packageTitle: "Pune to Mumbai Darshan",
      travelDate: "2027-01-18",
      returnDate: "2027-01-18",
      passengerCount: 3,
      bookingStatus: "confirmed",
      paymentStatus: "unpaid",
      amountInr: null,
      amountPaise: 530000,
      createdAt: "2026-12-24T11:30:00.000Z",
    },
  ],
  total: 2,
  page: 1,
  pageSize: 20,
  totalPages: 1,
  authorizedScopes: { holidayBookings: true, localTourBookings: true },
};

async function setupBatch4Mocks(page: Page) {
  await page.route("**/api/trpc/**", async (route) => {
    const url = route.request().url();
    const afterTrpc = url.split("/api/trpc/")[1]?.split("?")[0] ?? "";
    const procs = afterTrpc.split(",");

    const resolveProc = (proc: string): unknown => {
      if (proc === "auth.me") return SYNTHETIC_ADMIN_USER;
      if (proc === "localTour.admin.listVehicles") return VEHICLES;
      if (proc === "localTour.admin.listPackages") return LOCAL_PACKAGES;
      if (proc === "localTour.admin.listAllVehiclePricing") return VEHICLE_PRICING;
      if (proc === "localTour.admin.listVehiclePricing") return VEHICLE_PRICING;
      if (proc === "localTour.admin.listHotels") return HOTELS;
      if (proc === "localTour.admin.listAllPackageHotels") return PACKAGE_HOTELS;
      if (proc === "localTour.admin.listAddons") return ADDONS.map((a) => a.addon);
      if (proc === "localTour.admin.listAllAddons") return ADDONS;
      if (proc === "localTour.admin.listAllPricingRules") return SEASONAL_RULES;
      if (proc === "localTour.admin.previewVehiclePricing") {
        return {
          mode: "fixed_engine",
          isPreviewOnly: true,
          completeness: "complete_indicative",
          reason: null,
          pricingModel: "fixed_package",
          totalPaise: 530000,
          lineItems: [
            {
              key: "vehicle_base",
              label: "Swift Dzire AC Sedan (Fixed Package Base)",
              amountPaise: 500000,
              status: "configured",
              notes: null,
            },
            {
              key: "driver_allowance",
              label: "Driver Allowance",
              amountPaise: 30000,
              status: "configured",
              notes: null,
            },
          ],
          pendingCharges: [],
          appliedPricingRuleIds: [],
          warnings: [],
        };
      }
      if (proc === "package.listAdmin") return HOLIDAY_PACKAGES;
      if (proc === "admin.listUnifiedBookings") return UNIFIED_BOOKINGS;
      if (proc === "admin.getUnifiedBookingDetail") {
        return {
          recordType: "local_tour_booking",
          unifiedId: "local_tour_booking:42",
          bookingRef: "LB-42",
          id: 42,
          enquiryId: 12,
          packageId: 16,
          packageTitle: "Pune to Mumbai Darshan",
          packageDestination: "Mumbai",
          selectedVehicleId: 1,
          vehicleName: "Swift Dzire AC Sedan",
          vehicleCategory: "Sedan",
          customerName: "Meera Deshmukh (Test)",
          phone: "+91 90000 22222",
          email: "meera.test@royalpravas.example",
          travelDate: "2027-01-18",
          returnDate: "2027-01-18",
          adults: 3,
          children: 0,
          passengerCount: 3,
          pickupLocation: "Wakad, Pune",
          totalDistanceKm: 310,
          quotedPricePaise: 530000,
          finalPricePaise: 530000,
          bookingStatus: "confirmed",
          paymentStatus: "unpaid",
          itinerarySnapshot: {
            packageTitle: "Pune to Mumbai Darshan",
            days: [
              {
                dayNumber: 1,
                title: "Mumbai Highlights",
                summary: "Gateway of India, Marine Drive, Siddhivinayak Temple.",
              },
            ],
            hotels: [],
          },
          pricingSnapshot: {
            packageTitle: "Pune to Mumbai Darshan",
            vehicleName: "Swift Dzire AC Sedan",
            vehicleCategory: "Sedan",
            totalQuotedPaise: 530000,
          },
          customerNotes: "Morning 7 AM pickup preferred.",
          adminNotes: "Vehicle & driver confirmed.",
          createdAt: "2026-12-24T11:30:00.000Z",
          updatedAt: "2026-12-24T11:30:00.000Z",
        };
      }
      if (proc === "admin.getDashboardSummary") {
        return {
          attentionItems: [],
          recentEnquiries: [],
          upcomingTrips: [],
          metrics: {
            newEnquiriesCount: 0,
            contactedQuotedCount: 0,
            upcomingTripsCount: 0,
            confirmedBookingsCount: 2,
          },
        };
      }
      return [];
    };

    const isBatch = url.includes("batch=1") || procs.length > 1;
    const body = isBatch
      ? procs.map((p) => ({ result: { data: { json: resolveProc(p) } } }))
      : { result: { data: { json: resolveProc(procs[0] ?? "") } } };

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
}

test.describe("Admin Panel Redesign Batch 4 (AD-7 & AD-8)", () => {
  test("AD-7 Resources, Pricing Matrix, Preview, Hotels, Add-ons & Seasonal Pricing", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await setupBatch4Mocks(page);

    await page.setViewportSize({ width: 1440, height: 900 });

    // Vehicle Fleet
    await page.goto("/admin/resources/vehicles");
    await expect(
      page.getByRole("heading", { name: "Vehicle Fleet" }),
    ).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `${SHOT_DIR}/AD7-vehicle-fleet.png`,
      fullPage: true,
    });

    // Vehicle Editor Drawer
    await page.getByRole("button", { name: /^Edit$/i }).first().click();
    await expect(
      page.getByRole("dialog", { name: /Edit Swift Dzire AC Sedan/i }),
    ).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/AD7-vehicle-editor.png` });
    await page.keyboard.press("Escape");

    // Package Vehicle Pricing
    await page.goto("/admin/pricing/vehicles");
    await expect(
      page.getByRole("heading", { name: "Vehicle Pricing" }),
    ).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `${SHOT_DIR}/AD7-package-pricing.png`,
      fullPage: true,
    });

    // Pricing Matrix
    await page.getByRole("button", { name: /Pricing Matrix/i }).click();
    await expect(page.getByText("₹5,000/pkg").first()).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD7-pricing-matrix.png`,
      fullPage: true,
    });

    // Matrix cell click -> Pricing Editor
    await page.getByRole("button", { name: /₹5,000\/pkg/i }).first().click();
    await expect(
      page.getByRole("dialog", { name: /Configure pricing/i }),
    ).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/AD7-pricing-editor.png` });
    await page.keyboard.press("Escape");

    // Pricing Preview
    await page.getByRole("button", { name: /Package Rates/i }).click();
    await page.getByRole("button", { name: /^Preview$/i }).first().click();
    await expect(
      page.getByRole("dialog", { name: /Administrative pricing preview/i }),
    ).toBeVisible();
    await expect(page.getByText("₹5,300").first()).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/AD7-pricing-preview.png` });
    await page.keyboard.press("Escape");

    // Tablet 803x1021 Pricing
    await page.setViewportSize({ width: 803, height: 1021 });
    await page.screenshot({
      path: `${SHOT_DIR}/AD7-tablet-pricing.png`,
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 900 });

    // Hotels Catalogue & Editor
    await page.goto("/admin/resources/hotels");
    await expect(
      page.getByRole("heading", { name: "Hotels & Accommodation" }),
    ).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `${SHOT_DIR}/AD7-hotel-catalogue.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: /^Edit$/i }).first().click();
    await expect(
      page.getByRole("dialog", { name: /Edit Sahyadri Heritage Inn/i }),
    ).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/AD7-hotel-editor.png` });
    await page.keyboard.press("Escape");

    // Hotel Assignments
    await page.goto("/admin/pricing/hotels");
    await expect(page.getByText("₹4,500").first()).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: `${SHOT_DIR}/AD7-hotel-assignments.png`,
      fullPage: true,
    });

    // Add-ons
    await page.goto("/admin/resources/addons");
    await expect(page.getByText("Certified City Guide")).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: `${SHOT_DIR}/AD7-addons.png`,
      fullPage: true,
    });

    // Seasonal Pricing & Editor
    await page.goto("/admin/pricing/seasonal");
    await expect(page.getByText("Winter Peak Surcharge")).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: `${SHOT_DIR}/AD7-seasonal-pricing.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: /^Edit$/i }).first().click();
    await expect(
      page.getByRole("dialog", { name: /Edit Winter Peak Surcharge/i }),
    ).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/AD7-seasonal-rule-editor.png` });
    await page.keyboard.press("Escape");

    // Mobile 390x844 Resources
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/resources/vehicles");
    await expect(
      page.locator("text=Swift Dzire AC Sedan >> visible=true").first(),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD7-mobile-resources.png`,
      fullPage: true,
    });

    expect(pageErrors).toEqual([]);
  });

  test("AD-8 Holiday Packages, 7-Step Guided Editor & Unified Bookings", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await setupBatch4Mocks(page);

    await page.setViewportSize({ width: 1440, height: 900 });

    // Holiday Packages List
    await page.goto("/admin/holiday-packages");
    await expect(
      page.getByRole("heading", { name: "Holiday Packages" }),
    ).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `${SHOT_DIR}/AD8-holiday-packages.png`,
      fullPage: true,
    });

    // Guided Package Editor (Steps 1-7)
    await page.getByRole("button", { name: /^Edit$/i }).first().click();
    await expect(
      page.getByRole("dialog", { name: /Edit Majestic Kashmir Escape/i }),
    ).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/AD8-package-basic-info.png` });

    await page.getByRole("button", { name: /2\s*Photos/i }).click();
    await page.screenshot({ path: `${SHOT_DIR}/AD8-package-gallery.png` });

    await page.getByRole("button", { name: /3\s*Itinerary/i }).click();
    await page.screenshot({ path: `${SHOT_DIR}/AD8-package-itinerary.png` });

    await page.getByRole("button", { name: /4\s*Accommodation/i }).click();
    await page.screenshot({
      path: `${SHOT_DIR}/AD8-package-accommodation.png`,
    });

    await page.getByRole("button", { name: /5\s*Pricing & Dates/i }).click();
    await page.screenshot({ path: `${SHOT_DIR}/AD8-package-pricing.png` });

    await page.getByRole("button", { name: /7\s*Review & Publish/i }).click();
    await page.screenshot({ path: `${SHOT_DIR}/AD8-package-review.png` });

    // Mobile Package Editor
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${SHOT_DIR}/AD8-mobile-package-editor.png` });
    await page.keyboard.press("Escape");

    // Bookings Inbox & Details Drawer (Desktop)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/bookings");
    await expect(page.getByText("HB-125").first()).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: `${SHOT_DIR}/AD8-booking-inbox.png`,
      fullPage: true,
    });

    await page.getByText("LB-42").first().click();
    await expect(
      page.getByRole("dialog", { name: /Booking details/i }),
    ).toBeVisible();
    await expect(page.getByText("Frozen Itinerary Snapshot")).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/AD8-booking-details.png` });
    await page.keyboard.press("Escape");

    // Mobile Bookings
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(
      page.locator("text=LB-42 >> visible=true").first(),
    ).toBeVisible();
    await page.screenshot({
      path: `${SHOT_DIR}/AD8-mobile-bookings.png`,
      fullPage: true,
    });

    expect(pageErrors).toEqual([]);
  });
});
