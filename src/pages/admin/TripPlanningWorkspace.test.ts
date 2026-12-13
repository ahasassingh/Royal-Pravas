import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type {
  ItineraryDay,
  ItineraryItem,
  Lead,
  TripCostItem,
  TripPlan,
} from "../../../db/schema";
import { aggregateTripCostSummary } from "../../../contracts/trip-planning";

let mockAuthState: {
  user: Record<string, unknown> | null;
  isLoading: boolean;
} = {
  user: {
    id: 1,
    name: "Master Admin",
    email: "admin@royalpravas.example",
    role: "admin",
    isMasterAdmin: true,
    permissions: {
      managePackages: true,
      manageBookings: true,
      manageLeads: true,
      manageLocalTours: true,
    },
  },
  isLoading: false,
};

const sampleLead: Lead = {
  id: 55,
  name: "Ananya Deshmukh",
  countryCode: "+91",
  phone: "9876543210",
  email: "ananya@example.com",
  destination: "Goa",
  destinations: ["Goa"],
  openToSuggestions: false,
  departureCity: "Pune",
  travelDates: "2026-12-20 to 2026-12-25",
  departureDate: "2026-12-20",
  returnDate: "2026-12-25",
  flexibleDates: false,
  tripDuration: "6 Days / 5 Nights",
  adults: 2,
  children: 1,
  childrenAges: ["7 yrs"],
  seniorCitizens: 0,
  budget: "₹20,000–₹40,000",
  budgetType: "Per Person",
  travelStyle: null,
  tripPurpose: null,
  tripType: "Family Trip",
  customTripType: null,
  transportationPreferences: ["Private Cab"],
  accommodationPreference: "4-Star Hotel",
  roomsRequired: 1,
  travelExperiences: ["Relaxation & Leisure"],
  mustVisitPlaces: "Fort Aguada",
  dietaryPreference: "Vegetarian",
  specialOccasion: "None",
  specialOccasionDetails: null,
  accessibilityRequirements: null,
  specialRequirements: "Near beach preferred",
  generatedItinerary: null,
  estimatedBudget: null,
  enquirySource: "trip_planner",
  idempotencyKey: "enq_55",
  status: "new",
  createdAt: new Date("2026-12-13T08:00:00Z"),
};

const sampleTripPlan: TripPlan = {
  id: 9,
  leadId: 55,
  title: "Ananya Deshmukh — Goa",
  status: "planning",
  currency: "INR",
  internalNotes: "Client prefers Candolim area",
  createdBy: 1,
  updatedBy: 1,
  createdAt: new Date("2026-12-13T09:00:00Z"),
  updatedAt: new Date("2026-12-13T10:00:00Z"),
};

const sampleDay1: ItineraryDay = {
  id: 101,
  tripPlanId: 9,
  dayNumber: 1,
  date: "2026-12-20",
  title: "Arrival in Goa & Beach Check-in",
  summary: "Pickup and resort check-in",
  notes: null,
  details: null,
  source: "manual",
  createdAt: new Date(),
  updatedAt: new Date(),
};

const sampleItems: ItineraryItem[] = [
  {
    id: 201,
    itineraryDayId: 101,
    category: "accommodation",
    title: "Taj Fort Aguada Resort",
    description: null,
    location: "Sinquerim, North Goa",
    startTime: null,
    endTime: null,
    estimatedCost: "25000.00",
    currency: "INR",
    displayOrder: 0,
    notes: "Breakfast included",
    details: {
      kind: "accommodation",
      accommodationType: "5-Star / Luxury Resort",
      checkInDate: "2026-12-20",
      checkOutDate: "2026-12-25",
      roomType: "Deluxe Sea View",
      rooms: 1,
      guests: 3,
      nights: 5,
      costPerRoomNight: "5000.00",
    },
    source: "manual",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 202,
    itineraryDayId: 101,
    category: "transportation",
    title: "Innova Crysta AC",
    description: null,
    location: "Mopa Airport → Sinquerim",
    startTime: "10:00 AM",
    endTime: null,
    estimatedCost: "3500.00",
    currency: "INR",
    displayOrder: 1,
    notes: "Toll included",
    details: {
      kind: "transportation",
      transportType: "Private Cab",
      vehicleName: "Innova Crysta AC",
      pickupLocation: "Mopa Airport",
      dropLocation: "Sinquerim",
      travelDate: "2026-12-20",
      pickupTime: "10:00 AM",
      vehicleCount: 1,
      estimatedDistanceKm: 35,
    },
    source: "manual",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 203,
    itineraryDayId: 101,
    category: "sightseeing",
    title: "Fort Aguada Sunset Walk",
    description: "Guided heritage fort visit",
    location: "Candolim",
    startTime: "05:00 PM",
    endTime: "06:30 PM",
    estimatedCost: "1200.00",
    currency: "INR",
    displayOrder: 2,
    notes: null,
    details: {
      kind: "activity",
      estimatedDuration: "1.5 hours",
    },
    source: "manual",
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

const sampleCostItems: TripCostItem[] = [
  {
    id: 301,
    tripPlanId: 9,
    category: "accommodation",
    description: "Taj Fort Aguada (5 Nights)",
    quantity: "5.00",
    unit: "nights",
    unitCost: "5000.00",
    totalCost: "25000.00",
    currency: "INR",
    notes: null,
    displayOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 302,
    tripPlanId: 9,
    category: "transportation",
    description: "Innova Crysta AC Cab",
    quantity: "1.00",
    unit: "vehicle",
    unitCost: "3500.00",
    totalCost: "3500.00",
    currency: "INR",
    notes: null,
    displayOrder: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 303,
    tripPlanId: 9,
    category: "service_fee",
    description: "Agency Planning & Concierge Fee",
    quantity: "1.00",
    unit: "trip",
    unitCost: "1500.00",
    totalCost: "1500.00",
    currency: "INR",
    notes: null,
    displayOrder: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

const sampleWorkspaceData = {
  tripPlan: sampleTripPlan,
  lead: sampleLead,
  days: [{ ...sampleDay1, items: sampleItems }],
  costItems: sampleCostItems,
  costSummary: aggregateTripCostSummary(sampleCostItems, "INR"),
};

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => mockAuthState,
}));

const { getWorkspaceData } = vi.hoisted(() => ({
  getWorkspaceData: () => ({
    tripPlan: {
      id: 9,
      leadId: 55,
      title: "Ananya Deshmukh — Goa",
      status: "planning",
      currency: "INR",
      internalNotes: "Client prefers Candolim area",
      createdBy: 1,
      updatedBy: 1,
      createdAt: new Date("2026-12-13T09:00:00Z"),
      updatedAt: new Date("2026-12-13T10:00:00Z"),
    },
    lead: {
      id: 55,
      name: "Ananya Deshmukh",
      countryCode: "+91",
      phone: "9876543210",
      email: "ananya@example.com",
      destination: "Goa",
      destinations: ["Goa"],
      openToSuggestions: false,
      departureCity: "Pune",
      travelDates: "2026-12-20 to 2026-12-25",
      departureDate: "2026-12-20",
      returnDate: "2026-12-25",
      flexibleDates: false,
      tripDuration: "6 Days / 5 Nights",
      adults: 2,
      children: 1,
      childrenAges: ["7 yrs"],
      seniorCitizens: 0,
      budget: "₹20,000–₹40,000",
      budgetType: "Per Person",
      travelStyle: null,
      tripPurpose: null,
      tripType: "Family Trip",
      customTripType: null,
      transportationPreferences: ["Private Cab"],
      accommodationPreference: "4-Star Hotel",
      roomsRequired: 1,
      travelExperiences: ["Relaxation & Leisure"],
      mustVisitPlaces: "Fort Aguada",
      dietaryPreference: "Vegetarian",
      specialOccasion: "None",
      specialOccasionDetails: null,
      accessibilityRequirements: null,
      specialRequirements: "Near beach preferred",
      generatedItinerary: null,
      estimatedBudget: null,
      enquirySource: "trip_planner",
      idempotencyKey: "enq_55",
      status: "new",
      createdAt: new Date("2026-12-13T08:00:00Z"),
    },
    days: [
      {
        id: 101,
        tripPlanId: 9,
        dayNumber: 1,
        date: "2026-12-20",
        title: "Arrival in Goa & Beach Check-in",
        summary: "Pickup and resort check-in",
        notes: null,
        details: null,
        source: "manual",
        createdAt: new Date(),
        updatedAt: new Date(),
        items: [],
      },
    ],
    costItems: [],
    costSummary: {
      currency: "INR",
      itemCount: 0,
      totalCost: "0.00",
      byCategory: [],
    },
    aiDraft: null,
  }),
}));

vi.mock("@/providers/trpc", () => {
  const mkMut = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false });
  return {
    trpc: {
      useUtils: () => ({
        tripPlan: {
          getById: { invalidate: vi.fn() },
          list: { invalidate: vi.fn() },
        },
      }),
      tripPlan: {
        getById: {
          useQuery: () => ({
            data: getWorkspaceData(),
            isLoading: false,
            isError: false,
            error: null,
          }),
        },
        update: { useMutation: mkMut },
        createDay: { useMutation: mkMut },
        updateDay: { useMutation: mkMut },
        deleteDay: { useMutation: mkMut },
        reorderDays: { useMutation: mkMut },
        createItem: { useMutation: mkMut },
        updateItem: { useMutation: mkMut },
        deleteItem: { useMutation: mkMut },
        reorderItems: { useMutation: mkMut },
        createCostItem: { useMutation: mkMut },
        updateCostItem: { useMutation: mkMut },
        deleteCostItem: { useMutation: mkMut },
        generateAiDraft: { useMutation: mkMut },
        regenerateAiDay: { useMutation: mkMut },
        updateAiDraft: { useMutation: mkMut },
        discardAiDraft: { useMutation: mkMut },
        applyAiDraft: { useMutation: mkMut },
      },
    },
  };
});

import TripPlanningWorkspace from "./TripPlanningWorkspace";
import { ItineraryBuilderTab } from "@/components/admin/trip-planning/ItineraryBuilderTab";
import { AccommodationTab } from "@/components/admin/trip-planning/AccommodationTab";
import { TransportationTab } from "@/components/admin/trip-planning/TransportationTab";
import { ActivitiesTab } from "@/components/admin/trip-planning/ActivitiesTab";
import { CostBreakdownTab } from "@/components/admin/trip-planning/CostBreakdownTab";

function renderWorkspaceAt(path: string): string {
  const queryClient = new QueryClient();
  return renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: [path] },
      React.createElement(
        QueryClientProvider,
        { client: queryClient },
        React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: "/admin/trip-planning/:tripPlanId",
            element: React.createElement(TripPlanningWorkspace),
          }),
        ),
      ),
    ),
  );
}

describe("Phase 2.2 Admin Trip Planning Workspace UI", () => {
  it("denies unauthorized users from accessing TripPlanningWorkspace", () => {
    mockAuthState = {
      user: {
        id: 2,
        role: "admin",
        isMasterAdmin: false,
        permissions: { manageLeads: true, manageLocalTours: false },
      },
      isLoading: false,
    };
    const html = renderWorkspaceAt("/admin/trip-planning/9");
    expect(html).toContain("Access Denied");
    expect(html).not.toContain("Itinerary Builder");

    // Restore authorized admin
    mockAuthState = {
      user: {
        id: 1,
        role: "admin",
        isMasterAdmin: true,
        permissions: { manageLocalTours: true },
      },
      isLoading: false,
    };
  });

  it("renders workspace header, all 6 navigation tabs, and Trip Overview enquiry details", () => {
    const html = renderWorkspaceAt("/admin/trip-planning/9");
    expect(html).toContain("Back to Enquiries");
    expect(html).toContain("Ananya Deshmukh — Goa");
    expect(html).toContain("6 Days / 5 Nights");
    expect(html).toContain("Trip Overview");
    expect(html).toContain("Itinerary Builder");
    expect(html).toContain("Accommodation");
    expect(html).toContain("Transportation");
    expect(html).toContain("Activities &amp; Sightseeing");
    expect(html).toContain("Cost Breakdown");
    expect(html).toContain("Internal Agency Planning Notes");
  });

  it("renders ItineraryBuilderTab, AccommodationTab, TransportationTab, ActivitiesTab, and CostBreakdownTab cleanly", () => {
    const itineraryHtml = renderToStaticMarkup(
      React.createElement(ItineraryBuilderTab, {
        tripPlanId: 9,
        currency: "INR",
        lead: sampleLead,
        days: sampleWorkspaceData.days,
        aiDraft: null,
        isMutating: false,
        isGeneratingAi: false,
        isRegeneratingAiDay: false,
        isApplyingAiDraft: false,
        isUpdatingAiDraft: false,
        onGenerateAiDraft: vi.fn(),
        onRegenerateAiDay: vi.fn(),
        onUpdateAiDraft: vi.fn(),
        onDiscardAiDraft: vi.fn(),
        onApplyAiDraft: vi.fn(),
        onAddEstimateToCostBreakdown: vi.fn(),
        onCreateDay: vi.fn(),
        onUpdateDay: vi.fn(),
        onDeleteDay: vi.fn(),
        onReorderDays: vi.fn(),
        onCreateItem: vi.fn(),
        onUpdateItem: vi.fn(),
        onDeleteItem: vi.fn(),
        onReorderItems: vi.fn(),
      }),
    );
    expect(itineraryHtml).toContain("Day 1");
    expect(itineraryHtml).toContain("Arrival in Goa &amp; Beach Check-in");
    expect(itineraryHtml).toContain("Fort Aguada Sunset Walk");
    expect(itineraryHtml).toContain("Generate with AI");

    const accommodationHtml = renderToStaticMarkup(
      React.createElement(AccommodationTab, {
        tripPlanId: 9,
        currency: "INR",
        days: sampleWorkspaceData.days,
        isMutating: false,
        onEnsureDayOne: vi.fn(),
        onCreateAccommodation: vi.fn(),
        onUpdateAccommodation: vi.fn(),
        onDeleteItem: vi.fn(),
      }),
    );
    expect(accommodationHtml).toContain("Taj Fort Aguada Resort");
    expect(accommodationHtml).toContain("Deluxe Sea View");

    const transportHtml = renderToStaticMarkup(
      React.createElement(TransportationTab, {
        currency: "INR",
        days: sampleWorkspaceData.days,
        isMutating: false,
        onEnsureDayOne: vi.fn(),
        onCreateTransport: vi.fn(),
        onUpdateTransport: vi.fn(),
        onDeleteItem: vi.fn(),
      }),
    );
    expect(transportHtml).toContain("Innova Crysta AC");
    expect(transportHtml).toContain("Mopa Airport → Sinquerim");

    const activitiesHtml = renderToStaticMarkup(
      React.createElement(ActivitiesTab, {
        currency: "INR",
        days: sampleWorkspaceData.days,
        isMutating: false,
        onEnsureDayOne: vi.fn(),
        onCreateActivity: vi.fn(),
        onUpdateActivity: vi.fn(),
        onDeleteItem: vi.fn(),
      }),
    );
    expect(activitiesHtml).toContain("Fort Aguada Sunset Walk");
    expect(activitiesHtml).toContain("1.5 hours");

    const costHtml = renderToStaticMarkup(
      React.createElement(CostBreakdownTab, {
        tripPlanId: 9,
        currency: "INR",
        costItems: sampleCostItems,
        costSummary: sampleWorkspaceData.costSummary,
        isMutating: false,
        onCreateCostItem: vi.fn(),
        onUpdateCostItem: vi.fn(),
        onDeleteCostItem: vi.fn(),
      }),
    );
    expect(costHtml).toContain("Accommodation Subtotal");
    expect(costHtml).toContain("Transportation Subtotal");
    expect(costHtml).toContain("Service Fees");
    expect(costHtml).toContain("30,000.00");
  });
});
