import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  normalizeZoneKey,
  type FeasibilityInput,
} from "../../contracts/local-tour-customizer.js";
import {
  MUMBAI_PILOT_ATTRACTIONS_DRAFT,
  MUMBAI_PILOT_INTERCITY_DRAFT,
  MUMBAI_PILOT_ZONE_TRAVEL_DRAFT,
} from "../../db/mumbai-pilot-draft.js";
import { evaluateLocalTourFeasibility } from "../lib/local-tour-scheduler/index.js";

function buildMumbaiInput(
  selectedNames: string[],
  overrides?: Partial<FeasibilityInput>,
): FeasibilityInput {
  const attrs = MUMBAI_PILOT_ATTRACTIONS_DRAFT.map((a, idx) => ({
    attractionId: idx + 1,
    name: a.name,
    destination: a.destination,
    destinationKey: a.destinationKey,
    zone: a.zone,
    zoneKey: normalizeZoneKey(a.zone),
    latitude: null,
    longitude: null,
    estimatedVisitMinutes: a.estimatedVisitMinutes,
    visitDurationOverrideMinutes: null,
    displayOrder: idx,
    openingHoursMode: a.openingHoursMode,
    openingTime: a.openingTime,
    closingTime: a.closingTime,
    weeklyClosureDays: a.weeklyClosureDays,
    recommendedVisitTime: a.recommendedVisitTime,
    walkingIntensity: a.walkingIntensity,
    indicativeEntryFeePaise: null,
    transportMode: a.transportMode,
    isActive: true,
    revisionToken: "pilot-v1",
  }));

  const nameToId = new Map(attrs.map((a) => [a.name, a.attractionId]));
  const selectedIds = selectedNames.map((n) => {
    const id = nameToId.get(n);
    if (!id) throw new Error(`Unknown attraction: ${n}`);
    return id;
  });

  return {
    packageId: 194,
    destination: "Mumbai",
    destinationKey: "mumbai",
    destinationTimezone: "Asia/Kolkata",
    maxDurationDays: 3,
    selectedAttractionIds: selectedIds,
    mustVisitAttractionIds: [],
    attractions: attrs,
    travelDate: "2027-03-10",
    preferredPickupTime: "07:00",
    pickupCity: "Pune",
    pickupLocation: "Pune Pickup Point",
    dropCity: "Pune",
    dropLocation: "Pune Drop-off Point",
    adults: 2,
    children: 0,
    childAges: [],
    seniorCitizens: 0,
    travelPace: "balanced",
    planningPolicy: DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
    zoneTravelTimes: MUMBAI_PILOT_ZONE_TRAVEL_DRAFT.map((z) => ({
      fromZoneKey: normalizeZoneKey(z.fromZone),
      toZoneKey: normalizeZoneKey(z.toZone),
      estimatedMinutes: z.estimatedMinutes,
      estimateSource: "admin_configured" as const,
      verificationStatus: z.verificationStatus,
    })),
    attractionTravelTimes: [],
    intercityTravelTimes: MUMBAI_PILOT_INTERCITY_DRAFT.map((ic) => ({
      originCityKey: normalizeZoneKey(ic.originCity),
      destinationKey: normalizeZoneKey(ic.destination),
      destinationEntryZoneKey: ic.destinationEntryZone
        ? normalizeZoneKey(ic.destinationEntryZone)
        : "",
      estimatedMinutes: ic.estimatedMinutes,
      estimateSource: "admin_configured" as const,
      verificationStatus: ic.verificationStatus,
    })),
    hotelLocation: null,
    ...overrides,
  };
}

describe("Critical Scheduling Correction: Premature 13:40 Hotel Check-In Fix", () => {
  it("1. Two nearby attractions with Pune pickup & return fit in 1 day with no hotel check-in", () => {
    const res = evaluateLocalTourFeasibility(
      buildMumbaiInput(["Gateway of India", "Taj Mahal Palace Exterior"]),
    );
    expect(res.recommendedDays).toBe(1);
    expect(res.overnightNights).toBe(0);
    expect(
      res.proposedDays[0]?.blocks.some((b) => b.category === "hotel_checkin"),
    ).toBe(false);
    expect(
      res.proposedDays[0]?.blocks.some((b) => b.category === "intercity_travel"),
    ).toBe(true);
  });

  it("2. Four nearby attractions with Pune pickup utilize afternoon on Day 1 instead of stopping at 13:40", () => {
    const res = evaluateLocalTourFeasibility(
      buildMumbaiInput([
        "Gateway of India",
        "Marine Drive",
        "Siddhivinayak Temple",
        "Haji Ali Dargah",
      ]),
    );
    expect(res.recommendedDays).toBe(2);
    expect(res.proposedDays[0]?.attractionCount).toBe(4);
    expect(res.proposedDays[0]?.endTime >= "17:00").toBe(true);
    expect(res.proposedDays[0]?.endTime <= "19:00").toBe(true);
    expect(res.proposedDays[0]?.driverDutyMinutes).toBeLessThanOrEqual(660);
    expect(res.proposedDays[1]?.attractionCount).toBe(0);
    expect(
      res.proposedDays[1]?.blocks.some((b) => b.category === "intercity_travel"),
    ).toBe(true);
  });

  it("3. Five nearby attractions with Pune pickup maximize Day 1 comfortably within driver limits", () => {
    const res = evaluateLocalTourFeasibility(
      buildMumbaiInput([
        "Gateway of India",
        "Taj Mahal Palace Exterior",
        "Colaba Causeway",
        "Marine Drive",
        "Siddhivinayak Temple",
      ]),
    );
    expect(res.recommendedDays).toBe(2);
    expect(res.proposedDays[0]?.attractionCount).toBeGreaterThanOrEqual(4);
    expect(res.proposedDays[0]?.driverDutyMinutes).toBeLessThanOrEqual(660);
  });

  it("4. Six closely grouped attractions (Mumbai pickup) fit in 1 day", () => {
    const res = evaluateLocalTourFeasibility(
      buildMumbaiInput(
        [
          "Gateway of India",
          "Taj Mahal Palace Exterior",
          "Colaba Causeway",
          "Chhatrapati Shivaji Maharaj Terminus",
          "Marine Drive",
          "Girgaon Chowpatty",
        ],
        {
          pickupCity: "Mumbai",
          pickupLocation: "Colaba",
          dropCity: "Mumbai",
          dropLocation: "Colaba",
          planningPolicy: {
            ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
            standardOneDayAttractionThreshold: 6,
          },
        },
      ),
    );
    expect(res.recommendedDays).toBe(1);
    expect(res.scheduledAttractionCount).toBe(6);
  });

  it("5. Eight attractions requiring overnight stay utilize Day 1 afternoon/evening before hotel check-in", () => {
    const res = evaluateLocalTourFeasibility(
      buildMumbaiInput([
        "Gateway of India",
        "Marine Drive",
        "Siddhivinayak Temple",
        "Haji Ali Dargah",
        "Mahalaxmi Temple",
        "Bandra Bandstand",
        "Mount Mary Basilica",
        "Juhu Beach",
      ]),
    );
    expect(res.recommendedDays).toBe(2);
    expect(res.proposedDays[0]?.attractionCount).toBeGreaterThanOrEqual(4);
    expect(res.proposedDays[0]?.driverDutyMinutes).toBeLessThanOrEqual(660);
  });

  it("6. Multiple distant attractions requiring significant travel split across days", () => {
    const res = evaluateLocalTourFeasibility(
      buildMumbaiInput([
        "Gateway of India",
        "Sanjay Gandhi National Park",
        "Kanheri Caves",
        "Juhu Beach",
        "Elephanta Caves",
      ]),
    );
    expect(res.recommendedDays).toBeGreaterThanOrEqual(2);
  });

  it("7 & 8. Remaining nearby attractions when time is 13:00 or 16:00 are scheduled instead of ending early", () => {
    // 13:00 remaining time check via 4 South Mumbai stops from Pune (11:00 -> 13:00 -> afternoon)
    const res = evaluateLocalTourFeasibility(
      buildMumbaiInput([
        "Gateway of India",
        "Marine Drive",
        "Colaba Causeway",
        "Girgaon Chowpatty",
      ]),
    );
    expect(res.proposedDays[0]?.attractionCount).toBe(4);
    expect(
      res.proposedDays[0]?.blocks.some(
        (b) => b.category === "sightseeing" && b.startTime >= "13:00",
      ),
    ).toBe(true);

    // 16:00 afternoon pickup in Mumbai -> still fits nearby attractions comfortably
    const afternoonRes = evaluateLocalTourFeasibility(
      buildMumbaiInput(["Gateway of India", "Marine Drive"], {
        pickupCity: "Mumbai",
        pickupLocation: "Colaba",
        dropCity: "Mumbai",
        dropLocation: "Colaba",
        preferredPickupTime: "16:00",
      }),
    );
    expect(afternoonRes.recommendedDays).toBe(1);
    expect(afternoonRes.scheduledAttractionCount).toBe(2);
  });

  it("9 & 10. Defers attraction that cannot fit before hotel target while still fitting a nearby alternative", () => {
    const base = buildMumbaiInput([
      "Gateway of India",
      "Marine Drive",
      "Elephanta Caves",
      "Girgaon Chowpatty",
    ]);
    // Set Elephanta Caves to close at 14:00 so it cannot fit Day 1 (11:00 arrival + 240m visit = 15:00 > 14:00),
    // while Girgaon Chowpatty (40m nearby) CAN still fit on Day 1, and Elephanta fits Day 2 morning (09:15-13:15)!
    const customizedAttractions = base.attractions.map((a) =>
      a.name === "Elephanta Caves"
        ? { ...a, openingHoursMode: "fixed_hours" as const, openingTime: "09:00", closingTime: "14:00" }
        : a,
    );
    const res = evaluateLocalTourFeasibility({
      ...base,
      attractions: customizedAttractions,
    });
    expect(res.recommendedDays).toBe(2);
    expect(res.proposedDays[0]?.attractionCount).toBeGreaterThanOrEqual(3);
  });

  it("11. Driver hard-limit restrictions strictly prevent exceeding maxDriverDutyMinutes", () => {
    const res = evaluateLocalTourFeasibility(
      buildMumbaiInput(
        [
          "Gateway of India",
          "Taj Mahal Palace Exterior",
          "Colaba Causeway",
          "Chhatrapati Shivaji Maharaj Terminus",
          "Marine Drive",
          "Girgaon Chowpatty",
          "Siddhivinayak Temple",
          "Haji Ali Dargah",
        ],
      ),
    );
    for (const day of res.proposedDays) {
      expect(day.driverDutyMinutes).toBeLessThanOrEqual(660);
      expect(day.driverDrivingMinutes).toBeLessThanOrEqual(480);
    }
  });

  it("12 & 13. Early completion with only 2 attractions does not invent stops or pad to 19:00, and respects configurable targetHotelArrivalMinute", () => {
    const twoStops = evaluateLocalTourFeasibility(
      buildMumbaiInput(["Gateway of India", "Marine Drive"], {
        pickupCity: "Mumbai",
        pickupLocation: "Colaba",
        dropCity: "Mumbai",
        dropLocation: "Colaba",
      }),
    );
    expect(twoStops.scheduledAttractionCount).toBe(2);
    expect(twoStops.proposedDays[0]?.endTime < "12:00").toBe(true);

    // Configurable targetHotelArrivalMinute = 1020 (17:00) stops Day 1 earlier than 1140 (19:00)
    const earlyHotel = evaluateLocalTourFeasibility(
      buildMumbaiInput(
        [
          "Gateway of India",
          "Marine Drive",
          "Siddhivinayak Temple",
          "Haji Ali Dargah",
        ],
        {
          tourMode: "multi_day",
          planningPolicy: {
            ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
            targetHotelArrivalMinute: 1020,
          },
        },
      ),
    );
    expect(earlyHotel.proposedDays[0]?.endTime <= "17:00").toBe(true);
    expect(earlyHotel.proposedDays[0]?.attractionCount).toBeLessThan(4);
  });
});
