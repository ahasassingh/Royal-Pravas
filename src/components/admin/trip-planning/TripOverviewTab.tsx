import { useState } from "react";
import type { Lead, TripPlan } from "../../../../db/schema";
import { calculateTripDurationFromDates } from "../../../../contracts/trip-enquiry";
import { Loader2, Save } from "lucide-react";

const NOT_PROVIDED = "Not Provided";

function valOrFallback(v: string | null | undefined): string {
  const s = (v ?? "").trim();
  return s.length > 0 ? s : NOT_PROVIDED;
}

function listOrFallback(items: string[] | null | undefined): string {
  if (!Array.isArray(items) || items.length === 0) return NOT_PROVIDED;
  const clean = items.map((i) => i.trim()).filter(Boolean);
  return clean.length > 0 ? clean.join(", ") : NOT_PROVIDED;
}

interface TripOverviewTabProps {
  lead: Lead;
  tripPlan: TripPlan;
  isSavingNotes: boolean;
  onSaveInternalNotes: (notes: string) => void;
}

export function TripOverviewTab({
  lead,
  tripPlan,
  isSavingNotes,
  onSaveInternalNotes,
}: TripOverviewTabProps) {
  const [notesDraft, setNotesDraft] = useState(tripPlan.internalNotes ?? "");
  const isDirty = notesDraft !== (tripPlan.internalNotes ?? "");

  const calculatedDuration = calculateTripDurationFromDates(
    lead.departureDate,
    lead.returnDate,
  );
  const durationDisplay = calculatedDuration
    ? calculatedDuration
    : lead.flexibleDates
      ? valOrFallback(lead.tripDuration) === NOT_PROVIDED
        ? "Not decided yet"
        : valOrFallback(lead.tripDuration)
      : valOrFallback(lead.tripDuration);

  const phoneFull = lead.countryCode
    ? `${lead.countryCode} ${lead.phone}`
    : lead.phone;

  const tripTypeDisplay =
    lead.tripType === "Other" && lead.customTripType
      ? `Other (${lead.customTripType})`
      : lead.tripType || lead.tripPurpose || lead.travelStyle;

  const occasionDisplay =
    lead.specialOccasion && lead.specialOccasion !== "None"
      ? lead.specialOccasionDetails
        ? `${lead.specialOccasion} — ${lead.specialOccasionDetails}`
        : lead.specialOccasion
      : lead.specialOccasion || NOT_PROVIDED;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-white">
            Customer Enquiry Overview
          </h2>
          <p className="text-xs text-gray-400">
            Original customer-submitted requirements (read-only) paired with
            internal agency planning notes.
          </p>
        </div>
        <span className="text-xs px-3 py-1 rounded-full bg-white/10 text-gray-300">
          Lead #{lead.id} • Status: {lead.status}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Customer Information */}
        <div className="bg-[#001233]/80 border border-white/10 rounded-2xl p-5 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#FFD60A]">
            Customer Information
          </h3>
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-xs text-gray-400">Full Name</dt>
              <dd className="text-white font-medium">
                {valOrFallback(lead.name)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Email</dt>
              <dd className="text-gray-200">{valOrFallback(lead.email)}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Phone / WhatsApp Number</dt>
              <dd className="text-gray-200">{valOrFallback(phoneFull)}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Enquiry Source</dt>
              <dd className="text-gray-200">
                {lead.enquirySource === "trip_planner"
                  ? "Trip Planning Form"
                  : "AI Trip Planner"}
              </dd>
            </div>
          </dl>
        </div>

        {/* Trip Information */}
        <div className="bg-[#001233]/80 border border-white/10 rounded-2xl p-5 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#FFD60A]">
            Trip Information
          </h3>
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-xs text-gray-400">Starting City</dt>
              <dd className="text-white font-medium">
                {valOrFallback(lead.departureCity)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Destinations</dt>
              <dd className="text-gray-200">
                {Array.isArray(lead.destinations) &&
                lead.destinations.length > 0
                  ? lead.destinations.join(", ")
                  : valOrFallback(lead.destination)}
                {lead.openToSuggestions ? " (Open to suggestions)" : ""}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Travel Dates</dt>
              <dd className="text-gray-200">
                {lead.departureDate && lead.returnDate
                  ? `${lead.departureDate} to ${lead.returnDate}`
                  : valOrFallback(lead.travelDates)}{" "}
                {lead.flexibleDates ? "(Flexible Dates)" : ""}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Duration</dt>
              <dd className="text-[#FFD60A] font-medium">{durationDisplay}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Travellers</dt>
              <dd className="text-gray-200 text-xs leading-relaxed">
                {lead.adults} Adults • {lead.children} Children
                {Array.isArray(lead.childrenAges) &&
                lead.childrenAges.length > 0
                  ? ` (Ages: ${lead.childrenAges.join(", ")})`
                  : ""}{" "}
                • {lead.seniorCitizens} Senior Citizens
              </dd>
            </div>
          </dl>
        </div>

        {/* Preferences */}
        <div className="bg-[#001233]/80 border border-white/10 rounded-2xl p-5 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#FFD60A]">
            Preferences &amp; Requirements
          </h3>
          <dl className="space-y-2 text-xs">
            <div>
              <dt className="text-gray-400">Trip Type</dt>
              <dd className="text-white font-medium">
                {valOrFallback(tripTypeDisplay)}
              </dd>
            </div>
            <div>
              <dt className="text-gray-400">Budget &amp; Scope</dt>
              <dd className="text-[#FFD60A] font-medium">
                {lead.budget
                  ? `${lead.budget}${lead.budgetType ? ` (${lead.budgetType})` : ""}`
                  : valOrFallback(lead.estimatedBudget)}
              </dd>
            </div>
            <div>
              <dt className="text-gray-400">Transportation Preferences</dt>
              <dd className="text-gray-200">
                {listOrFallback(lead.transportationPreferences)}
              </dd>
            </div>
            <div>
              <dt className="text-gray-400">Accommodation Preference</dt>
              <dd className="text-gray-200">
                {valOrFallback(lead.accommodationPreference)}
                {lead.roomsRequired != null
                  ? ` (${lead.roomsRequired} rooms)`
                  : ""}
              </dd>
            </div>
            <div>
              <dt className="text-gray-400">Travel Experiences</dt>
              <dd className="text-gray-200">
                {listOrFallback(lead.travelExperiences)}
              </dd>
            </div>
            <div>
              <dt className="text-gray-400">Dietary &amp; Special Occasion</dt>
              <dd className="text-gray-200">
                {valOrFallback(lead.dietaryPreference)} • {occasionDisplay}
              </dd>
            </div>
            <div>
              <dt className="text-gray-400">Must-Visit Places</dt>
              <dd className="text-gray-200">
                {valOrFallback(lead.mustVisitPlaces)}
              </dd>
            </div>
            <div>
              <dt className="text-gray-400">
                Accessibility &amp; Additional Requests
              </dt>
              <dd className="text-gray-200">
                {lead.accessibilityRequirements || lead.specialRequirements
                  ? [
                      lead.accessibilityRequirements,
                      lead.specialRequirements,
                    ]
                      .filter(Boolean)
                      .join(" | ")
                  : NOT_PROVIDED}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Separate Internal Planning Notes */}
      <div className="bg-[#001233]/80 border border-[#FFD60A]/25 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#FFD60A]">
              Internal Agency Planning Notes
            </h3>
            <p className="text-xs text-gray-400">
              Private to Royal Pravas staff — never shown to the customer.
            </p>
          </div>
          {isDirty && (
            <span className="text-xs text-amber-300">Unsaved changes</span>
          )}
        </div>
        <p className="text-xs font-medium text-[#64748B]">
          Internal notes — visible to authorized staff only.
        </p>
        <textarea
          rows={4}
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          placeholder="Record supplier quotes, preferred hotels, vendor contacts, or margin notes..."
          className="w-full bg-[#041537] border border-white/15 rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#FFD60A]"
        />
        <div className="flex justify-end">
          <button
            type="button"
            disabled={isSavingNotes || !isDirty}
            onClick={() => onSaveInternalNotes(notesDraft)}
            className="inline-flex items-center gap-2 bg-[#FFD60A] text-[#001233] font-bold text-xs px-4 py-2.5 rounded-xl hover:bg-[#e5c009] transition-colors disabled:opacity-50"
          >
            {isSavingNotes ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {isSavingNotes ? "Saving..." : "Save Internal Notes"}
          </button>
        </div>
      </div>
    </div>
  );
}
