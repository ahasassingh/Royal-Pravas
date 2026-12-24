import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import {
  ArrowLeft,
  Calendar,
  Car,
  CheckCircle2,
  Compass,
  Hotel,
  Loader2,
  MapPin,
  MessageSquare,
  RefreshCw,
  Send,
  Sparkles,
  Users,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import type {
  AccommodationArrangement,
  CustomerDurationConfirmationState,
  CustomPricingResult,
  PublicFeasibilityResult,
  PublicPackageAttractionItem,
  PublicPackageHotelOption,
  TourMode,
  TravelPace,
} from "../../../contracts/local-tour-customizer";
import { TRAVEL_PACES } from "../../../contracts/local-tour-customizer";
import type { NormalizedLocation } from "../../../contracts/location-services";
import AttractionSelector from "./AttractionSelector";
import CustomItineraryPreview from "./CustomItineraryPreview";
import LocationAutocomplete from "./LocationAutocomplete";
import SafeTourImage from "@/pages/local-tours/SafeTourImage";
import {
  addDaysToIsoDate,
  formatInrFromPaise,
  generateIdempotencyKey,
  todayIsoLocal,
} from "@/pages/local-tours/utils";

interface CustomLocalTourConfiguratorProps {
  pkg: {
    id: number;
    title: string;
    slug: string;
    departureCity: string;
    destination: string;
    maxDurationDays: number;
    customerPricingEnabled?: boolean;
    customizableAttractions: PublicPackageAttractionItem[];
    customizableHotels: PublicPackageHotelOption[];
    vehicles: Array<{
      vehicleId: number;
      name: string;
      category: string;
      image: string | null;
      passengerCapacity: number;
      luggageCapacity: number;
      features: string[] | null;
      basePricePaise: number;
      pricingModel?: string;
    }>;
    addons: Array<{
      id: number;
      name: string;
      description: string | null;
      pricePaise: number;
      pricingType: string;
      isOptional: boolean;
    }>;
    oneDaySupported?: boolean;
    oneDayDisabledReason?: string | null;
  };
}

export default function CustomLocalTourConfigurator({
  pkg,
}: CustomLocalTourConfiguratorProps) {
  const utils = trpc.useUtils();
  const attractionSectionRef = useRef<HTMLDivElement | null>(null);
  const requestSeqRef = useRef(0);
  const pricingSeqRef = useRef(0);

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
  const [samePickupAndDrop, setSamePickupAndDrop] = useState(false);
  const [savedDropCity, setSavedDropCity] = useState(
    pkg.departureCity || "Pune",
  );
  const [savedDropLocation, setSavedDropLocation] = useState(
    `${pkg.departureCity || "Pune"} Drop-off Point`,
  );
  const [pickupResolvedLocation, setPickupResolvedLocation] =
    useState<NormalizedLocation | null>(null);
  const [dropResolvedLocation, setDropResolvedLocation] =
    useState<NormalizedLocation | null>(null);
  const [savedDropResolvedLocation, setSavedDropResolvedLocation] =
    useState<NormalizedLocation | null>(null);

  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [childAges, setChildAges] = useState<number[]>([]);
  const [seniorCitizens, setSeniorCitizens] = useState(0);
  const customerPricingEnabled = pkg.customerPricingEnabled ?? false;
  const [travelPace, setTravelPace] = useState<TravelPace>("balanced");

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [mustVisitIds, setMustVisitIds] = useState<number[]>([]);
  const [tourMode, setTourMode] = useState<TourMode | null>(null);
  const [showInfeasibilityPopup, setShowInfeasibilityPopup] = useState(false);
  const wasOneDayFeasibleRef = useRef(true);
  const lastAddedAttractionIdRef = useRef<number | null>(null);
  const alertShownForFingerprintRef = useRef<string | null>(null);

  // LT-C4: Vehicle, Accommodation, Add-ons & Contact state
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null>(
    pkg.vehicles[0]?.vehicleId ?? null,
  );
  const [accommodationArrangement, setAccommodationArrangement] =
    useState<AccommodationArrangement>("agency_arranged");
  const [preferredHotelId, setPreferredHotelId] = useState<number | null>(null);
  const [preferredHotelCategory, setPreferredHotelCategory] =
    useState("3-Star Hotel");
  const [preferredHotelZone, setPreferredHotelZone] = useState("");
  const [roomsRequested, setRoomsRequested] = useState(1);
  const [extraBedsRequested, setExtraBedsRequested] = useState(0);
  const [selectedAddonIds, setSelectedAddonIds] = useState<number[]>([]);

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    generateIdempotencyKey("cenq"),
  );

  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isItineraryStale, setIsItineraryStale] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicFeasibilityResult | null>(null);
  const [confirmation, setConfirmation] =
    useState<CustomerDurationConfirmationState | null>(null);

  const [isPricing, setIsPricing] = useState(false);
  const [pricingResult, setPricingResult] = useState<CustomPricingResult | null>(
    null,
  );
  const [pricingError, setPricingError] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);

  const [submittedEnquiry, setSubmittedEnquiry] = useState<{
    enquiryId: number;
    confirmationMessage: string;
    whatsappUrl: string;
    recommendedDays: number;
    overnightNights: number;
    pricingStatus: string | null;
    indicativePricePaise: number | null;
  } | null>(null);

  const totalPax = adults + children + seniorCitizens;

  const mandatoryIds = useMemo(
    () =>
      new Set(
        pkg.customizableAttractions
          .filter((a) => a.selectionRules?.mustIncludeByDefault)
          .map((a) => a.attractionId),
      ),
    [pkg.customizableAttractions],
  );

  // Invalidate incompatible vehicle when passenger count changes
  const effectiveVehicleId = useMemo(() => {
    if (!selectedVehicleId) return null;
    const found = pkg.vehicles.find((v) => v.vehicleId === selectedVehicleId);
    if (!found || totalPax > found.passengerCapacity) return null;
    return found.vehicleId;
  }, [pkg.vehicles, selectedVehicleId, totalPax]);

  const handleSelectTourMode = (nextMode: TourMode) => {
    setTourMode(nextMode);
    setShowInfeasibilityPopup(false);
    alertShownForFingerprintRef.current = null;
    if (nextMode === "one_day") {
      wasOneDayFeasibleRef.current = true;
      setAccommodationArrangement("not_required");
      setPreferredHotelId(null);
      setRoomsRequested(1);
      setExtraBedsRequested(0);
    } else {
      setAccommodationArrangement("agency_arranged");
    }
  };

  const handleToggleSelect = (attractionId: number) => {
    if (mandatoryIds.has(attractionId)) return;
    setSelectedIds((prev) => {
      if (prev.includes(attractionId)) {
        if (lastAddedAttractionIdRef.current === attractionId) {
          lastAddedAttractionIdRef.current = null;
        }
        setMustVisitIds((m) => m.filter((id) => id !== attractionId));
        return prev.filter((id) => id !== attractionId);
      }
      lastAddedAttractionIdRef.current = attractionId;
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

  const childAgesValid =
    children === 0 ||
    (childAges.length === children &&
      childAges.every((age) => Number.isInteger(age) && age >= 0 && age <= 9));
  const childAgeError =
    children > 0 && !childAgesValid
      ? "Children aged 10 years and above must be counted as adults."
      : null;

  const inputsValid =
    selectedIds.length > 0 &&
    Boolean(travelDate) &&
    pickupCity.trim().length > 0 &&
    pickupLocation.trim().length > 0 &&
    dropCity.trim().length > 0 &&
    dropLocation.trim().length > 0 &&
    adults >= 1 &&
    childAgesValid;

  // Immediate confirmation & pricing invalidation on any material planning input change (LT-C3 Preflight)
  useEffect(() => {
    setConfirmation(null);
    setIsItineraryStale(true);
    setResult(null);
    setPricingResult(null);
    setIdempotencyKey(generateIdempotencyKey("cenq"));
    if (selectedIds.length === 0) {
      setShowInfeasibilityPopup(false);
      wasOneDayFeasibleRef.current = true;
      alertShownForFingerprintRef.current = null;
    }
  }, [
    adults,
    childAges,
    children,
    dropCity,
    dropLocation,
    dropResolvedLocation,
    mustVisitIds,
    pickupCity,
    pickupLocation,
    pickupResolvedLocation,
    pickupTime,
    preferredHotelZone,
    selectedIds,
    seniorCitizens,
    tourMode,
    travelDate,
    travelPace,
  ]);

  // Debounced live feasibility evaluation (400ms) with out-of-order guard
  useEffect(() => {
    if (!inputsValid || !tourMode) {
      setResult(null);
      setEvalError(null);
      setIsItineraryStale(false);
      return;
    }

    const seq = ++requestSeqRef.current;
    setEvalError(null);

    const timer = window.setTimeout(async () => {
      setIsEvaluating(true);
      try {
        const res = await utils.localTour.evaluateCustomItinerary.fetch(
          {
            packageId: pkg.id,
            selectedAttractionIds: selectedIds,
            mustVisitAttractionIds: mustVisitIds,
            travelDate,
            preferredPickupTime: pickupTime,
            pickupCity: pickupCity.trim(),
            pickupLocation: pickupLocation.trim(),
            pickupResolvedLocation,
            dropCity: dropCity.trim(),
            dropLocation: dropLocation.trim(),
            dropResolvedLocation,
            adults,
            children,
            childAges,
            seniorCitizens,
            travelPace,
            tourMode,
            preferredHotelZone: preferredHotelZone.trim() || null,
          },
          { staleTime: 0 },
        );

        if (seq !== requestSeqRef.current) return;

        setResult(res);
        setIsItineraryStale(false);
        setEvalError(null);

        if (tourMode === "one_day") {
          const isOneDayFeasible =
            !res.recommendMultiDayConversion &&
            res.feasibilityStatus !== "overloaded_requires_extension" &&
            res.feasibilityStatus !== "infeasible";
          if (isOneDayFeasible) {
            alertShownForFingerprintRef.current = null;
          } else if (
            wasOneDayFeasibleRef.current &&
            alertShownForFingerprintRef.current !== res.itineraryFingerprint
          ) {
            alertShownForFingerprintRef.current = res.itineraryFingerprint;
            setShowInfeasibilityPopup(true);
          }
          wasOneDayFeasibleRef.current = isOneDayFeasible;
        } else {
          setShowInfeasibilityPopup(false);
        }

        if (res.overnightNights === 0) {
          setPreferredHotelId(null);
          setPreferredHotelCategory("3-Star Hotel");
          setRoomsRequested(1);
          setExtraBedsRequested(0);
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
    childAges,
    children,
    dropCity,
    dropLocation,
    dropResolvedLocation,
    inputsValid,
    mustVisitIds,
    pickupCity,
    pickupLocation,
    pickupResolvedLocation,
    pickupTime,
    pkg.id,
    preferredHotelZone,
    retryCounter,
    selectedIds,
    seniorCitizens,
    tourMode,
    travelDate,
    travelPace,
    utils,
  ]);

  // Live pricing evaluation when feasibility result & pricing preferences change
  useEffect(() => {
    if (!inputsValid || !result || isItineraryStale) {
      setPricingResult(null);
      return;
    }

    const seq = ++pricingSeqRef.current;
    setPricingError(null);

    const timer = window.setTimeout(async () => {
      setIsPricing(true);
      try {
        const res = await utils.localTour.calculateCustomPrice.fetch({
          packageId: pkg.id,
          selectedAttractionIds: selectedIds,
          mustVisitAttractionIds: mustVisitIds,
          travelDate,
          preferredPickupTime: pickupTime,
          pickupCity: pickupCity.trim(),
          pickupLocation: pickupLocation.trim(),
          pickupResolvedLocation,
          dropCity: dropCity.trim(),
          dropLocation: dropLocation.trim(),
          dropResolvedLocation,
          adults,
          children,
          childAges,
          seniorCitizens,
          travelPace,
          tourMode: tourMode ?? undefined,
          vehicleId: effectiveVehicleId,
          accommodationArrangement:
            result.overnightNights > 0
              ? accommodationArrangement
              : "not_required",
          preferredHotelId:
            result.overnightNights > 0 &&
            accommodationArrangement === "agency_arranged"
              ? preferredHotelId
              : null,
          preferredHotelCategory:
            result.overnightNights > 0 ? preferredHotelCategory : null,
          preferredHotelZone: preferredHotelZone.trim() || null,
          roomsRequested:
            result.overnightNights > 0 &&
            accommodationArrangement === "agency_arranged"
              ? roomsRequested
              : null,
          extraBedsRequested:
            result.overnightNights > 0 &&
            accommodationArrangement === "agency_arranged"
              ? extraBedsRequested
              : 0,
          selectedAddons: selectedAddonIds.map((addonId) => ({
            addonId,
            quantity: 1,
          })),
          confirmedItineraryFingerprint:
            confirmation?.confirmedFingerprint ?? result.itineraryFingerprint,
        });

        if (seq !== pricingSeqRef.current) return;
        setPricingResult(res);
      } catch (err) {
        if (seq !== pricingSeqRef.current) return;
        setPricingError(
          err instanceof Error
            ? err.message
            : "Could not calculate indicative pricing.",
        );
      } finally {
        if (seq === pricingSeqRef.current) {
          setIsPricing(false);
        }
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [
    accommodationArrangement,
    adults,
    childAges,
    children,
    confirmation?.confirmedFingerprint,
    dropCity,
    dropLocation,
    dropResolvedLocation,
    effectiveVehicleId,
    extraBedsRequested,
    inputsValid,
    isItineraryStale,
    mustVisitIds,
    pickupCity,
    pickupLocation,
    pickupResolvedLocation,
    pickupTime,
    pkg.id,
    preferredHotelCategory,
    preferredHotelId,
    preferredHotelZone,
    result,
    roomsRequested,
    selectedAddonIds,
    selectedIds,
    seniorCitizens,
    tourMode,
    travelDate,
    travelPace,
    utils,
  ]);

  const submitCustomMutation = trpc.localTour.submitCustomEnquiry.useMutation({
    onSuccess: (res) => {
      toast.success("Customized tour enquiry submitted!");
      setSubmittedEnquiry({
        enquiryId: res.enquiryId,
        confirmationMessage: res.confirmationMessage,
        whatsappUrl: res.whatsappUrl,
        recommendedDays: result?.recommendedDays ?? 1,
        overnightNights: result?.overnightNights ?? 0,
        pricingStatus: res.pricingCompletenessStatus ?? null,
        indicativePricePaise: res.indicativePricePaise,
      });
    },
    onError: (err) => toast.error(err.message),
  });

  const isDurationConfirmed =
    result !== null &&
    !isItineraryStale &&
    (result.recommendedDays === 1 ||
      (confirmation !== null &&
        confirmation.confirmedFingerprint === result.itineraryFingerprint));

  const canSubmitStandardEnquiry = Boolean(
    tourMode &&
      result &&
      !isItineraryStale &&
      !isEvaluating &&
      !isPricing &&
      isDurationConfirmed &&
      result.feasibilityStatus !== "infeasible" &&
      result.feasibilityStatus !== "overloaded_requires_extension" &&
      result.feasibilityStatus !== "custom_planning_required" &&
      !result.recommendMultiDayConversion &&
      (tourMode !== "one_day" ||
        (result.recommendedDays === 1 && result.overnightNights === 0)) &&
      (tourMode !== "multi_day" ||
        (result.recommendedDays >= 2 && result.overnightNights >= 1)) &&
      customerName.trim().length >= 2 &&
      /^[+\d][\d\s-]{7,19}$/.test(phone.trim()),
  );

  if (submittedEnquiry) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-28 pb-20">
        <div className="bg-[#2B2D42]/40 border border-emerald-400/30 rounded-3xl p-8 space-y-5">
          <div className="flex items-center gap-3 text-emerald-300">
            <CheckCircle2 className="w-8 h-8 shrink-0" />
            <div>
              <p className="text-xs font-mono uppercase tracking-wider">
                Enquiry Reference #{submittedEnquiry.enquiryId}
              </p>
              <h1 className="font-display font-bold text-2xl text-[#F7FFF7]">
                Customized Tour Enquiry Received
              </h1>
            </div>
          </div>
          <p className="text-sm text-[#CED0CE] leading-relaxed">
            {submittedEnquiry.confirmationMessage}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-[#001233]/70 rounded-2xl p-4">
            <div>
              <p className="text-[#CED0CE]/70">Destination</p>
              <p className="text-[#F7FFF7] font-bold mt-0.5">
                {pkg.destination}
              </p>
            </div>
            <div>
              <p className="text-[#CED0CE]/70">Duration</p>
              <p className="text-[#F7FFF7] font-bold mt-0.5">
                {submittedEnquiry.recommendedDays} Day(s) /{" "}
                {submittedEnquiry.overnightNights} Night(s)
              </p>
            </div>
            <div>
              <p className="text-[#CED0CE]/70">
                {customerPricingEnabled ? "Indicative Estimate" : "Quotation"}
              </p>
              <p className="text-[#FFD60A] font-bold mt-0.5">
                {customerPricingEnabled &&
                submittedEnquiry.indicativePricePaise != null
                  ? formatInrFromPaise(submittedEnquiry.indicativePricePaise)
                  : "Personalized quotation pending"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href={submittedEnquiry.whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-bold"
            >
              <MessageSquare className="w-4 h-4" />
              Chat on WhatsApp
            </a>
            <Link
              to="/local-tours"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFD60A] text-[#001233] text-xs font-bold"
            >
              Explore More Local Tours
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!tourMode) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-24 pb-20 space-y-6">
        <div>
          <Link
            to={`/local-tours/${pkg.slug}`}
            className="inline-flex items-center gap-1.5 text-xs text-[#FFD60A] hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to {pkg.title}
          </Link>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#F7FFF7]">
            Choose Your Tour Type
          </h1>
          <p className="text-xs sm:text-sm text-[#CED0CE] mt-1">
            Select how you would like to plan your customized {pkg.destination}{" "}
            tour from {pkg.departureCity}.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Option A — One-Day Tour */}
          <div
            className={`bg-[#2B2D42]/40 border rounded-3xl p-6 flex flex-col justify-between gap-5 transition-colors ${
              pkg.oneDaySupported === false
                ? "border-[#F7FFF7]/10 opacity-75"
                : "border-[#F7FFF7]/15 hover:border-[#FFD60A]/60"
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FFD60A]/15 text-[#FFD60A]">
                  1 Day / 0 Nights
                </span>
                {pkg.oneDaySupported === false && (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-200 border border-amber-400/30">
                    Multi-Day Required
                  </span>
                )}
              </div>
              <h2 className="font-display font-bold text-xl text-[#F7FFF7]">
                One-Day Tour
              </h2>
              <p className="text-xs text-[#CED0CE] leading-relaxed">
                Explore your favourite attractions and return home on the same
                day with a comfortable, carefully planned sightseeing itinerary.
              </p>
              <ul className="space-y-1.5 text-xs text-[#F7FFF7]/90 pt-1">
                <li>• Same-day departure and return</li>
                <li>• No overnight accommodation</li>
                <li>• Time-based attraction selection</li>
                <li>• Sightseeing completed by approximately 4:30–5:00 PM</li>
                <li>• Expected home return by approximately 7:00–8:00 PM</li>
                <li>• Comfortable travelling and sightseeing schedule</li>
              </ul>
              {pkg.oneDaySupported === false && (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-200 leading-relaxed">
                  {pkg.oneDayDisabledReason ||
                    "One-Day Tour is not practical for this route from your departure city. Please select Multi-Day Tour."}
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={pkg.oneDaySupported === false}
              onClick={() => handleSelectTourMode("one_day")}
              className="w-full py-3 px-4 rounded-xl bg-[#FFD60A] text-[#001233] font-bold text-sm hover:bg-[#FFD60A]/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {pkg.oneDaySupported === false
                ? "One-Day Tour Unavailable"
                : "Customize One-Day Tour"}
            </button>
          </div>

          {/* Option B — Multi-Day Tour */}
          <div className="bg-[#2B2D42]/40 border border-[#F7FFF7]/15 hover:border-[#FFD60A]/60 rounded-3xl p-6 flex flex-col justify-between gap-5 transition-colors">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/10 text-[#F7FFF7]">
                  2 or More Days
                </span>
              </div>
              <h2 className="font-display font-bold text-xl text-[#F7FFF7]">
                Multi-Day Tour
              </h2>
              <p className="text-xs text-[#CED0CE] leading-relaxed">
                Explore more destinations and attractions at a relaxed pace with
                comfortable overnight stays and flexible sightseeing schedules.
              </p>
              <ul className="space-y-1.5 text-xs text-[#F7FFF7]/90 pt-1">
                <li>• Multiple sightseeing days</li>
                <li>• Overnight accommodation</li>
                <li>• Flexible attraction selection</li>
                <li>• Geographically optimized itineraries</li>
                <li>• Comfortable travel and rest periods</li>
                <li>• Hotel arrival around 7:00 PM where appropriate</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => handleSelectTourMode("multi_day")}
              className="w-full py-3 px-4 rounded-xl bg-[#001233] border-2 border-[#FFD60A] text-[#FFD60A] font-bold text-sm hover:bg-[#FFD60A] hover:text-[#001233] transition-colors"
            >
              Customize Multi-Day Tour
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-24 pb-20 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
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
            Select attractions, vehicle, and accommodation preferences. No
            advance payment required.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 bg-[#2B2D42]/45 border border-white/15 rounded-2xl px-3.5 py-2 text-xs">
          <span className="text-[#CED0CE]">Tour Mode:</span>
          <strong className="text-[#FFD60A]">
            {tourMode === "one_day"
              ? "One-Day Tour (1D/0N)"
              : "Multi-Day Tour (2+ Days)"}
          </strong>
          <button
            type="button"
            onClick={() =>
              handleSelectTourMode(
                tourMode === "one_day" ? "multi_day" : "one_day",
              )
            }
            className="ml-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-[#FFD60A] hover:text-[#001233] text-[#F7FFF7] font-semibold transition-colors"
          >
            Change Tour Type
          </button>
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
                  onChange={(e) => {
                    const next = e.target.value;
                    setPickupCity(next);
                    if (samePickupAndDrop) setDropCity(next);
                  }}
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
              </div>
              <div className="sm:col-span-2">
                <LocationAutocomplete
                  label="Pickup Location"
                  placeholder="Search pickup landmark, society, hotel, or station..."
                  cityBias={pickupCity}
                  textValue={pickupLocation}
                  resolvedLocation={pickupResolvedLocation}
                  testIdPrefix="pickup-location"
                  onTextChange={(next) => {
                    setPickupLocation(next);
                    if (samePickupAndDrop) {
                      setDropLocation(next);
                    }
                  }}
                  onResolvedChange={(loc) => {
                    setPickupResolvedLocation(loc);
                    if (samePickupAndDrop) {
                      setDropResolvedLocation(loc ? { ...loc } : null);
                    }
                  }}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#F7FFF7] cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={samePickupAndDrop}
                    data-testid="same-pickup-drop-checkbox"
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setSamePickupAndDrop(checked);
                      if (checked) {
                        setSavedDropCity(dropCity);
                        setSavedDropLocation(dropLocation);
                        setSavedDropResolvedLocation(dropResolvedLocation);
                        setDropCity(pickupCity);
                        setDropLocation(pickupLocation);
                        setDropResolvedLocation(
                          pickupResolvedLocation
                            ? { ...pickupResolvedLocation }
                            : null,
                        );
                      } else {
                        setDropCity(savedDropCity);
                        setDropLocation(savedDropLocation);
                        setDropResolvedLocation(savedDropResolvedLocation);
                      }
                    }}
                    className="w-4 h-4 accent-[#FFD60A]"
                  />
                  Same pickup and drop location
                </label>
                {samePickupAndDrop && (
                  <p className="text-[11px] text-[#CED0CE] mt-1">
                    Drop-off synchronized:{" "}
                    <span className="text-[#F7FFF7] font-medium">
                      {dropLocation || "—"} ({dropCity || "—"})
                    </span>
                  </p>
                )}
              </div>
              {!samePickupAndDrop && (
                <>
                  <div>
                    <label className="block text-[#CED0CE] mb-1">
                      Drop City
                    </label>
                    <input
                      type="text"
                      value={dropCity}
                      onChange={(e) => {
                        setDropCity(e.target.value);
                        setSavedDropCity(e.target.value);
                      }}
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <LocationAutocomplete
                      label="Drop Location"
                      placeholder="Search drop landmark, society, hotel, or station..."
                      cityBias={dropCity}
                      textValue={dropLocation}
                      resolvedLocation={dropResolvedLocation}
                      testIdPrefix="drop-location"
                      onTextChange={(next) => {
                        setDropLocation(next);
                        setSavedDropLocation(next);
                      }}
                      onResolvedChange={(loc) => {
                        setDropResolvedLocation(loc);
                        setSavedDropResolvedLocation(loc);
                      }}
                    />
                  </div>
                </>
              )}
            </div>
          </section>

          {/* 2. Travellers & Travel Pace */}
          <section className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-2xl p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-[#F7FFF7] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#FFD60A]" />
              2. Travellers &amp; Travel Pace ({totalPax} guests)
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
                  onChange={(e) => {
                    const nextCount = Math.max(
                      0,
                      Math.min(50, Number(e.target.value) || 0),
                    );
                    setChildren(nextCount);
                    setChildAges((prev) => {
                      if (nextCount === 0) return [];
                      if (nextCount > prev.length) {
                        return [
                          ...prev,
                          ...Array.from(
                            { length: nextCount - prev.length },
                            () => 5,
                          ),
                        ];
                      }
                      return prev.slice(0, nextCount);
                    });
                  }}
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

            <p className="text-[11px] text-[#CED0CE]/85 leading-relaxed">
              Children aged 9 years or below are considered children.
              Travellers aged 10 years and above are counted as adults.
            </p>

            {children > 0 && (
              <div className="space-y-2 bg-[#001233]/50 border border-white/10 rounded-xl p-3">
                <p className="text-[11px] font-semibold text-[#F7FFF7]">
                  Child Ages (0–9 years)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {childAges.map((age, idx) => (
                    <div key={idx}>
                      <label className="block text-[11px] text-[#CED0CE] mb-1">
                        Child {idx + 1} Age
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={17}
                        value={age}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setChildAges((prev) =>
                            prev.map((a, i) =>
                              i === idx
                                ? Number.isFinite(val)
                                  ? Math.max(0, Math.trunc(val))
                                  : 0
                                : a,
                            ),
                          );
                        }}
                        className="w-full bg-[#001233] border border-white/15 rounded-lg px-2.5 py-1.5 text-[#F7FFF7]"
                      />
                    </div>
                  ))}
                </div>
                {childAgeError && (
                  <p className="text-[11px] text-rose-300 font-medium">
                    {childAgeError}
                  </p>
                )}
              </div>
            )}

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

          {/* 3. Attraction Selection */}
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

            {selectedIds.length === 0 && (
              <div
                data-testid="empty-attraction-selection-state"
                className="bg-[#001233]/70 border border-white/15 rounded-2xl p-4 text-xs text-[#CED0CE]"
              >
                Select the attractions you would like to visit. We will
                automatically calculate your itinerary and check whether your
                selection fits within your chosen tour duration.
              </div>
            )}

            {/* Live One-Day Tour Feasibility Summary (Section 11) */}
            {tourMode === "one_day" && result && !isItineraryStale && (
              <div
                className={`rounded-2xl border p-4 text-xs space-y-2 ${
                  result.recommendMultiDayConversion ||
                  result.feasibilityStatus === "overloaded_requires_extension" ||
                  result.feasibilityStatus === "infeasible"
                    ? "bg-amber-500/10 border-amber-400/40 text-amber-100"
                    : "bg-emerald-500/10 border-emerald-400/30 text-emerald-100"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-sm">
                    {result.recommendMultiDayConversion ||
                    result.feasibilityStatus ===
                      "overloaded_requires_extension" ||
                    result.feasibilityStatus === "infeasible"
                      ? "One-Day Tour — Selection Exceeds Available Time"
                      : "One-Day Tour"}
                  </p>
                  <span className="font-semibold">
                    Selected attractions: {selectedIds.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                  <p>
                    Estimated sightseeing completion:{" "}
                    <strong>{result.oneDaySightseeingEndTime ?? "—"}</strong>
                  </p>
                  <p>
                    Estimated home arrival:{" "}
                    <strong>{result.oneDayExpectedDropoffTime ?? "—"}</strong>
                  </p>
                  {(result.recommendMultiDayConversion ||
                    result.feasibilityStatus ===
                      "overloaded_requires_extension" ||
                    result.feasibilityStatus === "infeasible") && (
                    <p>
                      Latest permitted home arrival:{" "}
                      <strong>
                        {result.oneDayLatestDropoffDeadline ?? "20:00"}
                      </strong>
                    </p>
                  )}
                </div>
                {!result.recommendMultiDayConversion &&
                result.feasibilityStatus !== "overloaded_requires_extension" &&
                result.feasibilityStatus !== "infeasible" ? (
                  <p className="text-[11px]">
                    Status: Comfortable within your selected tour duration.
                  </p>
                ) : (
                  <div className="space-y-1 pt-1">
                    {(result.infeasibilityReasons ?? []).map((reason, idx) => (
                      <p key={idx} className="text-[11px]">
                        • {reason}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 4. Vehicle Preference */}
          <section className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-2xl p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-[#F7FFF7] flex items-center gap-2">
              <Car className="w-4 h-4 text-[#FFD60A]" />
              4. Vehicle Preference (Subject to Availability)
            </h2>
            {pkg.vehicles.length === 0 ? (
              <p className="text-xs text-[#CED0CE]">
                No vehicles pre-configured; our team will recommend a suitable
                vehicle in your quotation.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {pkg.vehicles.map((v) => {
                  const fits = totalPax <= v.passengerCapacity;
                  const active = effectiveVehicleId === v.vehicleId;
                  return (
                    <button
                      key={v.vehicleId}
                      type="button"
                      disabled={!fits}
                      onClick={() => setSelectedVehicleId(v.vehicleId)}
                      className={`text-left rounded-2xl border p-3.5 transition-colors flex gap-3 ${
                        active
                          ? "bg-[#FFD60A]/15 border-[#FFD60A]"
                          : fits
                            ? "bg-[#001233]/70 border-white/10 hover:border-white/25"
                            : "bg-[#001233]/30 border-white/5 opacity-45 cursor-not-allowed"
                      }`}
                    >
                      <div className="w-16 h-14 rounded-xl overflow-hidden bg-[#001233] shrink-0">
                        <SafeTourImage
                          src={v.image}
                          alt={v.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="space-y-0.5 text-xs">
                        <p className="font-bold text-[#F7FFF7]">{v.name}</p>
                        <p className="text-[11px] text-[#CED0CE]">
                          {v.category} • Up to {v.passengerCapacity} guests •{" "}
                          {v.luggageCapacity} bags
                        </p>
                        {!fits && (
                          <p className="text-[10px] text-red-300">
                            Capacity exceeded ({totalPax} guests)
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 5. Conditional Accommodation Arrangement */}
          {result && result.overnightNights > 0 && (
            <section className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-2xl p-5 space-y-4">
              <h2 className="font-display font-bold text-base text-[#F7FFF7] flex items-center gap-2">
                <Hotel className="w-4 h-4 text-[#FFD60A]" />
                5. Accommodation Preference ({result.overnightNights} Night(s))
              </h2>
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setAccommodationArrangement("agency_arranged")}
                  className={`px-3.5 py-2 rounded-xl font-semibold border ${
                    accommodationArrangement === "agency_arranged"
                      ? "bg-[#FFD60A] text-[#001233] border-[#FFD60A]"
                      : "bg-[#001233] text-[#CED0CE] border-white/15"
                  }`}
                >
                  Arranged by Royal Pravas
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccommodationArrangement("customer_arranged");
                    setPreferredHotelId(null);
                  }}
                  className={`px-3.5 py-2 rounded-xl font-semibold border ${
                    accommodationArrangement === "customer_arranged"
                      ? "bg-[#FFD60A] text-[#001233] border-[#FFD60A]"
                      : "bg-[#001233] text-[#CED0CE] border-white/15"
                  }`}
                >
                  I Will Arrange My Own Stay
                </button>
              </div>

              {accommodationArrangement === "agency_arranged" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {pkg.customizableHotels.length > 0 && (
                    <div className="sm:col-span-2">
                      <label className="block text-[#CED0CE] mb-1">
                        Preferred Hotel (Optional)
                      </label>
                      <select
                        value={preferredHotelId ?? ""}
                        onChange={(e) =>
                          setPreferredHotelId(
                            e.target.value ? Number(e.target.value) : null,
                          )
                        }
                        className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                      >
                        <option value="">
                          Any hotel in preferred category (Team to suggest)
                        </option>
                        {pkg.customizableHotels.map((h) => (
                          <option key={h.packageHotelId} value={h.hotelId}>
                            {h.name} ({h.location})
                            {customerPricingEnabled
                              ? h.perRoomPerNightPaise != null
                                ? ` — ${formatInrFromPaise(h.perRoomPerNightPaise)}/room/night`
                                : " — Rate pending quotation"
                              : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-[#CED0CE] mb-1">
                      Preferred Category
                    </label>
                    <select
                      value={preferredHotelCategory}
                      onChange={(e) =>
                        setPreferredHotelCategory(e.target.value)
                      }
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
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
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[#CED0CE] mb-1">Rooms</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={roomsRequested}
                        onChange={(e) =>
                          setRoomsRequested(
                            Math.max(1, Number(e.target.value) || 1),
                          )
                        }
                        className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                      />
                    </div>
                    <div>
                      <label className="block text-[#CED0CE] mb-1">
                        Extra Beds
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={extraBedsRequested}
                        onChange={(e) =>
                          setExtraBedsRequested(
                            Math.max(0, Number(e.target.value) || 0),
                          )
                        }
                        className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs">
                  <label className="block text-[#CED0CE] mb-1">
                    Your Hotel Area / Zone (for transfer planning)
                  </label>
                  <input
                    type="text"
                    value={preferredHotelZone}
                    onChange={(e) => setPreferredHotelZone(e.target.value)}
                    placeholder="e.g. Colaba, Bandra, Central Pune"
                    className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                  />
                </div>
              )}
            </section>
          )}

          {/* 6. Optional Add-ons */}
          {pkg.addons.length > 0 && (
            <section className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-2xl p-5 space-y-3">
              <h2 className="font-display font-bold text-base text-[#F7FFF7] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FFD60A]" />
                Optional Add-ons
              </h2>
              <div className="space-y-2 text-xs">
                {pkg.addons.map((addon) => {
                  const checked = selectedAddonIds.includes(addon.id);
                  return (
                    <label
                      key={addon.id}
                      className="flex items-center justify-between gap-2 bg-[#001233]/70 border border-white/10 rounded-xl px-3 py-2.5 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 text-[#F7FFF7]">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedAddonIds((prev) =>
                              prev.includes(addon.id)
                                ? prev.filter((id) => id !== addon.id)
                                : [...prev, addon.id],
                            )
                          }
                          className="accent-[#FFD60A]"
                        />
                        {addon.name}
                      </span>
                      {customerPricingEnabled && (
                        <span className="text-[#FFD60A] font-semibold">
                          {formatInrFromPaise(addon.pricePaise)}{" "}
                          {addon.pricingType === "per_person" ? "/ person" : ""}
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Itinerary, Pricing & Enquiry Submission Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
          {(isEvaluating || isPricing) && (
            <div
              role="status"
              className="flex items-center gap-2 bg-[#2B2D42]/60 border border-[#FFD60A]/30 rounded-xl px-4 py-2.5 text-xs text-[#FFD60A]"
            >
              <Loader2 className="w-4 h-4 animate-spin" />
              {customerPricingEnabled
                ? "Updating your recommended itinerary & pricing..."
                : "Updating your recommended itinerary..."}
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

          {/* Indicative Pricing Breakdown (hidden when customerPricingEnabled=false) */}
          {customerPricingEnabled && pricingResult && !isItineraryStale && (
            <div className="bg-[#2B2D42]/45 border border-[#FFD60A]/30 rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[#F7FFF7]">
                  Indicative Price Breakdown
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFD60A]/20 text-[#FFD60A]">
                  {pricingResult.pricingCompletenessStatus.replace("_", " ")}
                </span>
              </div>

              <p className="text-[11px] text-[#CED0CE]">
                {pricingResult.statusBannerMessage}
              </p>

              <div className="space-y-1.5 border-t border-white/10 pt-2">
                {pricingResult.lineItems.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-[#CED0CE]">{item.label}</span>
                    <span className="text-[#F7FFF7] font-semibold">
                      {item.amountPaise != null
                        ? formatInrFromPaise(item.amountPaise)
                        : "Pending"}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-white/10 pt-2 flex items-center justify-between text-sm font-bold">
                <span className="text-[#F7FFF7]">
                  {pricingResult.completeIndicativeTotalPaise != null
                    ? "Indicative Total"
                    : "Known Subtotal"}
                </span>
                <span className="text-[#FFD60A]">
                  {formatInrFromPaise(
                    pricingResult.completeIndicativeTotalPaise ??
                      pricingResult.knownSubtotalPaise,
                  )}
                </span>
              </div>
            </div>
          )}

          {!customerPricingEnabled && result && !isItineraryStale && (
            <div className="bg-[#2B2D42]/45 border border-[#FFD60A]/30 rounded-2xl p-4 space-y-2 text-xs">
              <h3 className="font-bold text-[#FFD60A] text-sm">
                Personalized Quotation
              </h3>
              <p className="text-[#CED0CE] leading-relaxed">
                Our travel experts will review your customized itinerary,
                vehicle preferences and accommodation requirements to provide
                you with a personalized quotation.
              </p>
              <p className="text-[11px] text-[#F7FFF7]/80">
                No advance payment is required. Submit your enquiry and our team
                will contact you with the final details.
              </p>
            </div>
          )}

          {customerPricingEnabled && pricingError && (
            <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-xl p-3">
              {pricingError}
            </p>
          )}

          {/* Enquiry Submission Form */}
          {result &&
            !isItineraryStale &&
            result.feasibilityStatus !== "infeasible" &&
            result.feasibilityStatus !== "custom_planning_required" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!canSubmitStandardEnquiry || !result) return;
                  submitCustomMutation.mutate({
                    packageId: pkg.id,
                    selectedAttractionIds: selectedIds,
                    mustVisitAttractionIds: mustVisitIds,
                    travelDate,
                    preferredPickupTime: pickupTime,
                    pickupCity: pickupCity.trim(),
                    pickupLocation: pickupLocation.trim(),
                    pickupResolvedLocation,
                    dropCity: dropCity.trim(),
                    dropLocation: dropLocation.trim(),
                    dropResolvedLocation,
                    adults,
                    children,
                    childAges,
                    seniorCitizens,
                    travelPace,
                    tourMode: tourMode ?? undefined,
                    vehicleId: effectiveVehicleId,
                    accommodationArrangement:
                      result.overnightNights > 0
                        ? accommodationArrangement
                        : "not_required",
                    preferredHotelId:
                      result.overnightNights > 0 &&
                      accommodationArrangement === "agency_arranged"
                        ? preferredHotelId
                        : null,
                    preferredHotelCategory:
                      result.overnightNights > 0
                        ? preferredHotelCategory
                        : null,
                    preferredHotelZone: preferredHotelZone.trim() || null,
                    roomsRequested:
                      result.overnightNights > 0 &&
                      accommodationArrangement === "agency_arranged"
                        ? roomsRequested
                        : null,
                    extraBedsRequested:
                      result.overnightNights > 0 &&
                      accommodationArrangement === "agency_arranged"
                        ? extraBedsRequested
                        : 0,
                    selectedAddons: selectedAddonIds.map((addonId) => ({
                      addonId,
                      quantity: 1,
                    })),
                    customerName: customerName.trim(),
                    phone: phone.trim(),
                    email: email.trim() || null,
                    message: message.trim() || null,
                    confirmedItineraryFingerprint:
                      confirmation?.confirmedFingerprint ??
                      result.itineraryFingerprint,
                    acknowledgedPricingFingerprint: customerPricingEnabled
                      ? (pricingResult?.pricingFingerprint ?? null)
                      : null,
                    idempotencyKey,
                  });
                }}
                className="bg-[#2B2D42]/45 border border-white/10 rounded-2xl p-4 space-y-3 text-xs"
              >
                <h3 className="font-bold text-[#F7FFF7] text-sm">
                  Request Final Quotation
                </h3>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full Name *"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone / WhatsApp Number *"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email Address (Optional)"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />
                <textarea
                  rows={2}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Special requests (Optional)"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-[#F7FFF7]"
                />

                {!isDurationConfirmed && (
                  <p className="text-[11px] text-amber-300">
                    Please confirm your {result.recommendedDays}-day tour
                    duration above before submitting.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={
                    !canSubmitStandardEnquiry || submitCustomMutation.isPending
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#FFD60A] text-[#001233] font-bold disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  {submitCustomMutation.isPending
                    ? "Submitting Enquiry..."
                    : "Submit Tour Enquiry"}
                </button>
                <p className="text-[11px] text-[#CED0CE]/80 text-center">
                  No advance payment required. Our team will verify availability
                  and contact you with the final quotation.
                </p>
              </form>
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
      {/* One-Day Infeasibility Alert Popup (Section 12-14) */}
      {showInfeasibilityPopup && result && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="infeasible-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div className="max-w-md w-full bg-[#001233] border border-[#FFD60A]/50 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3
              id="infeasible-modal-title"
              className="font-display font-bold text-lg text-[#FFD60A]"
            >
              Your Selection Requires More Time
            </h3>
            <p className="text-xs text-[#CED0CE] leading-relaxed">
              Your selected attractions cannot be comfortably covered within a
              one-day tour while allowing sufficient time for travelling,
              sightseeing, meals, rest and the return journey.
            </p>
            <p className="text-xs text-[#F7FFF7] leading-relaxed">
              For the comfort of your family and driver, we recommend converting
              your customized trip into a multi-day tour.
            </p>
            {(result.oneDayExpectedDropoffTime ||
              result.oneDaySightseeingEndTime ||
              (result.infeasibilityReasons?.length ?? 0) > 0) && (
              <div className="bg-[#2B2D42]/50 border border-white/10 rounded-xl p-3 space-y-1 text-[11px] text-[#CED0CE]">
                <p>
                  Selected attractions:{" "}
                  <strong className="text-[#F7FFF7]">
                    {selectedIds.length}
                  </strong>
                </p>
                {result.oneDaySightseeingEndTime && (
                  <p>
                    Estimated sightseeing completion:{" "}
                    <strong className="text-[#F7FFF7]">
                      {result.oneDaySightseeingEndTime}
                    </strong>
                  </p>
                )}
                {result.oneDayExpectedDropoffTime && (
                  <p>
                    Estimated final drop-off:{" "}
                    <strong className="text-[#F7FFF7]">
                      {result.oneDayExpectedDropoffTime}
                    </strong>{" "}
                    (Maximum permitted:{" "}
                    <strong className="text-[#F7FFF7]">
                      {result.oneDayLatestDropoffDeadline ?? "20:00"}
                    </strong>
                    )
                  </p>
                )}
                {(result.oneDayTimingOverrunMinutes ?? 0) > 0 && (
                  <p>
                    Additional time required: approximately{" "}
                    <strong className="text-[#FFD60A]">
                      {result.oneDayTimingOverrunMinutes} minutes
                    </strong>
                  </p>
                )}
                {(result.infeasibilityReasons ?? []).map((r, i) => (
                  <p key={i}>• {r}</p>
                ))}
              </div>
            )}
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleSelectTourMode("multi_day")}
                className="w-full px-4 py-2.5 rounded-xl bg-[#FFD60A] text-[#001233] text-xs font-bold"
              >
                Convert to Multi-Day Tour
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowInfeasibilityPopup(false);
                  attractionSectionRef.current?.scrollIntoView({
                    behavior: "smooth",
                  });
                }}
                className="w-full px-4 py-2.5 rounded-xl bg-white/10 border border-white/20 text-[#F7FFF7] text-xs font-semibold hover:bg-white/15"
              >
                Review Selected Attractions
              </button>
              {lastAddedAttractionIdRef.current !== null &&
                !mandatoryIds.has(lastAddedAttractionIdRef.current) &&
                !mustVisitIds.includes(lastAddedAttractionIdRef.current) && (
                  <button
                    type="button"
                    onClick={() => {
                      const undoId = lastAddedAttractionIdRef.current;
                      lastAddedAttractionIdRef.current = null;
                      setShowInfeasibilityPopup(false);
                      if (undoId !== null) {
                        setSelectedIds((prev) =>
                          prev.filter((id) => id !== undoId),
                        );
                      }
                    }}
                    className="w-full px-4 py-2 rounded-xl bg-transparent border border-white/10 text-[#CED0CE] text-xs hover:text-[#F7FFF7]"
                  >
                    Undo Last Selection
                  </button>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
