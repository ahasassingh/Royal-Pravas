import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  addDaysToIsoDate,
  formatDuration,
  getStartingVehiclePricePaise,
  resolveSafeImageUrl,
  validateTripConfiguration,
  type LocalTourVehicleOption,
} from "./utils";

const samplePackageCard = {
  id: 10,
  title: "Pune to Mahabaleshwar",
  slug: "pune-to-mahabaleshwar",
  departureCity: "Pune",
  destination: "Mahabaleshwar",
  shortDescription: "Scenic Western Ghats getaway in a private car.",
  durationDays: 2,
  durationNights: 1,
  totalDistanceKm: 260,
  heroImage: "/images/kerala.jpg",
  createdAt: new Date("2026-12-01T00:00:00Z"),
};

const sampleVehicles: LocalTourVehicleOption[] = [
  {
    pricingId: 101,
    vehicleId: 1,
    name: "WagonR",
    category: "Hatchback",
    description: "Compact city & ghat car",
    image: "/images/goa.jpg",
    passengerCapacity: 4,
    luggageCapacity: 2,
    features: ["AC", "Music System"],
    basePricePaise: 550000,
    includedKm: 260,
    extraKmRatePaise: 1400,
    driverAllowancePaise: 40000,
    additionalChargesPaise: 0,
  },
  {
    pricingId: 102,
    vehicleId: 2,
    name: "Innova Crysta",
    category: "SUV",
    description: "Comfortable family MPV",
    image: "/images/rajasthan.jpg",
    passengerCapacity: 7,
    luggageCapacity: 5,
    features: ["AC", "Captain Seats"],
    basePricePaise: 950000,
    includedKm: 260,
    extraKmRatePaise: 2000,
    driverAllowancePaise: 50000,
    additionalChargesPaise: 0,
  },
];

const sampleAddons = [
  {
    id: 21,
    packageId: 10,
    name: "Strawberry Farm Guide",
    description: "Guided orchard visit in Panchgani.",
    pricePaise: 50000,
    pricingType: "per_person" as const,
    isOptional: true,
  },
  {
    id: 22,
    packageId: 10,
    name: "Toll & Parking Pass",
    description: "All state highway tolls bundled.",
    pricePaise: 80000,
    pricingType: "fixed" as const,
    isOptional: true,
  },
];

const sampleDetailPackage = {
  ...samplePackageCard,
  description: "Private two-day hill-station retreat via Wai.",
  galleryImages: [{ url: "/images/ladakh.jpg", caption: "Ghat viewpoint" }],
  inclusions: ["Private AC vehicle", "Driver allowance included"],
  exclusions: ["Personal expenses"],
  importantInformation: "Carry a light jacket.",
  cancellationPolicy: "Free cancellation 48h prior.",
  itineraryDays: [
    {
      id: 1,
      dayNumber: 1,
      title: "Pune to Mahabaleshwar Arrival",
      description: "Morning pickup and Panchgani stops.",
      items: [
        {
          id: 11,
          title: "Table Land Visit",
          description: "Panoramic plateau viewpoint.",
          location: "Panchgani",
          arrivalTime: "10:30",
          departureTime: "12:00",
          activityType: "sightseeing",
          displayOrder: 1,
        },
      ],
    },
  ],
  hotels: [
    {
      id: 31,
      hotelId: 5,
      itineraryDayId: 1,
      name: "Valley View Resort",
      location: "Mahabaleshwar",
      address: "Club Road",
      description: "Hillside retreat",
      image: "/images/kashmir.jpg",
      hotelCategory: "3 Star",
      contactInformation: null,
      amenities: ["Wi-Fi", "Breakfast"],
      checkInTime: "13:00",
      checkOutTime: "11:00",
      roomInformation: "Deluxe Valley Room",
      notes: "Confirmed manually after date request",
      displayOrder: 1,
    },
  ],
  addons: sampleAddons,
  vehicles: sampleVehicles,
};

let currentPathname = "/local-tours";
let currentSlug = "pune-to-mahabaleshwar";

vi.mock("react-router", () => ({
  Link: ({
    to,
    children,
    className,
  }: {
    to: string;
    children: React.ReactNode;
    className?: string;
  }) => React.createElement("a", { href: to, className }, children),
  useLocation: () => ({ pathname: currentPathname }),
  useParams: () => ({ slug: currentSlug }),
  useSearchParams: () => [new URLSearchParams()],
}));

vi.mock("@/providers/trpc", () => ({
  trpc: {
    useUtils: () => ({
      localTour: {
        getPackageVehicles: {
          fetch: vi.fn().mockResolvedValue(sampleVehicles),
        },
      },
    }),
    localTour: {
      listDepartureCities: {
        useQuery: () => ({
          data: ["Pune", "Mumbai"],
          isLoading: false,
        }),
      },
      list: {
        useQuery: () => ({
          data: {
            items: [samplePackageCard],
            total: 1,
            page: 1,
            limit: 9,
            totalPages: 1,
          },
          isLoading: false,
          isError: false,
          error: null,
          refetch: vi.fn(),
        }),
      },
      getBySlug: {
        useQuery: () => ({
          data: sampleDetailPackage,
          isLoading: false,
          isError: false,
          error: null,
        }),
      },
      getPackageVehicles: {
        useQuery: () => ({
          data: sampleVehicles,
          isLoading: false,
        }),
      },
      getPackageAddons: {
        useQuery: () => ({
          data: sampleAddons,
          isLoading: false,
        }),
      },
      calculatePrice: {
        useQuery: () => ({
          data: undefined,
          isFetching: false,
          error: null,
        }),
      },
      submitEnquiry: {
        useMutation: () => ({
          mutate: vi.fn(),
          isPending: false,
        }),
      },
    },
  },
}));

describe("local-tours customer helpers & validations", () => {
  it("formats durations cleanly for day trips and multi-day trips", () => {
    expect(formatDuration(1, 0)).toBe("1 Day");
    expect(formatDuration(2, 1)).toBe("2 Days / 1 Night");
    expect(formatDuration(3, 2)).toBe("3 Days / 2 Nights");
  });

  it("blocks unsafe/data image URLs and preserves valid local or HTTPS URLs", () => {
    expect(resolveSafeImageUrl("data:image/png;base64,abc")).toBe(
      "/images/rajasthan.jpg",
    );
    expect(resolveSafeImageUrl("/images/goa.jpg")).toBe("/images/goa.jpg");
    expect(resolveSafeImageUrl("https://cdn.example.com/pune.jpg")).toBe(
      "https://cdn.example.com/pune.jpg",
    );
    expect(resolveSafeImageUrl(null)).toBe("/images/rajasthan.jpg");
  });

  it("derives starting vehicle price only when active package vehicles exist", () => {
    expect(getStartingVehiclePricePaise(sampleVehicles)).toBe(550000);
    expect(getStartingVehiclePricePaise([])).toBeNull();
    expect(getStartingVehiclePricePaise(null)).toBeNull();
  });

  it("validates trip dates, vehicle scope, passenger capacity, and pickup location", () => {
    const valid = validateTripConfiguration({
      packageId: 10,
      vehicleId: 1,
      availableVehicles: sampleVehicles,
      startDate: "2026-12-20",
      endDate: "2026-12-21",
      adults: 2,
      children: 2,
      pickupLocation: "Pune Station",
      today: "2026-12-13",
    });
    expect(valid.isValid).toBe(true);
    expect(valid.totalPassengers).toBe(4);

    // Rejects past start date & inverted end date
    const badDates = validateTripConfiguration({
      packageId: 10,
      vehicleId: 1,
      availableVehicles: sampleVehicles,
      startDate: "2026-12-10",
      endDate: "2026-12-09",
      adults: 2,
      children: 0,
      pickupLocation: "Pune",
      today: "2026-12-13",
    });
    expect(badDates.isValid).toBe(false);
    expect(badDates.errors.startDate).toContain("cannot be in the past");
    expect(badDates.errors.endDate).toContain("cannot be in the past");

    const inverted = validateTripConfiguration({
      packageId: 10,
      vehicleId: 1,
      availableVehicles: sampleVehicles,
      startDate: "2026-12-25",
      endDate: "2026-12-23",
      adults: 2,
      children: 0,
      pickupLocation: "Pune",
      today: "2026-12-13",
    });
    expect(inverted.errors.endDate).toContain("cannot precede the start date");

    // Rejects passengers exceeding selected WagonR capacity (4)
    const tooManyPassengers = validateTripConfiguration({
      packageId: 10,
      vehicleId: 1,
      availableVehicles: sampleVehicles,
      startDate: "2026-12-20",
      endDate: "2026-12-21",
      adults: 3,
      children: 2,
      pickupLocation: "Pune",
      today: "2026-12-13",
    });
    expect(tooManyPassengers.isValid).toBe(false);
    expect(tooManyPassengers.errors.passengers).toContain("exceeds WagonR's capacity of 4");

    // Rejects unconfigured vehicle ID
    const unconfiguredVehicle = validateTripConfiguration({
      packageId: 10,
      vehicleId: 999,
      availableVehicles: sampleVehicles,
      startDate: "2026-12-20",
      endDate: "2026-12-21",
      adults: 2,
      children: 0,
      pickupLocation: "Pune",
      today: "2026-12-13",
    });
    expect(unconfiguredVehicle.isValid).toBe(false);
    expect(unconfiguredVehicle.errors.vehicle).toContain("select an active vehicle");
  });

  it("adds days to ISO date accurately", () => {
    expect(addDaysToIsoDate("2026-12-31", 1)).toBe("2027-01-01");
  });
});

function renderWithQuery(node: React.ReactElement): string {
  const client = new QueryClient();
  return renderToStaticMarkup(
    React.createElement(QueryClientProvider, { client }, node),
  );
}

describe("Local Tours customer pages & navigation SSR rendering", () => {
  it("renders Local Tours link in Navigation without disrupting Packages", async () => {
    currentPathname = "/local-tours";
    const { default: Navigation } = await import("@/components/Navigation");
    const html = renderToStaticMarkup(React.createElement(Navigation));
    expect(html).toContain('href="/local-tours"');
    expect(html).toContain("Local Tours");
    expect(html).toContain('href="/packages"');
  });

  it("renders LocalToursHome with dynamic departure cities and package card", async () => {
    currentPathname = "/local-tours";
    const { default: LocalToursHome } = await import("./LocalToursHome");
    const html = renderWithQuery(React.createElement(LocalToursHome));
    expect(html).toContain("Curated Local &amp; Weekend Road Journeys");
    expect(html).toContain("From Pune");
    expect(html).toContain("From Mumbai");
    expect(html).toContain("Pune to Mahabaleshwar");
    expect(html).toContain("/local-tours/pune-to-mahabaleshwar");
    expect(html).toContain("260 km");
  });

  it("renders LocalTourDetail with itinerary, manual hotel notice, add-ons, and vehicle rates", async () => {
    currentPathname = "/local-tours/pune-to-mahabaleshwar";
    currentSlug = "pune-to-mahabaleshwar";
    const { default: LocalTourDetail } = await import("./LocalTourDetail");
    const html = renderWithQuery(React.createElement(LocalTourDetail));
    expect(html).toContain("Pune to Mahabaleshwar");
    expect(html).toContain("Table Land Visit");
    expect(html).toContain("Valley View Resort");
    expect(html).toContain("manual confirmation by Royal Pravas");
    expect(html).toContain("Strawberry Farm Guide");
    expect(html).toContain("per person");
    expect(html).toContain("WagonR");
    expect(html).toContain("Innova Crysta");
    expect(html).toContain("/local-tours/pune-to-mahabaleshwar/configure");
  });

  it("renders LocalTourConfigure with package vehicles, add-ons, and review notice without booking submission", async () => {
    currentPathname = "/local-tours/pune-to-mahabaleshwar/configure";
    currentSlug = "pune-to-mahabaleshwar";
    const { default: LocalTourConfigure } = await import(
      "./LocalTourConfigure"
    );
    const html = renderWithQuery(React.createElement(LocalTourConfigure));
    expect(html).toContain("Configure Your Pune to Mahabaleshwar");
    expect(html).toContain("1. Select Your Private Vehicle");
    expect(html).toContain("WagonR");
    expect(html).toContain("Innova Crysta");
    expect(html).toContain("Strawberry Farm Guide");
    expect(html).toContain("Toll &amp; Parking Pass");
    expect(html).toContain("Trip Review Summary");
    expect(html).toContain("5. Your Contact Details");
    expect(html).toContain("Submit Trip Enquiry");
    expect(html).toContain("confirmed manually by Royal Pravas");
  });
});
