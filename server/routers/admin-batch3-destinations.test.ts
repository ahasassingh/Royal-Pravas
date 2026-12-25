import { describe, expect, it } from "vitest";
import {
  buildDestinationIdentifier,
  groupAdminLocalToursByDestination,
  parseDestinationIdentifier,
  type AdminPackageSummaryItem,
} from "../../contracts/admin-destinations.js";
import { simulateFeasibilityInputSchema } from "../../contracts/local-tour-customizer.js";
import {
  formatMinutesHuman,
  hoursAndMinutesToMinutes,
  minutesToHoursAndMinutes,
} from "../../src/components/admin/local-tours/planning/duration-format.js";

function makePkg(
  overrides: Partial<AdminPackageSummaryItem>,
): AdminPackageSummaryItem {
  return {
    id: 1,
    title: "Pune to Mumbai Darshan",
    slug: "pune-to-mumbai-darshan",
    departureCity: "Pune",
    destination: "Mumbai",
    destinationKey: "mumbai",
    shortDescription: null,
    durationDays: 1,
    nights: 0,
    totalDistanceKm: "300",
    heroImage: null,
    isActive: true,
    isCustomizable: false,
    isFeatured: false,
    oneDaySupported: true,
    maxDurationDays: 5,
    dynamicRoutingEnabled: true,
    attractionCount: 8,
    activeAttractionCount: 7,
    verifiedAttractionCount: 7,
    missingCoordsCount: 0,
    needsReviewCount: 0,
    roadAccessReviewCount: 0,
    missingPhotosCount: 0,
    vehicleRatesCount: 3,
    hotelAssignmentsCount: 1,
    zoneTravelCount: 12,
    intercityTravelCount: 2,
    ...overrides,
  };
}

describe("Admin Batch 3 Destination Grouping & Duration Helpers", () => {
  it("groups multiple fixed/custom variants and keeps different departure cities separate", () => {
    const groups = groupAdminLocalToursByDestination([
      makePkg({ id: 16, title: "Mumbai Darshan Fixed", isCustomizable: false }),
      makePkg({
        id: 194,
        title: "Customizable Mumbai Darshan",
        slug: "custom-mumbai",
        isCustomizable: true,
        isActive: false,
      }),
      makePkg({
        id: 210,
        title: "Mumbai Weekend Fixed",
        slug: "mumbai-weekend",
        isCustomizable: false,
      }),
      makePkg({
        id: 301,
        title: "Nashik to Mumbai Darshan",
        slug: "nashik-mumbai",
        departureCity: "Nashik",
      }),
    ]);

    expect(groups).toHaveLength(2);
    const puneMumbai = groups.find((g) => g.identifier === "pune--mumbai");
    const nashikMumbai = groups.find((g) => g.identifier === "nashik--mumbai");

    expect(puneMumbai).toBeDefined();
    expect(puneMumbai?.fixedPackages).toHaveLength(2);
    expect(puneMumbai?.customizablePackages).toHaveLength(1);
    expect(puneMumbai?.publishedCount).toBe(2);
    expect(puneMumbai?.draftCount).toBe(1);

    expect(nashikMumbai).toBeDefined();
    expect(nashikMumbai?.packages).toHaveLength(1);
  });

  it("encodes and parses stable destination identifiers", () => {
    const id = buildDestinationIdentifier("Pune", "ajanta-ellora");
    expect(id).toBe("pune--ajanta-ellora");
    expect(parseDestinationIdentifier(id)).toEqual({
      departureCitySlug: "pune",
      destinationKey: "ajanta-ellora",
    });
  });

  it("converts integer minutes to human-readable hours & minutes without rounding drift", () => {
    expect(minutesToHoursAndMinutes(480)).toEqual({ hours: 8, minutes: 0 });
    expect(minutesToHoursAndMinutes(90)).toEqual({ hours: 1, minutes: 30 });
    expect(minutesToHoursAndMinutes(660)).toEqual({ hours: 11, minutes: 0 });
    expect(hoursAndMinutesToMinutes(1, 30)).toBe(90);
    expect(formatMinutesHuman(480)).toBe("8 hours");
    expect(formatMinutesHuman(90)).toBe("1 hour 30 minutes");
    expect(formatMinutesHuman(660)).toBe("11 hours");
  });

  it("accepts tourMode and resolved coordinates in simulateFeasibilityInputSchema", () => {
    const parsed = simulateFeasibilityInputSchema.safeParse({
      packageId: 194,
      selectedAttractionIds: [1, 2],
      mustVisitAttractionIds: [1],
      travelDate: "2027-01-15",
      preferredPickupTime: "07:00",
      pickupCity: "Pune",
      pickupLocation: "Wakad, Pune",
      pickupResolvedLocation: {
        formattedAddress: "Wakad, Pune",
        latitude: 18.5987,
        longitude: 73.7688,
        provider: "ors",
        precision: "locality",
      },
      dropCity: "Pune",
      dropLocation: "Wakad, Pune",
      adults: 2,
      children: 0,
      seniorCitizens: 0,
      travelPace: "balanced",
      tourMode: "one_day",
    });
    expect(parsed.success).toBe(true);
  });
});
