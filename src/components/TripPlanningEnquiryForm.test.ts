import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  calculateTripDurationFromDates,
  createInitialTripEnquiryValues,
  validateTripEnquiryStep,
} from "../../contracts/trip-enquiry";
import type { Lead } from "../../db/schema";

vi.mock("@/providers/trpc", () => ({
  trpc: {
    lead: {
      create: {
        useMutation: () => ({
          mutate: vi.fn(),
          isPending: false,
        }),
      },
    },
  },
}));

import { TripPlanningEnquiryForm } from "./TripPlanningEnquiryForm";
import { LeadEnquiryDetails } from "./admin/LeadEnquiryDetails";

describe("TripPlanningEnquiryForm validation", () => {
  it("validates Step 1 contact fields", () => {
    const values = createInitialTripEnquiryValues();
    const errs1 = validateTripEnquiryStep(1, values, "2026-12-13");
    expect(errs1.name).toBeDefined();
    expect(errs1.email).toBeDefined();
    expect(errs1.phone).toBeDefined();

    values.name = "Aditi Sharma";
    values.email = "invalid-email";
    values.phone = "123";
    const errs2 = validateTripEnquiryStep(1, values, "2026-12-13");
    expect(errs2.name).toBeUndefined();
    expect(errs2.email).toBeDefined();
    expect(errs2.phone).toBeDefined();

    values.email = "aditi@example.com";
    values.phone = "9876543210";
    expect(validateTripEnquiryStep(1, values, "2026-12-13")).toEqual({});
  });

  it("calculates trip duration accurately from departure and return dates", () => {
    expect(calculateTripDurationFromDates("2026-12-20", "2026-12-25")).toBe(
      "6 Days / 5 Nights",
    );
    expect(calculateTripDurationFromDates("2026-12-20", "2026-12-21")).toBe(
      "2 Days / 1 Night",
    );
    expect(calculateTripDurationFromDates("2026-12-20", "2026-12-20")).toBe(
      "1 Day / 0 Nights",
    );
    expect(calculateTripDurationFromDates("2026-12-25", "2026-12-20")).toBeNull();
    expect(calculateTripDurationFromDates("2026-12-20", "")).toBeNull();
    expect(calculateTripDurationFromDates(null, "2026-12-25")).toBeNull();
  });

  it("validates Step 2 exact dates without manual duration, plus flexible dates and children ages", () => {
    const values = createInitialTripEnquiryValues();
    values.adults = 0;
    const errs = validateTripEnquiryStep(2, values, "2026-12-13");
    expect(errs.departureCity).toBeDefined();
    expect(errs.destinations).toBeDefined();
    expect(errs.departureDate).toBeDefined();
    expect(errs.returnDate).toBeDefined();
    expect(errs.tripDuration).toBeUndefined();
    expect(errs.travellers).toBeDefined();

    // Exact dates without manual tripDuration pass cleanly
    values.departureCity = "Pune";
    values.destinations = ["Goa"];
    values.departureDate = "2026-12-20";
    values.returnDate = "2026-12-25";
    values.adults = 2;
    expect(validateTripEnquiryStep(2, values, "2026-12-13")).toEqual({});

    // Flexible dates + open to suggestions bypass exact dates & destinations and allow undecided duration
    values.departureDate = "";
    values.returnDate = "";
    values.destinations = [];
    values.openToSuggestions = true;
    values.flexibleDates = true;
    values.tripDuration = "";
    values.children = 1;
    const errsChildAge = validateTripEnquiryStep(2, values, "2026-12-13");
    expect(errsChildAge.departureDate).toBeUndefined();
    expect(errsChildAge.destinations).toBeUndefined();
    expect(errsChildAge.tripDuration).toBeUndefined();
    expect(errsChildAge.childrenAges).toBeDefined();

    values.childrenAges = ["6 yrs"];
    expect(validateTripEnquiryStep(2, values, "2026-12-13")).toEqual({});

    // Optional approximate duration when flexible dates is enabled
    values.tripDuration = "5–7 days";
    expect(validateTripEnquiryStep(2, values, "2026-12-13")).toEqual({});
  });

  it("rejects past departure dates and returnDate before departureDate when dates are not flexible", () => {
    const values = createInitialTripEnquiryValues();
    values.departureCity = "Mumbai";
    values.destinations = ["Goa"];
    values.tripDuration = "3–4 days";
    values.departureDate = "2026-12-10";
    values.returnDate = "2026-12-12";
    const pastErrs = validateTripEnquiryStep(2, values, "2026-12-13");
    expect(pastErrs.departureDate).toContain("past");

    values.departureDate = "2026-12-25";
    values.returnDate = "2026-12-20";
    const orderErrs = validateTripEnquiryStep(2, values, "2026-12-13");
    expect(orderErrs.returnDate).toContain("before");
  });

  it("validates Step 3 preferences and conditional Other trip type", () => {
    const values = createInitialTripEnquiryValues();
    values.tripType = "Other";
    values.budget = "₹10,000–₹20,000";
    values.transportationPreferences = ["Private Cab"];
    values.accommodationPreference = "3-Star Hotel";
    const missingCustom = validateTripEnquiryStep(3, values, "2026-12-13");
    expect(missingCustom.customTripType).toBeDefined();

    values.customTripType = "Photography Expedition";
    values.roomsRequired = "2";
    expect(validateTripEnquiryStep(3, values, "2026-12-13")).toEqual({});
  });

  it("validates Step 4 special occasion custom details", () => {
    const values = createInitialTripEnquiryValues();
    values.specialOccasion = "Other";
    const errs = validateTripEnquiryStep(4, values, "2026-12-13");
    expect(errs.specialOccasionDetails).toBeDefined();

    values.specialOccasionDetails = "Parents 25th Anniversary Surprise";
    expect(validateTripEnquiryStep(4, values, "2026-12-13")).toEqual({});
  });
});

describe("TripPlanningEnquiryForm & LeadEnquiryDetails SSR rendering", () => {
  it("renders multi-step form Step 1 with progress bar and Royal Pravas labels", () => {
    const queryClient = new QueryClient();
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(
          QueryClientProvider,
          { client: queryClient },
          React.createElement(TripPlanningEnquiryForm),
        ),
      ),
    );
    expect(html).toContain("Step 1 of 4");
    expect(html).toContain("Contact Information");
    expect(html).toContain("Full Name");
    expect(html).toContain("+91");
    expect(html).toContain("Continue");
  });

  it("renders all 7 Admin Dashboard enquiry sections and 'Not Provided' for missing optional fields", () => {
    const sampleLead: Lead = {
      id: 42,
      name: "Sneha Patil",
      countryCode: "+91",
      phone: "9988776655",
      email: "sneha@example.com",
      destination: "Kerala, Coorg",
      destinations: ["Kerala", "Coorg"],
      openToSuggestions: false,
      departureCity: "Pune",
      travelDates: "2027-01-10 to 2027-01-16",
      departureDate: "2027-01-10",
      returnDate: "2027-01-16",
      flexibleDates: false,
      tripDuration: "5–7 days",
      adults: 2,
      children: 1,
      childrenAges: ["8 yrs"],
      seniorCitizens: 0,
      budget: "₹20,000–₹40,000",
      budgetType: "Per Person",
      travelStyle: null,
      tripPurpose: null,
      tripType: "Family Trip",
      customTripType: null,
      transportationPreferences: ["Private Cab", "Flight"],
      accommodationPreference: "4-Star Hotel",
      roomsRequired: 2,
      travelExperiences: ["Wildlife & Nature", "Relaxation & Leisure"],
      mustVisitPlaces: null,
      dietaryPreference: "Vegetarian",
      specialOccasion: "None",
      specialOccasionDetails: null,
      accessibilityRequirements: null,
      specialRequirements: null,
      generatedItinerary: null,
      estimatedBudget: null,
      enquirySource: "trip_planner",
      idempotencyKey: "enq_sample_42",
      status: "new",
      createdAt: new Date("2026-12-13T10:00:00Z"),
    };

    const html = renderToStaticMarkup(
      React.createElement(LeadEnquiryDetails, { lead: sampleLead }),
    );
    expect(html).toContain("1. Customer Information");
    expect(html).toContain("2. Trip Overview");
    expect(html).toContain("3. Traveller Details");
    expect(html).toContain("4. Budget &amp; Preferences");
    expect(html).toContain("5. Transportation &amp; Accommodation");
    expect(html).toContain("6. Travel Experiences");
    expect(html).toContain("7. Additional Requirements");
    expect(html).toContain("Sneha Patil");
    expect(html).toContain("Kerala, Coorg");
    expect(html).toContain("7 Days / 6 Nights");
    expect(html).toContain("8 yrs");
    expect(html).toContain("Private Cab, Flight");
    expect(html).toContain("Not Provided");
  });

  it("renders flexible dates and approximate duration in Admin LeadEnquiryDetails", () => {
    const flexibleLead: Lead = {
      id: 43,
      name: "Vikram Rao",
      countryCode: "+91",
      phone: "9876543211",
      email: "vikram@example.com",
      destination: "Open to destination suggestions",
      destinations: null,
      openToSuggestions: true,
      departureCity: "Mumbai",
      travelDates: "Flexible Dates (5–7 days)",
      departureDate: null,
      returnDate: null,
      flexibleDates: true,
      tripDuration: "5–7 days",
      adults: 2,
      children: 0,
      childrenAges: null,
      seniorCitizens: 0,
      budget: "₹20,000–₹40,000",
      budgetType: "Per Person",
      travelStyle: null,
      tripPurpose: null,
      tripType: "Couple Getaway",
      customTripType: null,
      transportationPreferences: ["Not Decided — Suggest the Best Option"],
      accommodationPreference: "Suggest the Best Option",
      roomsRequired: null,
      travelExperiences: null,
      mustVisitPlaces: null,
      dietaryPreference: "No Preference",
      specialOccasion: "None",
      specialOccasionDetails: null,
      accessibilityRequirements: null,
      specialRequirements: null,
      generatedItinerary: null,
      estimatedBudget: null,
      enquirySource: "trip_planner",
      idempotencyKey: "enq_sample_43",
      status: "new",
      createdAt: new Date("2026-12-13T10:00:00Z"),
    };

    const html = renderToStaticMarkup(
      React.createElement(LeadEnquiryDetails, { lead: flexibleLead }),
    );
    expect(html).toContain("Flexible Dates");
    expect(html).toContain("Approximate Duration:");
    expect(html).toContain("5–7 days");
  });
});
