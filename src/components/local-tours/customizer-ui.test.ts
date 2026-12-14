import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import AttractionSelector from "./AttractionSelector";
import CustomItineraryPreview from "./CustomItineraryPreview";
import type {
  PublicFeasibilityResult,
  PublicPackageAttractionItem,
} from "../../../contracts/local-tour-customizer";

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
}));

const sampleAttractions: PublicPackageAttractionItem[] = [
  {
    attractionId: 1,
    name: "Gateway of India",
    shortDescription: "Waterfront monument in Colaba.",
    images: ["/images/mumbai-darshan.jpg"],
    destination: "Mumbai",
    zone: "Colaba",
    estimatedVisitMinutes: 60,
    openingHoursMode: "open_24_hours",
    openingTime: null,
    closingTime: null,
    weeklyClosureDays: [],
    indicativeEntryFeePaise: 0,
    category: "heritage",
    accessibilityInfo: "Wheelchair accessible",
    walkingIntensity: "low",
    recommendedVisitTime: "morning",
    displayOrder: 0,
    isDefaultSelected: true,
    selectionRules: { mustIncludeByDefault: true },
  },
  {
    attractionId: 2,
    name: "Elephanta Caves",
    shortDescription: "Ancient island rock-cut temples.",
    images: [],
    destination: "Mumbai",
    zone: "Harbour",
    estimatedVisitMinutes: 180,
    openingHoursMode: "fixed_hours",
    openingTime: "09:00",
    closingTime: "17:30",
    weeklyClosureDays: ["monday"],
    indicativeEntryFeePaise: 4000,
    category: "heritage",
    accessibilityInfo: null,
    walkingIntensity: "high",
    recommendedVisitTime: "morning",
    displayOrder: 1,
    isDefaultSelected: false,
    selectionRules: null,
  },
];

describe("Phase LT-C3 Customer UI Components", () => {
  it("renders AttractionSelector with search, filters, mandatory badges, and closure details", () => {
    const html = renderToStaticMarkup(
      React.createElement(AttractionSelector, {
        attractions: sampleAttractions,
        selectedIds: [1],
        mustVisitIds: [1],
        onToggleSelect: () => undefined,
        onToggleMustVisit: () => undefined,
      }),
    );

    expect(html).toContain("Gateway of India");
    expect(html).toContain("Elephanta Caves");
    expect(html).toContain("Required Stop");
    expect(html).toContain("Closed: monday");
    expect(html).toContain("Wheelchair accessible");
  });

  it("renders CustomItineraryPreview with multi-day conversion, accommodation preview, and pricing safety notice", () => {
    const mockResult: PublicFeasibilityResult = {
      engineVersion: "lt-c2-v1",
      packageId: 10,
      maxDurationDays: 5,
      feasibilityStatus: "overloaded_requires_extension",
      recommendedDays: 2,
      overnightNights: 1,
      selectedAttractionCount: 2,
      scheduledAttractionCount: 2,
      unscheduledAttractions: [],
      totalVisitMinutes: 240,
      totalTravelMinutes: 120,
      totalBreakMinutes: 90,
      totalCustomerDurationMinutes: 450,
      estimationConfidence: "medium",
      agencyVerificationRequired: true,
      reasonsForAdditionalDays: [
        "Day 1 would exceed 480-min comfort limit.",
      ],
      warnings: [],
      travelPace: "balanced",
      proposedDays: [
        {
          dayNumber: 1,
          date: "2027-03-10",
          title: "Day 1: Colaba",
          startTime: "08:00",
          endTime: "15:30",
          attractionIds: [1],
          attractionCount: 1,
          blocks: [],
          visitMinutes: 60,
          travelMinutes: 30,
          breakMinutes: 60,
          customerDurationMinutes: 150,
          overnightStayRequired: true,
          overnightZone: "Provisional Central Zone (Hotel TBD)",
          warnings: [],
        },
      ],
      itineraryFingerprint: "ltc2_abc123",
      accommodationPreview: {
        requiredNights: 1,
        hotelZoneAssumption: "Provisional Central Zone (Hotel TBD)",
        isProvisionalHotelZone: true,
        availabilityMessage:
          "Hotel availability and final room rates will be confirmed by Royal Pravas after enquiry review.",
      },
      removalSuggestions: [
        {
          attractionId: 2,
          name: "Elephanta Caves",
          estimatedVisitMinutes: 180,
          resultingDays: 1,
          summary:
            'Removing "Elephanta Caves" (~180 mins) reduces the trip to 1 day(s).',
        },
      ],
      canRetainOneDayByRemovingOptional: true,
      oneDayRetainExplanation: null,
      timings: { dbLoadMs: 12, engineMs: 4, totalMs: 16 },
    };

    const html = renderToStaticMarkup(
      React.createElement(CustomItineraryPreview, {
        result: mockResult,
        confirmation: null,
        preferredHotelCategory: "3-Star Hotel",
        roomsRequested: 1,
        onHotelCategoryChange: () => undefined,
        onRoomsChange: () => undefined,
        onConfirmDuration: () => undefined,
        onApplyRemovalSuggestion: () => undefined,
        onReviseAttractions: () => undefined,
      }),
    );

    expect(html).toContain("2 Days / 1 Night(s) Recommended");
    expect(html).toContain("Continue with 2-Day Tour");
    expect(html).toContain("Overnight Accommodation Required (1 Night(s))");
    expect(html).toContain("Remove Elephanta Caves");
    expect(html).toContain("Quotation Pending");
    expect(html).not.toContain("Confirm &amp; Submit Enquiry");
  });
});
