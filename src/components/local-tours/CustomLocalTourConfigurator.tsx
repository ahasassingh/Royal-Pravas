import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import {
  ArrowLeft,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Hotel,
  Loader2,
  MessageSquare,
  Minus,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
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
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const requestSeqRef = useRef(0);
  const pricingSeqRef = useRef(0);

  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4>(1);
  const goToStep = (nextStep: 1 | 2 | 3 | 4) => {
    setActiveStep(nextStep);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      window.setTimeout(() => {
        stepHeadingRef.current?.focus();
      }, 60);
    }
  };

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
    `${pkg.departureCity || "Pune"} Pickup Point`,
  );
  const [samePickupAndDrop, setSamePickupAndDrop] = useState(true);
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

  const stepLabels: Array<{ step: 1 | 2 | 3 | 4; label: string }> = [
    { step: 1, label: "Trip Details" },
    { step: 2, label: "Choose Places" },
    { step: 3, label: "Your Itinerary" },
    { step: 4, label: "Vehicle & Enquiry" },
  ];

  const activeStepTitle =
    stepLabels.find((s) => s.step === activeStep)?.label ?? "Trip Details";

  const selectedAttractionList = useMemo(
    () =>
      selectedIds
        .map((id) =>
          pkg.customizableAttractions.find((a) => a.attractionId === id),
        )
        .filter((a): a is PublicPackageAttractionItem => Boolean(a)),
    [pkg.customizableAttractions, selectedIds],
  );

  const selectedVehicleObj = useMemo(
    () => pkg.vehicles.find((v) => v.vehicleId === effectiveVehicleId) ?? null,
    [effectiveVehicleId, pkg.vehicles],
  );

  const oneDayOverloaded = Boolean(
    tourMode === "one_day" &&
      result &&
      !isItineraryStale &&
      (result.recommendMultiDayConversion ||
        result.feasibilityStatus === "overloaded_requires_extension" ||
        result.feasibilityStatus === "infeasible"),
  );

  const canProceedToStep4 = Boolean(
    selectedIds.length > 0 &&
      result &&
      !isItineraryStale &&
      !isEvaluating &&
      result.feasibilityStatus !== "infeasible" &&
      result.feasibilityStatus !== "custom_planning_required" &&
      !result.recommendMultiDayConversion,
  );

  if (submittedEnquiry) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-28 pb-20">
        <div className="bg-white border border-emerald-200 rounded-3xl p-6 sm:p-10 shadow-sm space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Enquiry Reference #{submittedEnquiry.enquiryId}
              </p>
              <h1 className="rp-heading font-bold text-2xl sm:text-3xl text-[#102A43] mt-1">
                Your Trip Enquiry Has Been Received!
              </h1>
            </div>
          </div>

          <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
            {submittedEnquiry.confirmationMessage}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm bg-[#F3F8FC] border border-[#E2E8F0] rounded-2xl p-4 sm:p-5">
            <div>
              <p className="text-xs text-[#475569]">Destination</p>
              <p className="text-[#102A43] font-bold mt-0.5">
                {pkg.destination}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#475569]">Tour Duration</p>
              <p className="text-[#102A43] font-bold mt-0.5">
                {submittedEnquiry.recommendedDays} Day(s) /{" "}
                {submittedEnquiry.overnightNights} Night(s)
              </p>
            </div>
            <div>
              <p className="text-xs text-[#475569]">
                {customerPricingEnabled ? "Indicative Estimate" : "Quotation"}
              </p>
              <p className="text-[#102A43] font-bold mt-0.5">
                {customerPricingEnabled &&
                submittedEnquiry.indicativePricePaise != null
                  ? formatInrFromPaise(submittedEnquiry.indicativePricePaise)
                  : "Personalised quotation pending"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href={submittedEnquiry.whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
            >
              <MessageSquare className="w-4 h-4" />
              Chat on WhatsApp
            </a>
            <Link
              to="/local-tours"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-sm font-bold transition-colors"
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
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-28 pb-20 space-y-8">
        <div>
          <Link
            to={`/local-tours/${pkg.slug}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#102A43] hover:text-[#071D33] hover:underline mb-3"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to {pkg.title}
          </Link>
          <h1 className="rp-heading font-bold text-2xl sm:text-4xl text-[#102A43]">
            How long would you like to travel?
          </h1>
          <p className="text-sm sm:text-base text-[#475569] mt-2 max-w-2xl">
            Choose a same-day round trip or a relaxed multi-day journey from{" "}
            {pkg.departureCity} to {pkg.destination}.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Option A — One-Day Tour */}
          <div
            className={`bg-white border rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-sm transition-all ${
              pkg.oneDaySupported === false
                ? "border-[#E2E8F0] opacity-80"
                : "border-[#E2E8F0] hover:border-[#FFC928] hover:shadow-md"
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#FFF8DD] text-[#102A43] border border-[#FFC928]/50">
                  1 Day / 0 Nights
                </span>
                {pkg.oneDaySupported === false && (
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    Multi-Day Required
                  </span>
                )}
              </div>
              <h2 className="rp-heading font-bold text-xl sm:text-2xl text-[#102A43]">
                One-Day Tour
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                Explore your favourite places and return home the same evening
                with a comfortable, well-paced sightseeing plan.
              </p>
              <ul className="space-y-2 text-sm text-[#334155] pt-1">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Same-day departure and return</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>No overnight hotel stay needed</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Comfortable sightseeing &amp; home return by evening</span>
                </li>
              </ul>
              {pkg.oneDaySupported === false && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed">
                  {pkg.oneDayDisabledReason ||
                    "A one-day trip is not practical for this route from your departure city. Please choose Multi-Day Tour."}
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid="tour-mode-one-day"
              disabled={pkg.oneDaySupported === false}
              onClick={() => {
                setActiveStep(1);
                handleSelectTourMode("one_day");
              }}
              className="w-full py-3.5 px-5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              {pkg.oneDaySupported === false
                ? "One-Day Tour Unavailable"
                : "Choose One Day"}
            </button>
          </div>

          {/* Option B — Multi-Day Tour */}
          <div className="bg-white border border-[#E2E8F0] hover:border-[#102A43]/40 hover:shadow-md rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-sm transition-all">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#F3F8FC] text-[#102A43] border border-[#E2E8F0]">
                  2 or More Days
                </span>
              </div>
              <h2 className="rp-heading font-bold text-xl sm:text-2xl text-[#102A43]">
                Multi-Day Tour
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                Cover more attractions at an unhurried pace with comfortable
                overnight stays and flexible sightseeing hours.
              </p>
              <ul className="space-y-2 text-sm text-[#334155] pt-1">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Multiple relaxed sightseeing days</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Overnight stay arranged or self-booked</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Smart route grouping to minimize driving</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              data-testid="tour-mode-multi-day"
              onClick={() => {
                setActiveStep(1);
                handleSelectTourMode("multi_day");
              }}
              className="w-full py-3.5 px-5 rounded-xl bg-[#102A43] hover:bg-[#071D33] text-white font-bold text-sm transition-colors"
            >
              Choose Multi-Day
            </button>
          </div>
        </div>

        {/* Collapsible How it works disclosure */}
        <details className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm group">
          <summary className="flex items-center justify-between cursor-pointer text-sm font-semibold text-[#102A43] list-none">
            <span>How custom tour planning works</span>
            <ChevronDown className="w-4 h-4 text-[#475569] group-open:rotate-180 transition-transform" />
          </summary>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-4 mt-4 border-t border-[#E2E8F0] text-xs text-[#475569]">
            <div>
              <p className="font-bold text-[#102A43] mb-1">1. Trip Details</p>
              <p>Pick your travel date, pickup location, and group size.</p>
            </div>
            <div>
              <p className="font-bold text-[#102A43] mb-1">2. Choose Places</p>
              <p>Select only the sightseeing spots your family wants to visit.</p>
            </div>
            <div>
              <p className="font-bold text-[#102A43] mb-1">3. Your Itinerary</p>
              <p>Review a practical day-by-day schedule with meal &amp; rest breaks.</p>
            </div>
            <div>
              <p className="font-bold text-[#102A43] mb-1">4. Free Quote</p>
              <p>Choose your vehicle preference and receive a personalised quote — no advance payment needed.</p>
            </div>
          </div>
        </details>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-28 pb-28 lg:pb-20 space-y-6">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Link
            to={`/local-tours/${pkg.slug}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#102A43] hover:underline mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to {pkg.title}
          </Link>
          <h1 className="rp-heading font-bold text-2xl sm:text-3xl text-[#102A43]">
            Customize {pkg.title}
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Plan your route in 4 simple steps. No advance payment required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 bg-white border border-[#E2E8F0] rounded-2xl px-4 py-2.5 text-xs shadow-sm">
          <span className="text-[#475569]">Tour Mode:</span>
          <strong className="text-[#102A43]">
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
            className="ml-1 px-3 py-1.5 rounded-lg bg-[#F3F8FC] hover:bg-[#FFC928] text-[#102A43] font-semibold border border-[#E2E8F0] transition-colors"
          >
            Change Tour Type
          </button>
        </div>
      </div>

      {/* Desktop 4-Step Indicator */}
      <nav
        aria-label="Tour customization steps"
        className="hidden md:grid grid-cols-4 gap-3 bg-white border border-[#E2E8F0] rounded-2xl p-2 shadow-sm"
      >
        {stepLabels.map(({ step, label }) => {
          const isCurrent = activeStep === step;
          const isDone = activeStep > step;
          return (
            <button
              key={step}
              type="button"
              onClick={() => goToStep(step)}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all ${
                isCurrent
                  ? "bg-[#102A43] text-white shadow-sm"
                  : isDone
                    ? "bg-[#FFF8DD] text-[#102A43] hover:bg-[#FFC928]/25"
                    : "text-[#475569] hover:bg-[#F3F8FC]"
              }`}
            >
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  isCurrent
                    ? "bg-[#FFC928] text-[#102A43]"
                    : isDone
                      ? "bg-[#102A43] text-white"
                      : "bg-[#E2E8F0] text-[#475569]"
                }`}
              >
                {isDone ? <Check className="w-3.5 h-3.5" /> : step}
              </span>
              <span className="text-sm font-semibold truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Compact Step Progress */}
      <div className="md:hidden bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-[#102A43]">
          <span>
            Step {activeStep} of 4 — {activeStepTitle}
          </span>
          <span className="text-[#475569]">
            {Math.round((activeStep / 4) * 100)}%
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
          <div
            className="h-full bg-[#FFC928] rounded-full transition-all duration-300"
            style={{ width: `${(activeStep / 4) * 100}%` }}
          />
        </div>
      </div>

      {/* STEP 1 — TRIP DETAILS */}
      {activeStep === 1 && (
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-8 shadow-sm space-y-6">
            <div>
              <h2
                ref={stepHeadingRef}
                tabIndex={-1}
                className="rp-heading font-bold text-xl text-[#102A43] flex items-center gap-2 focus:outline-none"
              >
                <Calendar className="w-5 h-5 text-[#102A43]" />
                1. Trip Details &amp; Travellers
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Tell us when and where we should pick you up, and who is
                travelling.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Travel Date
                </label>
                <input
                  type="date"
                  min={todayIsoLocal()}
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Preferred Pickup Time
                </label>
                <input
                  type="time"
                  value={pickupTime}
                  onChange={(e) => setPickupTime(e.target.value)}
                  className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Pickup City
                </label>
                <input
                  type="text"
                  value={pickupCity}
                  onChange={(e) => {
                    const next = e.target.value;
                    setPickupCity(next);
                    if (samePickupAndDrop) setDropCity(next);
                  }}
                  className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                />
              </div>
            </div>

            <div>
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

            <div className="bg-[#F3F8FC] border border-[#E2E8F0] rounded-2xl p-4 space-y-2">
              <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#102A43] cursor-pointer">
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
                  className="w-4 h-4 accent-[#102A43] rounded"
                />
                Same pickup and drop location
              </label>
              {samePickupAndDrop && (
                <p className="text-xs text-[#475569]">
                  Drop-off synchronized:{" "}
                  <span className="text-[#102A43] font-semibold">
                    {dropLocation || "—"} ({dropCity || "—"})
                  </span>
                </p>
              )}
            </div>

            {!samePickupAndDrop && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Drop City
                  </label>
                  <input
                    type="text"
                    value={dropCity}
                    onChange={(e) => {
                      setDropCity(e.target.value);
                      setSavedDropCity(e.target.value);
                    }}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-sm text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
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
              </div>
            )}

            {/* Travellers Counter Cards */}
            <div className="border-t border-[#E2E8F0] pt-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="rp-heading font-bold text-base text-[#102A43] flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  Travellers ({totalPax} guests)
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Adults */}
                <div className="flex items-center justify-between border border-[#E2E8F0] rounded-2xl p-3.5 bg-[#F8FAFC]">
                  <div>
                    <p className="text-sm font-semibold text-[#102A43]">Adults</p>
                    <p className="text-xs text-[#475569]">10+ years</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease adults"
                      onClick={() => setAdults((a) => Math.max(1, a - 1))}
                      className="w-8 h-8 rounded-full border border-[#CBD5E1] bg-white hover:bg-[#F3F8FC] flex items-center justify-center text-[#102A43]"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center font-bold text-sm text-[#102A43]">
                      {adults}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase adults"
                      onClick={() => setAdults((a) => Math.min(50, a + 1))}
                      className="w-8 h-8 rounded-full border border-[#CBD5E1] bg-white hover:bg-[#F3F8FC] flex items-center justify-center text-[#102A43]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Children */}
                <div className="flex items-center justify-between border border-[#E2E8F0] rounded-2xl p-3.5 bg-[#F8FAFC]">
                  <div>
                    <p className="text-sm font-semibold text-[#102A43]">
                      Children
                    </p>
                    <p className="text-xs text-[#475569]">0–9 years</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease children"
                      onClick={() => {
                        const nextCount = Math.max(0, children - 1);
                        setChildren(nextCount);
                        setChildAges((prev) => prev.slice(0, nextCount));
                      }}
                      className="w-8 h-8 rounded-full border border-[#CBD5E1] bg-white hover:bg-[#F3F8FC] flex items-center justify-center text-[#102A43]"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center font-bold text-sm text-[#102A43]">
                      {children}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase children"
                      onClick={() => {
                        const nextCount = Math.min(50, children + 1);
                        setChildren(nextCount);
                        setChildAges((prev) =>
                          nextCount > prev.length ? [...prev, 5] : prev,
                        );
                      }}
                      className="w-8 h-8 rounded-full border border-[#CBD5E1] bg-white hover:bg-[#F3F8FC] flex items-center justify-center text-[#102A43]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Senior Citizens */}
                <div className="flex items-center justify-between border border-[#E2E8F0] rounded-2xl p-3.5 bg-[#F8FAFC]">
                  <div>
                    <p className="text-sm font-semibold text-[#102A43]">
                      Senior Citizens
                    </p>
                    <p className="text-xs text-[#475569]">60+ years</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease senior citizens"
                      onClick={() =>
                        setSeniorCitizens((s) => Math.max(0, s - 1))
                      }
                      className="w-8 h-8 rounded-full border border-[#CBD5E1] bg-white hover:bg-[#F3F8FC] flex items-center justify-center text-[#102A43]"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center font-bold text-sm text-[#102A43]">
                      {seniorCitizens}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase senior citizens"
                      onClick={() =>
                        setSeniorCitizens((s) => Math.min(50, s + 1))
                      }
                      className="w-8 h-8 rounded-full border border-[#CBD5E1] bg-white hover:bg-[#F3F8FC] flex items-center justify-center text-[#102A43]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#475569]">
                Children aged 9 years or below are considered children.
                Travellers aged 10 years and above are counted as adults.
              </p>

              {children > 0 && (
                <div className="space-y-2 bg-[#F3F8FC] border border-[#E2E8F0] rounded-2xl p-4">
                  <p className="text-xs font-semibold text-[#102A43]">
                    Child Ages (0–9 years)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {childAges.map((age, idx) => (
                      <div key={idx}>
                        <label className="block text-[11px] text-[#475569] mb-1">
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
                          className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-[#102A43]"
                        />
                      </div>
                    ))}
                  </div>
                  {childAgeError && (
                    <p className="text-xs text-rose-700 font-medium">
                      {childAgeError}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Travel Pace Cards */}
            <div className="border-t border-[#E2E8F0] pt-6 space-y-3">
              <h3 className="rp-heading font-bold text-base text-[#102A43]">
                Preferred Travel Pace
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {TRAVEL_PACES.map((pace) => {
                  const active = travelPace === pace;
                  const paceDescriptions: Record<TravelPace, string> = {
                    relaxed: "Unhurried stops with extra rest breaks",
                    balanced: "Comfortable mix of sightseeing & rest",
                    fast_paced: "Cover more places with shorter stops",
                  };
                  return (
                    <button
                      key={pace}
                      type="button"
                      onClick={() => setTravelPace(pace)}
                      className={`text-left rounded-2xl border p-4 transition-all ${
                        active
                          ? "bg-[#FFF8DD] border-[#FFC928] ring-2 ring-[#FFC928]/40"
                          : "bg-white border-[#E2E8F0] hover:border-[#102A43]/40"
                      }`}
                    >
                      <p className="text-sm font-bold text-[#102A43] capitalize">
                        {pace.replace("_", " ")}
                      </p>
                      <p className="text-xs text-[#475569] mt-1">
                        {paceDescriptions[pace]}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                data-testid="step-1-continue"
                onClick={() => goToStep(2)}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm transition-colors"
              >
                Continue to Choose Places
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2 — CHOOSE PLACES */}
      {activeStep === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div
            ref={attractionSectionRef}
            className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-7 shadow-sm space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2
                  ref={stepHeadingRef}
                  tabIndex={-1}
                  className="rp-heading font-bold text-xl text-[#102A43] flex items-center gap-2 focus:outline-none"
                >
                  <Compass className="w-5 h-5 text-[#102A43]" />
                  2. Choose Sightseeing Places ({selectedIds.length} selected)
                </h2>
                <p className="text-sm text-[#475569] mt-1">
                  Tap any place to include it in your itinerary.
                </p>
              </div>
            </div>

            {selectedIds.length === 0 && (
              <div
                data-testid="empty-attraction-selection-state"
                className="bg-[#F3F8FC] border border-[#E2E8F0] rounded-2xl p-4 text-sm text-[#334155]"
              >
                Select the attractions you would like to visit. We will
                automatically plan your day-wise schedule and check timing
                comfort.
              </div>
            )}

            <AttractionSelector
              attractions={pkg.customizableAttractions}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onClearAll={() => {
                setSelectedIds([]);
                setMustVisitIds([]);
              }}
            />

            {tourMode === "one_day" && result && !isItineraryStale && (
              <div
                className={`rounded-2xl border p-4 text-xs sm:text-sm space-y-2 ${
                  oneDayOverloaded
                    ? "bg-amber-50 border-amber-200 text-amber-900"
                    : "bg-emerald-50 border-emerald-200 text-emerald-900"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">
                    {oneDayOverloaded
                      ? "Selection exceeds comfortable One-Day hours"
                      : "One-Day Tour — Comfortable Schedule"}
                  </p>
                  <span className="font-semibold">
                    {selectedIds.length} place(s) selected
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  <p>
                    Sightseeing finishes around:{" "}
                    <strong>{result.oneDaySightseeingEndTime ?? "—"}</strong>
                  </p>
                  <p>
                    Expected home arrival:{" "}
                    <strong>{result.oneDayExpectedDropoffTime ?? "—"}</strong>
                  </p>
                </div>
                {(result.infeasibilityReasons ?? []).map((reason, idx) => (
                  <p key={idx} className="text-xs">
                    • {reason}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Sticky Trip Summary (Desktop 30%) */}
          <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-24 bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-sm space-y-4">
            <h3 className="rp-heading font-bold text-lg text-[#102A43]">
              Your Trip Summary
            </h3>
            <div className="space-y-2 text-xs text-[#475569] border-b border-[#E2E8F0] pb-4">
              <div className="flex justify-between gap-2">
                <span>Date</span>
                <strong className="text-[#102A43]">{travelDate}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span>Pickup</span>
                <strong className="text-[#102A43] truncate max-w-[190px]">
                  {pickupLocation}
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span>Travellers</span>
                <strong className="text-[#102A43]">{totalPax} guests</strong>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#102A43]">
                  Selected Places ({selectedAttractionList.length})
                </span>
                {selectedAttractionList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIds([]);
                      setMustVisitIds([]);
                    }}
                    className="text-rose-700 hover:underline font-medium"
                  >
                    Clear
                  </button>
                )}
              </div>

              {selectedAttractionList.length === 0 ? (
                <p className="text-xs text-[#475569]">No places chosen yet.</p>
              ) : (
                <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {selectedAttractionList.map((attr) => (
                    <li
                      key={attr.attractionId}
                      className="flex items-center justify-between gap-2 text-xs bg-[#F3F8FC] rounded-xl px-3 py-2 text-[#102A43]"
                    >
                      <span className="truncate font-medium">{attr.name}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleSelect(attr.attractionId)}
                        className="text-[#475569] hover:text-rose-700 font-bold"
                        aria-label={`Remove ${attr.name}`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {isEvaluating && (
              <div className="flex items-center gap-2 text-xs text-[#102A43] bg-[#FFF8DD] border border-[#FFC928]/50 rounded-xl px-3 py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Checking timing &amp; route...
              </div>
            )}

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                data-testid="step-2-continue"
                disabled={selectedIds.length === 0}
                onClick={() => goToStep(3)}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                Review Your Itinerary
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="w-full py-2.5 px-4 rounded-xl bg-white border border-[#CBD5E1] text-[#102A43] text-xs font-semibold hover:bg-[#F3F8FC]"
              >
                ← Back to Trip Details
              </button>
            </div>
          </aside>

          {/* Mobile Sticky Bottom Bar */}
          <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E2E8F0] px-4 py-3 shadow-lg flex items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-bold text-[#102A43]">
                {selectedIds.length} place{selectedIds.length === 1 ? "" : "s"}{" "}
                selected
              </p>
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="text-[#475569] underline"
              >
                Back to Details
              </button>
            </div>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => goToStep(3)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-xs disabled:opacity-45"
            >
              Review Itinerary
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3 — YOUR ITINERARY */}
      {activeStep === 3 && (
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  ref={stepHeadingRef}
                  tabIndex={-1}
                  className="rp-heading font-bold text-xl text-[#102A43] flex items-center gap-2 focus:outline-none"
                >
                  <Clock className="w-5 h-5 text-[#102A43]" />
                  3. Your Day-by-Day Itinerary
                </h2>
                <p className="text-sm text-[#475569] mt-1">
                  Review your planned timings, meal breaks, and route.
                </p>
              </div>
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="text-xs font-semibold text-[#102A43] border border-[#CBD5E1] rounded-xl px-3.5 py-2 hover:bg-[#F3F8FC]"
              >
                Edit Places ({selectedIds.length})
              </button>
            </div>

            {isEvaluating && (
              <div
                role="status"
                className="flex items-center gap-2.5 bg-[#FFF8DD] border border-[#FFC928]/50 rounded-2xl px-4 py-3 text-sm text-[#102A43]"
              >
                <Loader2 className="w-4 h-4 animate-spin" />
                Building your itinerary...
              </div>
            )}

            {evalError && (
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 text-sm text-rose-900 space-y-3">
                <p className="font-bold">Could not generate itinerary</p>
                <p>{evalError}</p>
                <button
                  type="button"
                  onClick={() => setRetryCounter((c) => c + 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] text-[#102A43] font-bold text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </button>
              </div>
            )}

            {result && !evalError && (
              <>
                <CustomItineraryPreview
                  result={result}
                  preferredHotelCategory={preferredHotelCategory}
                  roomsRequested={roomsRequested}
                  onHotelCategoryChange={setPreferredHotelCategory}
                  onRoomsChange={setRoomsRequested}
                />

                {oneDayOverloaded && (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
                    <p className="font-bold text-sm text-amber-900">
                      This selection needs more than one day
                    </p>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      Switch to a Multi-Day Tour for a comfortable overnight
                      schedule, or go back and remove a few places.
                    </p>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleSelectTourMode("multi_day")}
                        className="px-4 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-xs font-bold"
                      >
                        Switch to Multi-Day Tour
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(2)}
                        className="px-4 py-2.5 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-semibold"
                      >
                        Adjust Places
                      </button>
                    </div>
                  </div>
                )}

                {result.recommendedDays > 1 && !oneDayOverloaded && (
                  <div className="bg-[#F3F8FC] border border-[#E2E8F0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-[#334155]">
                      <p className="font-bold text-[#102A43] text-sm">
                        {isDurationConfirmed
                          ? `Schedule Confirmed (${result.recommendedDays} Days / ${result.overnightNights} Nights)`
                          : `Confirm ${result.recommendedDays}-Day / ${result.overnightNights}-Night Schedule`}
                      </p>
                      <p className="mt-0.5">
                        Please confirm you are happy with this multi-day plan
                        before requesting a quote.
                      </p>
                    </div>
                    {!isDurationConfirmed ? (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmation({
                            confirmedFingerprint: result.itineraryFingerprint,
                            confirmedDays: result.recommendedDays,
                            confirmedNights: result.overnightNights,
                            confirmedAt: new Date().toISOString(),
                          })
                        }
                        className="px-4 py-2.5 rounded-xl bg-[#102A43] hover:bg-[#071D33] text-white text-xs font-bold shrink-0"
                      >
                        Confirm Schedule
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        Confirmed
                      </span>
                    )}
                  </div>
                )}
              </>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="px-5 py-3 rounded-xl bg-white border border-[#CBD5E1] text-[#102A43] text-sm font-semibold hover:bg-[#F3F8FC]"
              >
                ← Back to Places
              </button>
              <button
                type="button"
                data-testid="step-3-continue"
                disabled={!canProceedToStep4}
                onClick={() => goToStep(4)}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                Continue to Vehicle &amp; Enquiry
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4 — VEHICLE & ENQUIRY */}
      {activeStep === 4 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Vehicle, Accommodation, Add-ons */}
          <div className="lg:col-span-7 space-y-6">
            {/* Vehicle Selection */}
            <section className="bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-7 shadow-sm space-y-4">
              <h2
                ref={stepHeadingRef}
                tabIndex={-1}
                className="rp-heading font-bold text-xl text-[#102A43] flex items-center gap-2 focus:outline-none"
              >
                <Car className="w-5 h-5 text-[#102A43]" />
                4. Choose Your Vehicle
              </h2>
              {pkg.vehicles.length === 0 ? (
                <p className="text-sm text-[#475569]">
                  Our team will recommend a comfortable vehicle in your
                  personalised quotation.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {pkg.vehicles.map((v) => {
                    const fits = totalPax <= v.passengerCapacity;
                    const active = effectiveVehicleId === v.vehicleId;
                    return (
                      <button
                        key={v.vehicleId}
                        type="button"
                        disabled={!fits}
                        onClick={() => setSelectedVehicleId(v.vehicleId)}
                        className={`text-left rounded-2xl border p-4 transition-all flex gap-3.5 ${
                          active
                            ? "bg-[#FFF8DD] border-[#FFC928] ring-2 ring-[#FFC928]/40"
                            : fits
                              ? "bg-white border-[#E2E8F0] hover:border-[#102A43]/40"
                              : "bg-[#F8FAFC] border-[#E2E8F0] opacity-50 cursor-not-allowed"
                        }`}
                      >
                        <div className="w-20 h-16 rounded-xl overflow-hidden bg-[#F3F8FC] shrink-0 border border-[#E2E8F0]">
                          <SafeTourImage
                            src={v.image}
                            alt={v.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="space-y-1 text-xs">
                          <p className="font-bold text-sm text-[#102A43]">
                            {v.name}
                          </p>
                          <p className="text-[#475569]">
                            {v.category} • Up to {v.passengerCapacity} guests •{" "}
                            {v.luggageCapacity} bags
                          </p>
                          <p className="font-semibold text-[#102A43]">
                            {customerPricingEnabled
                              ? formatInrFromPaise(v.basePricePaise)
                              : "Price on request"}
                          </p>
                          {!fits && (
                            <p className="text-[11px] text-rose-700 font-medium">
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

            {/* Conditional Accommodation Arrangement */}
            {result && result.overnightNights > 0 && (
              <section className="bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-7 shadow-sm space-y-4">
                <h3 className="rp-heading font-bold text-lg text-[#102A43] flex items-center gap-2">
                  <Hotel className="w-5 h-5 text-[#102A43]" />
                  Accommodation Preference ({result.overnightNights} Night(s))
                </h3>
                <div className="flex flex-wrap gap-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setAccommodationArrangement("agency_arranged")}
                    className={`px-4 py-2.5 rounded-xl font-semibold border transition-colors ${
                      accommodationArrangement === "agency_arranged"
                        ? "bg-[#FFC928] text-[#102A43] border-[#FFC928]"
                        : "bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F3F8FC]"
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
                    className={`px-4 py-2.5 rounded-xl font-semibold border transition-colors ${
                      accommodationArrangement === "customer_arranged"
                        ? "bg-[#FFC928] text-[#102A43] border-[#FFC928]"
                        : "bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F3F8FC]"
                    }`}
                  >
                    I Will Arrange My Own Stay
                  </button>
                </div>

                {accommodationArrangement === "agency_arranged" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {pkg.customizableHotels.length > 0 && (
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-[#334155] mb-1">
                          Preferred Hotel (Optional)
                        </label>
                        <select
                          value={preferredHotelId ?? ""}
                          onChange={(e) =>
                            setPreferredHotelId(
                              e.target.value ? Number(e.target.value) : null,
                            )
                          }
                          className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2.5 text-[#102A43]"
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
                      <label className="block font-semibold text-[#334155] mb-1">
                        Preferred Category
                      </label>
                      <select
                        value={preferredHotelCategory}
                        onChange={(e) =>
                          setPreferredHotelCategory(e.target.value)
                        }
                        className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2.5 text-[#102A43]"
                      >
                        <option value="3-Star Hotel">3-Star Hotel</option>
                        <option value="4-Star Hotel">4-Star Hotel</option>
                        <option value="5-Star / Luxury Resort">
                          5-Star / Luxury Resort
                        </option>
                        <option value="Budget Hotel">Budget Hotel</option>
                        <option value="Homestay / Villa">
                          Homestay / Villa
                        </option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-semibold text-[#334155] mb-1">
                          Rooms
                        </label>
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
                          className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2.5 text-[#102A43]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#334155] mb-1">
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
                          className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2.5 text-[#102A43]"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs">
                    <label className="block font-semibold text-[#334155] mb-1">
                      Your Hotel Area / Zone (for transfer planning)
                    </label>
                    <input
                      type="text"
                      value={preferredHotelZone}
                      onChange={(e) => setPreferredHotelZone(e.target.value)}
                      placeholder="e.g. Colaba, Bandra, Central Pune"
                      className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2.5 text-[#102A43]"
                    />
                  </div>
                )}
              </section>
            )}

            {/* Optional Add-ons */}
            {pkg.addons.length > 0 && (
              <section className="bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-7 shadow-sm space-y-3">
                <h3 className="rp-heading font-bold text-lg text-[#102A43] flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#102A43]" />
                  Optional Add-ons
                </h3>
                <div className="space-y-2 text-xs">
                  {pkg.addons.map((addon) => {
                    const checked = selectedAddonIds.includes(addon.id);
                    return (
                      <label
                        key={addon.id}
                        className="flex items-center justify-between gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-2.5 cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 text-[#102A43] font-medium">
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
                            className="accent-[#102A43]"
                          />
                          {addon.name}
                        </span>
                        {customerPricingEnabled && (
                          <span className="text-[#102A43] font-semibold">
                            {formatInrFromPaise(addon.pricePaise)}{" "}
                            {addon.pricingType === "per_person"
                              ? "/ person"
                              : ""}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </section>
            )}

            <button
              type="button"
              onClick={() => goToStep(3)}
              className="px-5 py-3 rounded-xl bg-white border border-[#CBD5E1] text-[#102A43] text-sm font-semibold hover:bg-[#F3F8FC]"
            >
              ← Back to Itinerary
            </button>
          </div>

          {/* Right Column: Summary + Enquiry Form */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
            <details className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm group">
              <summary className="flex items-center justify-between cursor-pointer text-sm font-bold text-[#102A43] list-none">
                <span>Trip Summary ({selectedIds.length} places)</span>
                <ChevronDown className="w-4 h-4 text-[#475569] group-open:rotate-180 transition-transform" />
              </summary>
              <div className="mt-3 pt-3 border-t border-[#E2E8F0] space-y-2 text-xs text-[#475569]">
                <p>
                  <strong className="text-[#102A43]">Date:</strong> {travelDate}{" "}
                  at {pickupTime}
                </p>
                <p>
                  <strong className="text-[#102A43]">Pickup:</strong>{" "}
                  {pickupLocation} ({pickupCity})
                </p>
                <p>
                  <strong className="text-[#102A43]">Travellers:</strong>{" "}
                  {totalPax} guest(s)
                </p>
                <p>
                  <strong className="text-[#102A43]">Vehicle:</strong>{" "}
                  {selectedVehicleObj?.name ?? "Team recommendation"}
                </p>
              </div>
            </details>

            {customerPricingEnabled && pricingResult && !isItineraryStale && (
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-[#102A43]">
                    Indicative Price Breakdown
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF8DD] text-[#102A43] border border-[#FFC928]/50">
                    {pricingResult.pricingCompletenessStatus.replace("_", " ")}
                  </span>
                </div>
                <p className="text-[#475569]">
                  {pricingResult.statusBannerMessage}
                </p>
                <div className="space-y-1.5 border-t border-[#E2E8F0] pt-2.5">
                  {pricingResult.lineItems.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-[#475569]">{item.label}</span>
                      <span className="text-[#102A43] font-semibold">
                        {item.amountPaise != null
                          ? formatInrFromPaise(item.amountPaise)
                          : "Pending"}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-[#E2E8F0] pt-2.5 flex items-center justify-between text-sm font-bold text-[#102A43]">
                  <span>
                    {pricingResult.completeIndicativeTotalPaise != null
                      ? "Indicative Total"
                      : "Known Subtotal"}
                  </span>
                  <span>
                    {formatInrFromPaise(
                      pricingResult.completeIndicativeTotalPaise ??
                        pricingResult.knownSubtotalPaise,
                    )}
                  </span>
                </div>
              </div>
            )}

            {!customerPricingEnabled && result && !isItineraryStale && (
              <div className="bg-[#FFF8DD] border border-[#FFC928]/60 rounded-2xl p-5 space-y-2 text-xs text-[#102A43]">
                <h3 className="font-bold text-sm">Personalised Quotation</h3>
                <p className="text-[#334155] leading-relaxed">
                  Our travel experts will review your customized itinerary,
                  vehicle preference, and stay requirements to prepare a tailored
                  quotation.
                </p>
              </div>
            )}

            {customerPricingEnabled && pricingError && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
                {pricingError}
              </p>
            )}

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
                  className="bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-6 shadow-sm space-y-3.5 text-sm"
                >
                  <h3 className="rp-heading font-bold text-[#102A43] text-base">
                    Request Final Quotation
                  </h3>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full Name *"
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                  />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Phone / WhatsApp Number *"
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                  />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email Address (Optional)"
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                  />
                  <textarea
                    rows={2}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Special requests (Optional)"
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                  />

                  {!isDurationConfirmed && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                      Please confirm your {result.recommendedDays}-day schedule
                      in Step 3 before submitting.
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={
                      !canSubmitStandardEnquiry || submitCustomMutation.isPending
                    }
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm disabled:opacity-50 transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    {submitCustomMutation.isPending
                      ? "Submitting Enquiry..."
                      : "Get My Personalised Quote"}
                  </button>
                  <p className="text-xs text-[#475569] flex items-center justify-center gap-1.5 text-center pt-1">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    No advance payment required. Free quotation &amp; support.
                  </p>
                </form>
              )}
          </div>
        </div>
      )}

      {/* One-Day Conversion Modal */}
      {showInfeasibilityPopup && result && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="infeasible-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/60 backdrop-blur-sm p-4"
        >
          <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-7 space-y-4 shadow-2xl">
            <h3
              id="infeasible-modal-title"
              className="rp-heading font-bold text-xl text-[#102A43]"
            >
              A Little More Time to Explore?
            </h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Your selected places need more time than a single day allows for
              comfortable travel, sightseeing, meals, and returning home by
              evening.
            </p>
            {(result.oneDayExpectedDropoffTime ||
              result.oneDaySightseeingEndTime ||
              (result.infeasibilityReasons?.length ?? 0) > 0) && (
              <div className="bg-[#F3F8FC] border border-[#E2E8F0] rounded-2xl p-4 space-y-1.5 text-xs text-[#334155]">
                <p>
                  Selected places:{" "}
                  <strong className="text-[#102A43]">
                    {selectedIds.length}
                  </strong>
                </p>
                {result.oneDaySightseeingEndTime && (
                  <p>
                    Estimated sightseeing completion:{" "}
                    <strong className="text-[#102A43]">
                      {result.oneDaySightseeingEndTime}
                    </strong>
                  </p>
                )}
                {result.oneDayExpectedDropoffTime && (
                  <p>
                    Estimated home return:{" "}
                    <strong className="text-[#102A43]">
                      {result.oneDayExpectedDropoffTime}
                    </strong>{" "}
                    (Recommended by{" "}
                    <strong className="text-[#102A43]">
                      {result.oneDayLatestDropoffDeadline ?? "20:00"}
                    </strong>
                    )
                  </p>
                )}
                {(result.infeasibilityReasons ?? []).map((r, i) => (
                  <p key={i}>• {r}</p>
                ))}
              </div>
            )}
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleSelectTourMode("multi_day")}
                className="w-full px-4 py-3 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-sm font-bold transition-colors"
              >
                Convert to Multi-Day Tour
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowInfeasibilityPopup(false);
                  goToStep(2);
                }}
                className="w-full px-4 py-3 rounded-xl bg-white border border-[#CBD5E1] text-[#102A43] text-sm font-semibold hover:bg-[#F3F8FC]"
              >
                Review Selected Places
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
                    className="w-full px-4 py-2 rounded-xl text-[#475569] text-xs font-medium hover:text-[#102A43]"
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
