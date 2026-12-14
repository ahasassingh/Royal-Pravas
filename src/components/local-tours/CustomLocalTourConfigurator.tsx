import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import {
  ArrowLeft,
  Calendar,
  Compass,
  Loader2,
  MapPin,
  RefreshCw,
  Users,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import type {
  CustomerDurationConfirmationState,
  PublicFeasibilityResult,
  PublicPackageAttractionItem,
  TravelPace,
} from "../../../contracts/local-tour-customizer";
import { TRAVEL_PACES } from "../../../contracts/local-tour-customizer";
import AttractionSelector from "./AttractionSelector";
import CustomItineraryPreview from "./CustomItineraryPreview";
import { addDaysToIsoDate, todayIsoLocal } from "@/pages/local-tours/utils";

interface CustomLocalTourConfiguratorProps {
  pkg: {
    id: number;
    title: string;
    slug: string;
    departureCity: string;
    destination: string;
    maxDurationDays: number;
    customizableAttractions: PublicPackageAttractionItem[];
  };
}

export default function CustomLocalTourConfigurator({
  pkg,
}: CustomLocalTourConfiguratorProps) {
  const utils = trpc.useUtils();
  const attractionSectionRef = useRef<HTMLDivElement | null>(null);
  const requestSeqRef = useRef(0);

  const defaultSelected = useMemo(() => {
    const defaults = pkg.customizableAttractions
      .filter(
        (a) => a.isDefaultSelected || a.selectionRules?.mustIncludeByDefault,
      )
      .map((a) => a.attractionId);
    if (defaults.length > 0) return defaults;
    return pkg.customizableAttractions.slice(0, 2).map((a) => a.attractionId);
  }, [pkg.customizableAttractions]);

  const [travelDate, setTravelDate] = useState(() =>
    addDaysToIsoDate(todayIsoLocal(), 7),
  );
  const [pickupTime, setPickupTime] = useState("07:00");
  const [pickupCity, setPickupCity] = useState(pkg.departureCity || "Pune");
  const [pickupLocation, setPickupLocation] = useState(
    `${pkg.departureCity || "Pune"} Pickup Point`,
  );
  const [dropCity, setDropCity] = useState(pkg.departureCity || "Pune");
  const [dropLocation, setDropLocation] = useState(
    `${pkg.departureCity || "Pune"} Drop-off Point`,
  );

  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [seniorCitizens, setSeniorCitizens] = useState(0);
  const [travelPace, setTravelPace] = useState<TravelPace>("balanced");

  const [selectedIds, setSelectedIds] = useState<number[]>(defaultSelected);
  const [mustVisitIds, setMustVisitIds] = useState<number[]>([]);

  const [preferredHotelCategory, setPreferredHotelCategory] =
    useState("3-Star Hotel");
  const [roomsRequested, setRoomsRequested] = useState(1);

  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicFeasibilityResult | null>(null);
  const [confirmation, setConfirmation] =
    useState<CustomerDurationConfirmationState | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);

  const mandatoryIds = useMemo(
    () =>
      new Set(
        pkg.customizableAttractions
          .filter((a) => a.selectionRules?.mustIncludeByDefault)
          .map((a) => a.attractionId),
      ),
    [pkg.customizableAttractions],
  );

  const handleToggleSelect = (attractionId: number) => {
    if (mandatoryIds.has(attractionId)) return;
    setSelectedIds((prev) => {
      if (prev.includes(attractionId)) {
        setMustVisitIds((m) => m.filter((id) => id !== attractionId));
        return prev.filter((id) => id !== attractionId);
      }
      return [...prev, attractionId];
    });
  };

  const handleToggleMustVisit = (attractionId: number) => {
    if (!selectedIds.includes(attractionId)) {
      setSelectedIds((prev) => [...prev, attractionId]);
    }
    setMustVisitIds((prev) =>
      prev.includes(attractionId)
        ? prev.filter((id) => id !== attractionId)
        : [...prev, attractionId],
    );
  };

  const handleApplyRemovalSuggestion = (attractionId: number) => {
    if (mandatoryIds.has(attractionId)) return;
    setSelectedIds((prev) => prev.filter((id) => id !== attractionId));
    setMustVisitIds((prev) => prev.filter((id) => id !== attractionId));
  };

  const inputsValid =
    selectedIds.length > 0 &&
    Boolean(travelDate) &&
    pickupCity.trim().length > 0 &&
    pickupLocation.trim().length > 0 &&
    dropCity.trim().length > 0 &&
    dropLocation.trim().length > 0 &&
    adults >= 1;

  // Debounced live evaluation (400ms) with out-of-order request revision guard
  useEffect(() => {
    if (!inputsValid) {
      setResult(null);
      setEvalError(null);
      return;
    }

    const seq = ++requestSeqRef.current;
    setEvalError(null);

    const timer = window.setTimeout(async () => {
      setIsEvaluating(true);
      try {
        const res = await utils.localTour.evaluateCustomItinerary.fetch({
          packageId: pkg.id,
          selectedAttractionIds: selectedIds,
          mustVisitAttractionIds: mustVisitIds,
          travelDate,
          preferredPickupTime: pickupTime,
          pickupCity: pickupCity.trim(),
          pickupLocation: pickupLocation.trim(),
          dropCity: dropCity.trim(),
          dropLocation: dropLocation.trim(),
          adults,
          children,
          seniorCitizens,
          travelPace,
        });

        if (seq !== requestSeqRef.current) {
          return; // Discard stale response
        }

        setResult(res);
        setEvalError(null);

        // Invalidate stale confirmation if fingerprint changed
        setConfirmation((prev) =>
          prev && prev.confirmedFingerprint !== res.itineraryFingerprint
            ? null
            : prev,
        );

        // Clear incompatible overnight preferences when returning to 1-day tour
        if (res.overnightNights === 0) {
          setPreferredHotelCategory("3-Star Hotel");
          setRoomsRequested(1);
        }
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setEvalError(
          err instanceof Error
            ? err.message
            : "Could not evaluate itinerary right now. Your selections are preserved.",
        );
      } finally {
        if (seq === requestSeqRef.current) {
          setIsEvaluating(false);
        }
      }
    }, 400);

    return () => window.clearTimeout(timer);
  }, [
    adults,
    children,
    dropCity,
    dropLocation,
    inputsValid,
    mustVisitIds,
    pickupCity,
    pickupLocation,
    pickupTime,
    pkg.id,
    retryCounter,
    selectedIds,
    seniorCitizens,
    travelDate,
    travelPace,
    utils,
  ]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-24 pb-20 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to={`/local-tours/${pkg.slug}`}
            className="inline-flex items-center gap-1.5 text-xs text-[#FFD60A] hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to {pkg.title}
          </Link>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#F7FFF7]">
            Customize {pkg.title}
          </h1>
          <p className="text-xs sm:text-sm text-[#CED0CE] mt-1">
            Select your preferred sightseeing stops. We automatically calculate
            comfort-checked day-wise schedules and overnight requirements (up to{" "}
            {pkg.maxDurationDays} days).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Configuration Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Travel Date & Pickup / Drop */}
          <section className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-2xl p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-[#F7FFF7] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#FFD60A]" />
              1. Travel Date &amp; Pickup / Drop Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#CED0CE] mb-1">Travel Date</label>
                <input
                  type="date"
                  min={todayIsoLocal()}
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
              </div>
              <div>
                <label className="block text-[#CED0CE] mb-1">
                  Preferred Pickup Time
                </label>
                <input
                  type="time"
                  value={pickupTime}
                  onChange={(e) => setPickupTime(e.target.value)}
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
              </div>
              <div>
                <label className="block text-[#CED0CE] mb-1">Pickup City</label>
                <input
                  type="text"
                  value={pickupCity}
                  onChange={(e) => setPickupCity(e.target.value)}
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
              </div>
              <div>
                <label className="block text-[#CED0CE] mb-1">
                  Pickup Location
                </label>
                <input
                  type="text"
                  value={pickupLocation}
                  onChange={(e) => setPickupLocation(e.target.value)}
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
              </div>
              <div>
                <label className="block text-[#CED0CE] mb-1">Drop City</label>
                <input
                  type="text"
                  value={dropCity}
                  onChange={(e) => setDropCity(e.target.value)}
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
              </div>
              <div>
                <label className="block text-[#CED0CE] mb-1">
                  Drop Location
                </label>
                <input
                  type="text"
                  value={dropLocation}
                  onChange={(e) => setDropLocation(e.target.value)}
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
              </div>
            </div>
          </section>

          {/* 2 & 3. Travellers & Travel Pace */}
          <section className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-2xl p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-[#F7FFF7] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#FFD60A]" />
              2. Travellers &amp; Travel Pace
            </h2>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[#CED0CE] mb-1">Adults</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={adults}
                  onChange={(e) =>
                    setAdults(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
              </div>
              <div>
                <label className="block text-[#CED0CE] mb-1">Children</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={children}
                  onChange={(e) =>
                    setChildren(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
              </div>
              <div>
                <label className="block text-[#CED0CE] mb-1">
                  Senior Citizens
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={seniorCitizens}
                  onChange={(e) =>
                    setSeniorCitizens(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {TRAVEL_PACES.map((pace) => {
                const active = travelPace === pace;
                return (
                  <button
                    key={pace}
                    type="button"
                    onClick={() => setTravelPace(pace)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border capitalize transition-colors ${
                      active
                        ? "bg-[#FFD60A] text-[#001233] border-[#FFD60A]"
                        : "bg-[#001233] text-[#CED0CE] border-white/15 hover:text-white"
                    }`}
                  >
                    {pace.replace("_", " ")}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Attraction Selection */}
          <section
            ref={attractionSectionRef}
            className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-2xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base text-[#F7FFF7] flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#FFD60A]" />
                3. Select Sightseeing Attractions ({selectedIds.length} selected)
              </h2>
              {mustVisitIds.length > 0 && (
                <span className="text-[11px] text-[#FFD60A] font-semibold">
                  {mustVisitIds.length} Must Visit
                </span>
              )}
            </div>

            <AttractionSelector
              attractions={pkg.customizableAttractions}
              selectedIds={selectedIds}
              mustVisitIds={mustVisitIds}
              onToggleSelect={handleToggleSelect}
              onToggleMustVisit={handleToggleMustVisit}
            />
          </section>
        </div>

        {/* Sticky Itinerary & Duration Summary Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
          {isEvaluating && (
            <div
              role="status"
              className="flex items-center gap-2 bg-[#2B2D42]/60 border border-[#FFD60A]/30 rounded-xl px-4 py-2.5 text-xs text-[#FFD60A]"
            >
              <Loader2 className="w-4 h-4 animate-spin" />
              Updating your recommended itinerary...
            </div>
          )}

          {selectedIds.length === 0 && (
            <div className="bg-[#2B2D42]/40 border border-amber-400/30 rounded-2xl p-5 text-xs text-amber-200 space-y-2">
              <p className="font-bold">No attractions selected</p>
              <p>
                Select at least one sightseeing attraction to generate your
                recommended itinerary and duration.
              </p>
            </div>
          )}

          {evalError && (
            <div className="bg-red-500/10 border border-red-400/30 rounded-2xl p-4 text-xs text-red-200 space-y-2">
              <p className="font-bold">Could not update itinerary</p>
              <p>{evalError}</p>
              <button
                type="button"
                onClick={() => setRetryCounter((c) => c + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFD60A] text-[#001233] font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Evaluation
              </button>
            </div>
          )}

          {result && !evalError && (
            <CustomItineraryPreview
              result={result}
              confirmation={confirmation}
              preferredHotelCategory={preferredHotelCategory}
              roomsRequested={roomsRequested}
              onHotelCategoryChange={setPreferredHotelCategory}
              onRoomsChange={setRoomsRequested}
              onConfirmDuration={() =>
                setConfirmation({
                  confirmedFingerprint: result.itineraryFingerprint,
                  confirmedDays: result.recommendedDays,
                  confirmedNights: result.overnightNights,
                  confirmedAt: new Date().toISOString(),
                })
              }
              onApplyRemovalSuggestion={handleApplyRemovalSuggestion}
              onReviseAttractions={() =>
                attractionSectionRef.current?.scrollIntoView({
                  behavior: "smooth",
                })
              }
            />
          )}

          {!result && !evalError && !isEvaluating && selectedIds.length > 0 && (
            <div className="bg-[#2B2D42]/30 border border-white/10 rounded-2xl p-5 text-xs text-[#CED0CE] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#FFD60A]" />
              Complete your travel date and pickup details to preview your
              recommended itinerary.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
