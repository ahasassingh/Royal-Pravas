import type { Lead } from "../../../db/schema";
import { calculateTripDurationFromDates } from "../../../contracts/trip-enquiry";

const NOT_PROVIDED = "Not Provided";

function textOrFallback(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : NOT_PROVIDED;
}

function listOrFallback(items: string[] | null | undefined): string[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  return items.map((i) => i.trim()).filter(Boolean);
}

interface LeadEnquiryDetailsProps {
  lead: Lead;
}

export function LeadEnquiryDetails({ lead }: LeadEnquiryDetailsProps) {
  const destinationsList = listOrFallback(lead.destinations);
  const childrenAges = listOrFallback(lead.childrenAges);
  const transportModes = listOrFallback(lead.transportationPreferences);
  const experiences = listOrFallback(lead.travelExperiences);

  const phoneDisplay = lead.countryCode
    ? `${lead.countryCode} ${lead.phone}`
    : lead.phone;

  const tripTypeDisplay =
    lead.tripType === "Other" && lead.customTripType
      ? `Other (${lead.customTripType})`
      : lead.tripType || lead.tripPurpose || lead.travelStyle;

  const budgetDisplay = lead.budget
    ? lead.budgetType
      ? `${lead.budget} (${lead.budgetType})`
      : lead.budget
    : lead.estimatedBudget || NOT_PROVIDED;

  const occasionDisplay =
    lead.specialOccasion && lead.specialOccasion !== "None"
      ? lead.specialOccasionDetails
        ? `${lead.specialOccasion} — ${lead.specialOccasionDetails}`
        : lead.specialOccasion
      : lead.specialOccasion || NOT_PROVIDED;

  const calculatedDuration = calculateTripDurationFromDates(
    lead.departureDate,
    lead.returnDate,
  );

  const datesDisplay = (() => {
    if (lead.departureDate && lead.returnDate) {
      return `${lead.departureDate} to ${lead.returnDate}${
        lead.flexibleDates ? " (Flexible)" : ""
      }`;
    }
    if (lead.flexibleDates) {
      return "Flexible Dates";
    }
    return textOrFallback(lead.travelDates);
  })();

  const durationLabel =
    lead.flexibleDates && !calculatedDuration
      ? "Approximate Duration:"
      : "Trip Duration:";

  const durationDisplay = (() => {
    if (calculatedDuration) return calculatedDuration;
    if (lead.flexibleDates) {
      return textOrFallback(lead.tripDuration) === NOT_PROVIDED
        ? "Not decided yet"
        : textOrFallback(lead.tripDuration);
    }
    return textOrFallback(lead.tripDuration);
  })();

  return (
    <div className="mt-4 pt-4 border-t border-white/10 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
        {/* 1. Customer Information */}
        <div className="bg-[#001233]/70 border border-white/10 rounded-xl p-4 space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FFD60A]">
            1. Customer Information
          </h4>
          <div className="space-y-1 text-xs">
            <p className="text-gray-300">
              <strong className="text-white">Full Name:</strong>{" "}
              {textOrFallback(lead.name)}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Email:</strong>{" "}
              {textOrFallback(lead.email)}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Phone / WhatsApp:</strong>{" "}
              {textOrFallback(phoneDisplay)}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Enquiry Source:</strong>{" "}
              {lead.enquirySource === "trip_planner"
                ? "Trip Planning Enquiry Form"
                : "AI Trip Planner"}
            </p>
          </div>
        </div>

        {/* 2. Trip Overview */}
        <div className="bg-[#001233]/70 border border-white/10 rounded-xl p-4 space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FFD60A]">
            2. Trip Overview
          </h4>
          <div className="space-y-1 text-xs">
            <p className="text-gray-300">
              <strong className="text-white">Starting City:</strong>{" "}
              {textOrFallback(lead.departureCity)}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Preferred Destinations:</strong>{" "}
              {destinationsList.length > 0
                ? destinationsList.join(", ")
                : textOrFallback(lead.destination)}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Open to Suggestions:</strong>{" "}
              {lead.openToSuggestions ? "Yes" : "No"}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Travel Dates:</strong> {datesDisplay}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">{durationLabel}</strong>{" "}
              {durationDisplay}
            </p>
          </div>
        </div>

        {/* 3. Traveller Details */}
        <div className="bg-[#001233]/70 border border-white/10 rounded-xl p-4 space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FFD60A]">
            3. Traveller Details
          </h4>
          <div className="space-y-1 text-xs">
            <p className="text-gray-300">
              <strong className="text-white">Adults:</strong> {lead.adults ?? 0}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Children:</strong>{" "}
              {lead.children ?? 0}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Children&apos;s Ages:</strong>{" "}
              {childrenAges.length > 0 ? childrenAges.join(", ") : NOT_PROVIDED}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Senior Citizens:</strong>{" "}
              {lead.seniorCitizens ?? 0}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Total Travellers:</strong>{" "}
              {(lead.adults ?? 0) +
                (lead.children ?? 0) +
                (lead.seniorCitizens ?? 0)}
            </p>
          </div>
        </div>

        {/* 4. Budget & Preferences */}
        <div className="bg-[#001233]/70 border border-white/10 rounded-xl p-4 space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FFD60A]">
            4. Budget &amp; Preferences
          </h4>
          <div className="space-y-1 text-xs">
            <p className="text-gray-300">
              <strong className="text-white">Trip Type:</strong>{" "}
              {textOrFallback(tripTypeDisplay)}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Approximate Budget:</strong>{" "}
              {budgetDisplay}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Budget Scope:</strong>{" "}
              {textOrFallback(lead.budgetType)}
            </p>
          </div>
        </div>

        {/* 5. Transportation & Accommodation */}
        <div className="bg-[#001233]/70 border border-white/10 rounded-xl p-4 space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FFD60A]">
            5. Transportation &amp; Accommodation
          </h4>
          <div className="space-y-1 text-xs">
            <p className="text-gray-300">
              <strong className="text-white">Transportation:</strong>{" "}
              {transportModes.length > 0
                ? transportModes.join(", ")
                : NOT_PROVIDED}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Accommodation:</strong>{" "}
              {textOrFallback(lead.accommodationPreference)}
            </p>
            <p className="text-gray-300">
              <strong className="text-white">Rooms Required:</strong>{" "}
              {lead.roomsRequired != null ? lead.roomsRequired : NOT_PROVIDED}
            </p>
          </div>
        </div>

        {/* 6. Travel Experiences */}
        <div className="bg-[#001233]/70 border border-white/10 rounded-xl p-4 space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FFD60A]">
            6. Travel Experiences
          </h4>
          {experiences.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {experiences.map((exp) => (
                <span
                  key={exp}
                  className="px-2.5 py-1 rounded-full bg-[#FFD60A]/15 text-[#FFD60A] border border-[#FFD60A]/30 text-[11px] font-medium"
                >
                  {exp}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-400">{NOT_PROVIDED}</p>
          )}
        </div>
      </div>

      {/* 7. Additional Requirements */}
      <div className="bg-[#001233]/70 border border-white/10 rounded-xl p-4 space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FFD60A]">
          7. Additional Requirements
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <p className="text-gray-300">
            <strong className="text-white">Must-Visit Places:</strong>{" "}
            {textOrFallback(lead.mustVisitPlaces)}
          </p>
          <p className="text-gray-300">
            <strong className="text-white">Dietary Preference:</strong>{" "}
            {textOrFallback(lead.dietaryPreference)}
          </p>
          <p className="text-gray-300">
            <strong className="text-white">Special Occasion:</strong>{" "}
            {occasionDisplay}
          </p>
          <p className="text-gray-300">
            <strong className="text-white">Accessibility Requirements:</strong>{" "}
            {textOrFallback(lead.accessibilityRequirements)}
          </p>
          <p className="text-gray-300 md:col-span-2">
            <strong className="text-white">Additional Requests / Notes:</strong>{" "}
            {textOrFallback(lead.specialRequirements)}
          </p>
        </div>

        {Boolean(lead.generatedItinerary) && (
          <div className="pt-2 border-t border-white/10">
            <p className="text-xs text-gray-300 mb-1">
              <strong className="text-white">AI Generated Itinerary Snapshot:</strong>
            </p>
            <div className="bg-[#041537] rounded-lg p-3 max-h-40 overflow-y-auto text-xs text-gray-300 whitespace-pre-wrap">
              {typeof lead.generatedItinerary === "string"
                ? lead.generatedItinerary
                : JSON.stringify(lead.generatedItinerary, null, 2)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
