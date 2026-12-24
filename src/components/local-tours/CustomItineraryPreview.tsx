import { useState } from "react";
import { Link } from "react-router";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Hotel,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type {
  CustomerDurationConfirmationState,
  PublicFeasibilityResult,
} from "../../../contracts/local-tour-customizer";

interface CustomItineraryPreviewProps {
  result: PublicFeasibilityResult;
  confirmation: CustomerDurationConfirmationState | null;
  preferredHotelCategory: string;
  roomsRequested: number;
  onHotelCategoryChange: (value: string) => void;
  onRoomsChange: (value: number) => void;
  onConfirmDuration: () => void;
  onApplyRemovalSuggestion: (attractionId: number) => void;
  onReviseAttractions: () => void;
}

export default function CustomItineraryPreview({
  result,
  confirmation,
  preferredHotelCategory,
  roomsRequested,
  onHotelCategoryChange,
  onRoomsChange,
  onConfirmDuration,
  onApplyRemovalSuggestion,
  onReviseAttractions,
}: CustomItineraryPreviewProps) {
  const [expandedDays, setExpandedDays] = useState<Record<number, boolean>>({
    1: true,
  });

  const isConfirmedForCurrentRevision =
    confirmation !== null &&
    confirmation.confirmedFingerprint === result.itineraryFingerprint;

  const statusConfig: Record<
    PublicFeasibilityResult["feasibilityStatus"],
    { label: string; tone: string; summary: string }
  > = {
    comfortable: {
      label: "Comfortable Itinerary",
      tone: "bg-emerald-500/15 text-emerald-200 border-emerald-400/30",
      summary:
        "Your selected attractions fit comfortably within our recommended daily sightseeing, travel, and break allowances.",
    },
    overloaded_requires_extension: {
      label: `${result.recommendedDays} Days / ${result.overnightNights} Night(s) Recommended`,
      tone: "bg-amber-500/15 text-amber-200 border-amber-400/30",
      summary: `Your selected attractions cannot be comfortably covered in one day. We recommend a ${result.recommendedDays} Days / ${result.overnightNights} Night(s) tour to allow sufficient sightseeing time, travel and rest breaks.`,
    },
    requires_agency_verification: {
      label: "Provisional — Agency Verification Required",
      tone: "bg-blue-500/15 text-blue-200 border-blue-400/30",
      summary:
        "We generated a provisional schedule, but some travel times, opening hours, or overnight hotel zones require confirmation by our travel team.",
    },
    infeasible: {
      label: "Schedule Adjustment Needed",
      tone: "bg-red-500/15 text-red-200 border-red-400/30",
      summary:
        "One or more operational constraints (such as attraction closure days, opening windows, or driving limits) prevent a valid schedule for this combination.",
    },
    custom_planning_required: {
      label: "Custom Planning Required",
      tone: "bg-purple-500/15 text-purple-200 border-purple-400/30",
      summary: `This selection requires more than the ${result.maxDurationDays}-day standard package limit. Please revise your selections or submit a custom trip planning enquiry.`,
    },
  };

  const badge = statusConfig[result.feasibilityStatus];

  return (
    <div className="space-y-5">
      {/* Status Banner */}
      <div className={`rounded-2xl border p-4 space-y-2 ${badge.tone}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider">
            {badge.label}
          </span>
          <span className="text-xs font-semibold">
            {result.recommendedDays} Day(s) • {result.overnightNights} Night(s)
          </span>
        </div>
        <p className="text-xs leading-relaxed">{badge.summary}</p>
      </div>

      {/* Reasons for additional days */}
      {result.reasonsForAdditionalDays.length > 0 && (
        <div className="bg-[#2B2D42]/40 border border-[#FFD60A]/25 rounded-2xl p-4 space-y-1.5 text-xs text-[#F7FFF7]">
          <p className="font-bold text-[#FFD60A]">
            Why {result.recommendedDays} days are recommended:
          </p>
          {result.reasonsForAdditionalDays.map((r, idx) => (
            <p key={idx} className="text-[#CED0CE]">
              • {r}
            </p>
          ))}
        </div>
      )}

      {/* Warnings */}
      {result.warnings.length > 0 && (
        <div className="bg-blue-500/10 border border-blue-400/25 rounded-2xl p-4 space-y-1.5 text-xs text-blue-100">
          <p className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-blue-300" />
            Indicative Planning Notes
          </p>
          {result.warnings.map((w, idx) => (
            <p key={idx}>• {w.message}</p>
          ))}
        </div>
      )}

      {/* Unscheduled Attractions */}
      {result.unscheduledAttractions.length > 0 && (
        <div className="bg-red-500/10 border border-red-400/25 rounded-2xl p-4 space-y-2 text-xs text-red-100">
          <p className="font-bold flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-red-300" />
            Attractions That Could Not Fit
          </p>
          {result.unscheduledAttractions.map((u) => (
            <p key={u.attractionId}>
              • <strong>{u.name}:</strong> {u.reason}
            </p>
          ))}
          {result.feasibilityStatus === "custom_planning_required" && (
            <Link
              to="/#contact"
              className="inline-flex items-center gap-1.5 mt-1 px-3 py-1.5 rounded-xl bg-[#FFD60A] text-[#001233] font-bold"
            >
              Request Custom Trip Planning
            </Link>
          )}
        </div>
      )}

      {/* Customer Duration Confirmation & 1-Day Retention Helper */}
      {result.recommendedDays > 1 && (
        <div className="bg-[#2B2D42]/45 border border-[#FFD60A]/30 rounded-2xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#F7FFF7]">
                Confirm Your Tour Duration
              </p>
              <p className="text-[11px] text-[#CED0CE]">
                {isConfirmedForCurrentRevision
                  ? `Confirmed: ${result.recommendedDays} Days / ${result.overnightNights} Night(s) (revision verified)`
                  : `Please confirm whether you want to proceed with ${result.recommendedDays} Days / ${result.overnightNights} Night(s) or revise attractions.`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onConfirmDuration}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                  isConfirmedForCurrentRevision
                    ? "bg-emerald-500 text-white"
                    : "bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109]"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isConfirmedForCurrentRevision
                  ? "Extended Tour Confirmed"
                  : `Continue with ${result.recommendedDays}-Day Tour`}
              </button>
              <button
                type="button"
                onClick={onReviseAttractions}
                className="px-3 py-2 rounded-xl bg-white/10 text-[#F7FFF7] text-xs font-semibold hover:bg-white/15"
              >
                Customize Attractions
              </button>
            </div>
          </div>

          {/* Bounded suggestions to shorten / retain 1-day tour */}
          {result.removalSuggestions.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-2">
              <p className="text-[11px] font-semibold text-[#FFD60A]">
                Want a shorter tour? Suggestions to reduce daily workload (optional stops only):
              </p>
              <div className="space-y-1.5">
                {result.removalSuggestions.map((s) => (
                  <div
                    key={s.attractionId}
                    className="flex flex-wrap items-center justify-between gap-2 bg-[#001233]/70 rounded-xl px-3 py-2 text-xs"
                  >
                    <span className="text-[#CED0CE]">{s.summary}</span>
                    <button
                      type="button"
                      onClick={() => onApplyRemovalSuggestion(s.attractionId)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-[#FFD60A] hover:text-[#001233] text-[#F7FFF7] font-semibold transition-colors"
                    >
                      Remove {s.name}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result.oneDayRetainExplanation && (
            <p className="text-[11px] text-[#CED0CE]/90 pt-1">
              {result.oneDayRetainExplanation}
            </p>
          )}
        </div>
      )}

      {/* Conditional Overnight Accommodation Preview */}
      {result.accommodationPreview && (
        <div className="bg-[#2B2D42]/40 border border-white/10 rounded-2xl p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <Hotel className="w-4 h-4 text-[#FFD60A] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-[#F7FFF7]">
                Overnight Accommodation Required ({result.accommodationPreview.requiredNights} Night(s))
              </h4>
              <p className="text-[11px] text-[#CED0CE]">
                Zone Assumption: {result.accommodationPreview.hotelZoneAssumption}
                {result.accommodationPreview.isProvisionalHotelZone
                  ? " (Provisional — not a confirmed reservation)"
                  : ""}
              </p>
              <p className="text-[11px] text-blue-200">
                {result.accommodationPreview.availabilityMessage}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
            <div>
              <label className="block text-[#CED0CE] mb-1">
                Preferred Hotel Category
              </label>
              <select
                value={preferredHotelCategory}
                onChange={(e) => onHotelCategoryChange(e.target.value)}
                className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
              >
                <option value="3-Star Hotel">3-Star Hotel</option>
                <option value="4-Star Hotel">4-Star Hotel</option>
                <option value="5-Star / Luxury Resort">5-Star / Luxury Resort</option>
                <option value="Budget Hotel">Budget Hotel</option>
                <option value="Homestay / Villa">Homestay / Villa</option>
              </select>
            </div>
            <div>
              <label className="block text-[#CED0CE] mb-1">
                Estimated Rooms Needed
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={roomsRequested}
                onChange={(e) =>
                  onRoomsChange(Math.max(1, Number(e.target.value) || 1))
                }
                className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Day-Wise Indicative Itinerary Timeline */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-[#F7FFF7] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#FFD60A]" />
            Proposed Day-Wise Itinerary (Indicative Timings)
          </h3>
          <span className="text-[11px] text-[#CED0CE]">
            Total Tour Time: ~{result.totalCustomerDurationMinutes} mins (~
            {result.proposedDays.reduce((s, d) => s + d.travelMinutes, 0)} mins
            driving
            {result.proposedDays.some((d) =>
              d.blocks.some((b) => b.travelEstimateMissing),
            )
              ? " • partial, pending verification"
              : ""}{" "}
            • {result.recommendedDays} day
            {result.recommendedDays > 1 ? "s" : ""})
          </span>
        </div>

        {result.proposedDays.map((day) => {
          const isOpen = expandedDays[day.dayNumber] ?? day.dayNumber === 1;
          const firstSightseeing = day.blocks.find(
            (b) => b.category === "sightseeing",
          );
          const hasMissingTravel = day.blocks.some((b) => b.travelEstimateMissing);
          const endLabel = day.overnightStayRequired
            ? `Hotel arrival ~${day.endTime}`
            : `Final drop-off ~${day.endTime}`;
          return (
            <div
              key={day.dayNumber}
              className="bg-[#2B2D42]/35 border border-[#F7FFF7]/10 rounded-2xl overflow-hidden"
            >
              <button
                type="button"
                onClick={() =>
                  setExpandedDays((prev) => ({
                    ...prev,
                    [day.dayNumber]: !isOpen,
                  }))
                }
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-white/5"
              >
                <div>
                  <p className="text-xs font-bold text-[#F7FFF7]">
                    {day.title} • {day.date}
                  </p>
                  <p className="text-[11px] text-[#CED0CE]">
                    {hasMissingTravel
                      ? "Provisional timings (pending travel verification)"
                      : `${day.startTime} – ${day.endTime} (Day Total ${day.customerDurationMinutes}m) • ${endLabel}`}
                  </p>
                  <p className="text-[11px] text-[#CED0CE]/90">
                    {firstSightseeing
                      ? firstSightseeing.timingProvisional
                        ? "Sightseeing start provisional • "
                        : `Sightseeing starts ~${firstSightseeing.startTime} • `
                      : ""}
                    {day.attractionCount} stops • Sightseeing {day.visitMinutes}
                    m • Local {day.localTravelMinutes ?? day.travelMinutes}m
                    {(day.intercityTravelMinutes ?? 0) > 0
                      ? ` • Intercity ${day.intercityTravelMinutes}m`
                      : ""}{" "}
                    • Meals/Rest {day.breakMinutes}m
                  </p>
                  {day.startingLocationLabel && day.endingLocationLabel && (
                    <p className="text-[10px] text-[#CED0CE]/75 mt-0.5">
                      {day.startingLocationLabel} → {day.endingLocationLabel}
                    </p>
                  )}
                </div>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#FFD60A]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#FFD60A]" />
                )}
              </button>

              {isOpen && (
                <div className="px-4 pb-4 pt-1 space-y-2 border-t border-white/10">
                  {day.blocks.map((b) => (
                    <div
                      key={b.order}
                      className="flex items-start justify-between gap-2 bg-[#001233]/75 rounded-xl px-3 py-2 text-xs"
                    >
                      <div className="flex items-start gap-2">
                        <Clock className="w-3.5 h-3.5 text-[#FFD60A] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-[#F7FFF7] font-medium">
                            {b.title}
                          </p>
                          <p className="text-[11px] text-[#CED0CE]/80">
                            {b.travelEstimateMissing
                              ? "Pending travel-time confirmation • Pending agency verification"
                              : b.timingProvisional
                                ? `Provisional (~${b.startTime}–${b.endTime}, pending travel verification)`
                                : `${b.startTime}–${b.endTime} (indicative)`}
                            {!b.travelEstimateMissing &&
                            b.estimatedDistanceKm != null &&
                            b.estimatedDistanceKm > 0
                              ? ` • Road distance: ${b.estimatedDistanceKm} km`
                              : ""}
                            {!b.travelEstimateMissing &&
                              (b.travelEstimateSource === "provider_routing"
                                ? " • Road-based estimate"
                                : b.travelEstimateSource === "admin_configured" ||
                                    b.travelEstimateSource === "manual_survey"
                                  ? b.category === "intercity_travel"
                                    ? " • Static corridor fallback"
                                    : " • Agency-verified route estimate"
                                  : b.travelEstimateSource ===
                                      "coordinate_estimate"
                                    ? " • Approximate coordinate-based estimate"
                                    : b.travelEstimateSource === "cached_route"
                                      ? " • Road-based estimate"
                                      : "")}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] text-[#FFD60A] shrink-0">
                        {b.travelEstimateMissing
                          ? "Pending verification"
                          : `${b.durationMinutes}m`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <p className="text-[11px] text-[#CED0CE]/80 italic">
          Timings are approximate and may vary depending on traffic, attraction
          availability, weather and local conditions.
        </p>
      </div>

      {/* Pricing Safety Notice (LT-C3) */}
      <div className="bg-[#FFD60A]/10 border border-[#FFD60A]/30 rounded-2xl p-4 flex items-start gap-2.5 text-xs text-[#F7FFF7]">
        <Sparkles className="w-4 h-4 text-[#FFD60A] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold text-[#FFD60A]">Quotation Pending</p>
          <p className="text-[#CED0CE]">
            Your customized itinerary is ready. Final pricing will depend on your
            selected vehicle, tour duration and accommodation requirements.
          </p>
        </div>
      </div>
    </div>
  );
}
