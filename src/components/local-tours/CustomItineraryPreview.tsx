import { useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Car,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Compass,
  Hotel,
  MapPin,
  Ship,
  Utensils,
} from "lucide-react";
import type {
  PublicFeasibilityResult,
  PublicItineraryBlock,
} from "../../../contracts/local-tour-customizer";

interface CustomItineraryPreviewProps {
  result: PublicFeasibilityResult;
  preferredHotelCategory: string;
  roomsRequested: number;
  onHotelCategoryChange: (value: string) => void;
  onRoomsChange: (value: number) => void;
}

function getBlockIcon(category: PublicItineraryBlock["category"], title: string) {
  if (category === "pickup" || category === "drop_off") return MapPin;
  if (category === "intercity_travel" || category === "local_travel") {
    return title.toLowerCase().includes("ferry") ? Ship : Car;
  }
  if (category === "meal_break") return Utensils;
  if (category === "rest_break") return Coffee;
  if (category === "hotel_checkin" || category === "hotel_checkout") return Hotel;
  return Compass;
}

function formatFriendlyTimingNote(b: PublicItineraryBlock): string {
  if (b.travelEstimateMissing) {
    return "Our team will confirm this timing";
  }
  const baseTime = b.timingProvisional
    ? `Provisional (~${b.startTime}–${b.endTime})`
    : `${b.startTime}–${b.endTime}`;
  const dist =
    b.estimatedDistanceKm != null && b.estimatedDistanceKm > 0
      ? ` • ${b.estimatedDistanceKm} km`
      : "";
  if (
    b.category === "local_travel" ||
    b.category === "intercity_travel"
  ) {
    const label =
      b.travelEstimateSource === "provider_routing" ||
      b.travelEstimateSource === "cached_route"
        ? "Estimated drive time"
        : "Approximate travel time";
    return `${baseTime}${dist} • ${label}`;
  }
  return baseTime;
}

export default function CustomItineraryPreview({
  result,
  preferredHotelCategory,
  roomsRequested,
  onHotelCategoryChange,
  onRoomsChange,
}: CustomItineraryPreviewProps) {
  const [expandedDays, setExpandedDays] = useState<Record<number, boolean>>({
    1: true,
  });

  const hasMissingTravel = result.proposedDays.some((d) =>
    d.blocks.some((b) => b.travelEstimateMissing),
  );

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div
        className={`rounded-2xl border p-4 text-sm ${
          result.feasibilityStatus === "comfortable"
            ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
            : result.feasibilityStatus === "requires_agency_verification"
              ? "bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]"
              : "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
        }`}
      >
        <p className="font-semibold">
          {result.feasibilityStatus === "comfortable"
            ? "Your personalised itinerary fits comfortably within your selected tour duration."
            : result.feasibilityStatus === "requires_agency_verification"
              ? "Your draft itinerary is ready. A few travel timings or attraction details will be confirmed by our team."
              : "Some timings or constraints need adjustment before finalizing."}
        </p>
      </div>

      {/* Warnings */}
      {result.warnings.length > 0 && (
        <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 space-y-1.5 text-xs text-[#1E40AF]">
          <p className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            Helpful Travel Notes
          </p>
          {result.warnings.map((w, i) => (
            <p key={i}>• {typeof w === "string" ? w : w.message}</p>
          ))}
        </div>
      )}

      {/* Accommodation Preference Preview when overnight stay is needed */}
      {result.accommodationPreview && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F8FC] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <Hotel className="w-5 h-5 text-[#102A43] shrink-0 mt-0.5" />
            <div>
              <h3 className="rp-heading text-base font-bold text-[#102A43]">
                Overnight Stay ({result.accommodationPreview.requiredNights}{" "}
                Night{result.accommodationPreview.requiredNights > 1 ? "s" : ""})
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Suggested area: {result.accommodationPreview.hotelZoneAssumption}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Preferred Hotel Category
              </label>
              <select
                value={preferredHotelCategory}
                onChange={(e) => onHotelCategoryChange(e.target.value)}
                className="w-full min-h-[44px] bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-sm text-[#102A43]"
              >
                <option value="3-Star Hotel">3-Star Hotel</option>
                <option value="4-Star Hotel">4-Star Hotel</option>
                <option value="5-Star / Luxury Resort">
                  5-Star / Luxury Resort
                </option>
                <option value="Budget Hotel">Budget Hotel</option>
                <option value="Homestay / Villa">Homestay / Villa</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Rooms Needed
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={roomsRequested}
                onChange={(e) =>
                  onRoomsChange(Math.max(1, Number(e.target.value) || 1))
                }
                className="w-full min-h-[44px] bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-sm text-[#102A43]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Day-Wise Vertical Timeline */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="rp-heading font-bold text-lg text-[#102A43] flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#102A43]" />
            Day-Wise Schedule
          </h3>
          {hasMissingTravel && (
            <span className="text-xs font-medium text-[#1E40AF]">
              Some travel timings pending team confirmation
            </span>
          )}
        </div>

        {result.proposedDays.map((day) => {
          const isOpen = expandedDays[day.dayNumber] ?? day.dayNumber === 1;
          const dayHasMissing = day.blocks.some((b) => b.travelEstimateMissing);
          return (
            <div
              key={day.dayNumber}
              className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden shadow-sm"
            >
              <button
                type="button"
                onClick={() =>
                  setExpandedDays((prev) => ({
                    ...prev,
                    [day.dayNumber]: !isOpen,
                  }))
                }
                className="w-full px-5 py-4 bg-[#F3F8FC] flex items-center justify-between text-left hover:bg-[#E2E8F0]/40 transition-colors"
              >
                <div>
                  <p className="rp-heading text-base font-bold text-[#102A43]">
                    {day.title} • {day.date}
                  </p>
                  <p className="text-xs text-[#475569] mt-0.5">
                    {dayHasMissing
                      ? "Provisional timings (our team will confirm)"
                      : `${day.startTime} – ${day.endTime} • ${day.attractionCount} places • Driving ~${day.travelMinutes}m`}
                  </p>
                </div>
                {isOpen ? (
                  <ChevronUp className="w-5 h-5 text-[#102A43]" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-[#102A43]" />
                )}
              </button>

              {isOpen && (
                <div className="p-5 space-y-3">
                  {day.blocks.map((b) => {
                    const Icon = getBlockIcon(b.category, b.title);
                    return (
                      <div
                        key={b.order}
                        className="flex items-start justify-between gap-3 border-l-2 border-[#FFC928] pl-4 py-1"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-lg bg-[#FFF8DD] flex items-center justify-center shrink-0 mt-0.5">
                            <Icon className="w-4 h-4 text-[#102A43]" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-[#102A43]">
                              {b.title}
                            </p>
                            <p className="text-xs text-[#64748B] flex items-center gap-1 mt-0.5">
                              <Clock className="w-3 h-3" />
                              {formatFriendlyTimingNote(b)}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-[#102A43] shrink-0 bg-[#F3F8FC] px-2.5 py-1 rounded-lg">
                          {b.travelEstimateMissing
                            ? "Pending"
                            : `${b.durationMinutes}m`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        <p className="text-xs text-[#64748B] italic">
          Timings are estimated and may vary slightly depending on local traffic
          and attraction hours.
        </p>
      </div>
    </div>
  );
}
