import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import {
  ACCOMMODATION_PREFERENCES,
  BUDGET_RANGES,
  BUDGET_TYPES,
  COUNTRY_CODES,
  DIETARY_PREFERENCES,
  POPULAR_INDIAN_DESTINATIONS,
  SPECIAL_OCCASIONS,
  TRANSPORTATION_PREFERENCES,
  TRAVEL_EXPERIENCES,
  TRIP_DURATIONS,
  TRIP_ENQUIRY_STEPS,
  TRIP_TYPES,
  computeDestinationSummary,
  computeTravelDatesSummary,
  calculateTripDurationFromDates,
  createInitialTripEnquiryValues,
  generateEnquiryIdempotencyKey,
  getTodayIsoDate,
  sanitizeText,
  validateTripEnquiryStep,
  type StepFieldErrors,
  type TripEnquiryFormValues,
} from "../../contracts/trip-enquiry";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Compass,
  Hotel,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Send,
  Sparkles,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";

const CHILD_AGE_OPTIONS = [
  "Under 1 yr",
  ...Array.from({ length: 17 }, (_, i) => `${i + 1} ${i === 0 ? "yr" : "yrs"}`),
];

function toggleMultiItem(list: string[], item: string): string[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function TripPlanningEnquiryForm() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [values, setValues] = useState<TripEnquiryFormValues>(
    createInitialTripEnquiryValues,
  );
  const [customDestinationInput, setCustomDestinationInput] = useState("");
  const [errors, setErrors] = useState<StepFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedEnquiryId, setSubmittedEnquiryId] = useState<number | null>(
    null,
  );
  const [todayIso] = useState<string>(() => getTodayIsoDate());
  const [idempotencyKey] = useState<string>(() =>
    generateEnquiryIdempotencyKey(),
  );

  const createLeadMutation = trpc.lead.create.useMutation({
    onSuccess: (data) => {
      setSubmitError(null);
      setSubmittedEnquiryId(data.id);
    },
    onError: (err) => {
      setSubmitError(
        err.message ||
          "We could not submit your enquiry right now. Please try again.",
      );
    },
  });

  function clearError(field: keyof StepFieldErrors) {
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function updateField<K extends keyof TripEnquiryFormValues>(
    field: K,
    value: TripEnquiryFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [field]: value }));
    clearError(field as keyof StepFieldErrors);
  }

  function adjustTravellerCount(
    field: "adults" | "children" | "seniorCitizens",
    delta: number,
  ) {
    setValues((prev) => {
      const nextCount = Math.max(0, Math.min(50, prev[field] + delta));
      if (field === "children") {
        const nextAges = Array.from(
          { length: nextCount },
          (_, idx) => prev.childrenAges[idx] ?? "",
        );
        return { ...prev, children: nextCount, childrenAges: nextAges };
      }
      return { ...prev, [field]: nextCount };
    });
    clearError("travellers");
    if (field === "children") {
      clearError("childrenAges");
    }
  }

  function updateChildAge(index: number, age: string) {
    setValues((prev) => {
      const nextAges = Array.from(
        { length: prev.children },
        (_, idx) => prev.childrenAges[idx] ?? "",
      );
      nextAges[index] = age;
      return { ...prev, childrenAges: nextAges };
    });
    clearError("childrenAges");
  }

  function addCustomDestination() {
    const clean = sanitizeText(customDestinationInput);
    if (!clean) return;
    setValues((prev) => {
      if (
        prev.destinations.some((d) => d.toLowerCase() === clean.toLowerCase())
      ) {
        return prev;
      }
      return { ...prev, destinations: [...prev.destinations, clean] };
    });
    setCustomDestinationInput("");
    clearError("destinations");
  }

  function handleCustomDestinationKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      addCustomDestination();
    }
  }

  function toggleTransportPreference(item: string) {
    const suggestOption = "Not Decided — Suggest the Best Option";
    setValues((prev) => {
      if (item === suggestOption) {
        const already = prev.transportationPreferences.includes(suggestOption);
        return {
          ...prev,
          transportationPreferences: already ? [] : [suggestOption],
        };
      }
      const withoutSuggest = prev.transportationPreferences.filter(
        (t) => t !== suggestOption,
      );
      return {
        ...prev,
        transportationPreferences: toggleMultiItem(withoutSuggest, item),
      };
    });
    clearError("transportationPreferences");
  }

  function handleNext() {
    const stepErrors = validateTripEnquiryStep(step, values, todayIso);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    setErrors({});
    if (step < 4) {
      setStep((s) => (s + 1) as 1 | 2 | 3 | 4);
    }
  }

  function handleBack() {
    setErrors({});
    if (step > 1) {
      setStep((s) => (s - 1) as 1 | 2 | 3 | 4);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const s1 = validateTripEnquiryStep(1, values, todayIso);
    if (Object.keys(s1).length > 0) {
      setErrors(s1);
      setStep(1);
      return;
    }
    const s2 = validateTripEnquiryStep(2, values, todayIso);
    if (Object.keys(s2).length > 0) {
      setErrors(s2);
      setStep(2);
      return;
    }
    const s3 = validateTripEnquiryStep(3, values, todayIso);
    if (Object.keys(s3).length > 0) {
      setErrors(s3);
      setStep(3);
      return;
    }
    const s4 = validateTripEnquiryStep(4, values, todayIso);
    if (Object.keys(s4).length > 0) {
      setErrors(s4);
      setStep(4);
      return;
    }

    const cleanDestinations = values.destinations
      .map((d) => sanitizeText(d))
      .filter(Boolean);
    const destinationSummary = computeDestinationSummary(
      cleanDestinations,
      values.openToSuggestions,
    );
    const calculatedDuration = calculateTripDurationFromDates(
      values.departureDate || null,
      values.returnDate || null,
    );
    const effectiveTripDuration =
      calculatedDuration ||
      (values.flexibleDates ? sanitizeText(values.tripDuration) || null : null);

    const travelDatesSummary = computeTravelDatesSummary({
      departureDate: values.departureDate || null,
      returnDate: values.returnDate || null,
      flexibleDates: values.flexibleDates,
      tripDuration: effectiveTripDuration,
    });

    const parsedRooms =
      values.accommodationPreference !== "No Accommodation Required" &&
      values.roomsRequired.trim() !== ""
        ? Number(values.roomsRequired)
        : null;

    createLeadMutation.mutate({
      enquirySource: "trip_planner",
      idempotencyKey,
      name: sanitizeText(values.name),
      email: sanitizeText(values.email),
      countryCode: values.countryCode,
      phone: sanitizeText(values.phone),
      departureCity: sanitizeText(values.departureCity),
      destination: destinationSummary,
      destinations: cleanDestinations,
      openToSuggestions: values.openToSuggestions,
      departureDate: values.departureDate || null,
      returnDate: values.returnDate || null,
      flexibleDates: values.flexibleDates,
      tripDuration: effectiveTripDuration ?? undefined,
      travelDates: travelDatesSummary,
      adults: values.adults,
      children: values.children,
      childrenAges:
        values.children > 0
          ? values.childrenAges.slice(0, values.children)
          : [],
      seniorCitizens: values.seniorCitizens,
      tripType: values.tripType,
      customTripType:
        values.tripType === "Other"
          ? sanitizeText(values.customTripType)
          : undefined,
      budget: values.budget,
      budgetType: values.budgetType,
      transportationPreferences: values.transportationPreferences,
      accommodationPreference: values.accommodationPreference,
      roomsRequired: parsedRooms,
      travelExperiences: values.travelExperiences,
      mustVisitPlaces: values.mustVisitPlaces.trim() || undefined,
      dietaryPreference: values.dietaryPreference,
      specialOccasion: values.specialOccasion,
      specialOccasionDetails:
        values.specialOccasion !== "None"
          ? values.specialOccasionDetails.trim() || undefined
          : undefined,
      accessibilityRequirements:
        values.accessibilityRequirements.trim() || undefined,
      specialRequirements: values.specialRequirements.trim() || undefined,
    });
  }

  if (submittedEnquiryId !== null) {
    return (
      <div className="bg-white border border-emerald-200 rounded-3xl p-8 md:p-12 shadow-2xl text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-700">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <div className="space-y-3 max-w-xl mx-auto">
          <span className="inline-block px-3 py-1 rounded-full bg-[#FFF8DD] text-[#102A43] border border-[#FFC928]/50 text-xs font-semibold uppercase tracking-widest">
            Enquiry Reference #{submittedEnquiryId}
          </span>
          <h2 className="rp-heading text-2xl md:text-3xl font-bold text-[#102A43]">
            Thank You for Reaching Out!
          </h2>
          <p className="text-[#475569] leading-relaxed">
            Our travel team has received your enquiry and will contact you
            shortly.
          </p>
        </div>

        <div className="bg-[#F3F8FC] border border-[#E2E8F0] rounded-2xl p-5 max-w-lg mx-auto text-left text-sm space-y-2">
          <div className="flex justify-between gap-4">
            <span className="text-[#475569]">Starting City</span>
            <span className="text-[#102A43] font-medium">
              {values.departureCity}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#475569]">Destination(s)</span>
            <span className="text-[#102A43] font-medium text-right">
              {computeDestinationSummary(
                values.destinations,
                values.openToSuggestions,
              )}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#475569]">Travellers</span>
            <span className="text-[#102A43] font-medium">
              {values.adults} Adults
              {values.children > 0 ? `, ${values.children} Children` : ""}
              {values.seniorCitizens > 0
                ? `, ${values.seniorCitizens} Seniors`
                : ""}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#475569]">Budget</span>
            <span className="text-[#102A43] font-semibold">
              {values.budget} ({values.budgetType})
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 justify-center pt-2">
          <Link to="/">
            <Button
              type="button"
              variant="outline"
              className="bg-white border-[#CBD5E1] text-[#102A43] hover:bg-[#F3F8FC]"
            >
              Return Home
            </Button>
          </Link>
          <Link to="/local-tours">
            <Button className="bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold">
              Explore Local Tours
            </Button>
          </Link>
          <Link to="/packages">
            <Button
              type="button"
              variant="outline"
              className="bg-white border-[#CBD5E1] text-[#102A43] hover:bg-[#F3F8FC]"
            >
              Explore Holiday Packages
            </Button>
          </Link>
          <a
            href={`https://wa.me/917709805086?text=${encodeURIComponent(
              `Hi Royal Pravas, I just submitted Trip Enquiry #${submittedEnquiryId} for ${computeDestinationSummary(
                values.destinations,
                values.openToSuggestions,
              )}.`,
            )}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button
              type="button"
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              Contact on WhatsApp
            </Button>
          </a>
        </div>
      </div>
    );
  }

  const progressPercent = (step / TRIP_ENQUIRY_STEPS.length) * 100;
  const totalTravellers =
    values.adults + values.children + values.seniorCitizens;

  const destinationSummary = computeDestinationSummary(
    values.destinations,
    values.openToSuggestions,
  );

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 lg:p-10 shadow-2xl space-y-8"
    >
      {/* Progress Header */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-[#102A43]">
              Step {step} of {TRIP_ENQUIRY_STEPS.length}
            </span>
            <h2 className="text-2xl font-bold text-[#102A43] mt-0.5">
              {TRIP_ENQUIRY_STEPS[step - 1]?.title}
            </h2>
          </div>
          <span className="text-xs text-[#475569] font-medium">
            {Math.round(progressPercent)}% Completed
          </span>
        </div>

        <div className="h-2 w-full bg-white rounded-full overflow-hidden border border-white/5">
          <div
            className="h-full bg-[#FFC928] transition-all duration-300 rounded-full"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="grid grid-cols-4 gap-2 pt-1">
          {TRIP_ENQUIRY_STEPS.map((item) => {
            const isCompleted = step > item.id;
            const isCurrent = step === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.id > step}
                onClick={() => {
                  if (item.id < step) {
                    setErrors({});
                    setStep(item.id as 1 | 2 | 3 | 4);
                  }
                }}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left text-xs font-medium transition-all ${
                  isCurrent
                    ? "bg-[#FFF8DD] border-[#FFD60A] text-[#102A43]"
                    : isCompleted
                      ? "bg-emerald-500/10 border-emerald-200 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                      : "bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B] cursor-not-allowed"
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold ${
                    isCurrent
                      ? "bg-[#FFC928] text-[#102A43]"
                      : isCompleted
                        ? "bg-emerald-400 text-[#102A43]"
                        : "bg-[#E2E8F0] text-[#475569]"
                  }`}
                >
                  {isCompleted ? <Check className="w-3 h-3" /> : item.id}
                </span>
                <span className="truncate hidden sm:inline">
                  {item.shortTitle}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1: CONTACT INFORMATION */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-white border border-[#E2E8F0]">
            <User className="w-5 h-5 text-[#102A43] shrink-0 mt-0.5" />
            <p className="text-sm text-[#475569]">
              Share your contact details so our travel specialists can send your
              custom itinerary and quotation via WhatsApp, call, or email.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label
                htmlFor="enquiry-name"
                className="block text-sm font-medium text-[#334155] mb-1.5"
              >
                Full Name <span className="text-[#102A43]">*</span>
              </label>
              <input
                id="enquiry-name"
                type="text"
                value={values.name}
                onChange={(e) => updateField("name", e.target.value)}
                placeholder="e.g. Aarav Deshmukh"
                className={`w-full bg-white border ${
                  errors.name ? "border-red-400" : "border-[#CBD5E1]"
                } rounded-xl px-4 py-3 text-[#102A43] placeholder-gray-500 focus:outline-none focus:border-[#102A43] transition-colors`}
              />
              {errors.name && (
                <p className="text-xs text-rose-700 mt-1.5">{errors.name}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="enquiry-email"
                className="block text-sm font-medium text-[#334155] mb-1.5"
              >
                Email Address <span className="text-[#102A43]">*</span>
              </label>
              <input
                id="enquiry-email"
                type="email"
                value={values.email}
                onChange={(e) => updateField("email", e.target.value)}
                placeholder="e.g. aarav@example.com"
                className={`w-full bg-white border ${
                  errors.email ? "border-red-400" : "border-[#CBD5E1]"
                } rounded-xl px-4 py-3 text-[#102A43] placeholder-gray-500 focus:outline-none focus:border-[#102A43] transition-colors`}
              />
              {errors.email && (
                <p className="text-xs text-rose-700 mt-1.5">{errors.email}</p>
              )}
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="enquiry-phone"
                className="block text-sm font-medium text-[#334155] mb-1.5"
              >
                Phone / WhatsApp Number <span className="text-[#102A43]">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <select
                    aria-label="Country Code"
                    value={values.countryCode}
                    onChange={(e) => updateField("countryCode", e.target.value)}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-3 text-[#102A43] focus:outline-none focus:border-[#102A43] transition-colors"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-8">
                  <input
                    id="enquiry-phone"
                    type="tel"
                    value={values.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    placeholder="e.g. 98765 43210"
                    className={`w-full bg-white border ${
                      errors.phone ? "border-red-400" : "border-[#CBD5E1]"
                    } rounded-xl px-4 py-3 text-[#102A43] placeholder-gray-500 focus:outline-none focus:border-[#102A43] transition-colors`}
                  />
                </div>
              </div>
              {errors.phone && (
                <p className="text-xs text-rose-700 mt-1.5">{errors.phone}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: TRIP DETAILS */}
      {step === 2 && (
        <div className="space-y-7">
          {/* Starting Location */}
          <div>
            <label
              htmlFor="enquiry-departure-city"
              className="block text-sm font-medium text-[#334155] mb-1.5"
            >
              Starting Location (City) <span className="text-[#102A43]">*</span>
            </label>
            <input
              id="enquiry-departure-city"
              type="text"
              value={values.departureCity}
              onChange={(e) => updateField("departureCity", e.target.value)}
              placeholder="e.g. Pune, Mumbai, Bengaluru"
              className={`w-full bg-white border ${
                errors.departureCity ? "border-red-400" : "border-[#CBD5E1]"
              } rounded-xl px-4 py-3 text-[#102A43] placeholder-gray-500 focus:outline-none focus:border-[#102A43] transition-colors`}
            />
            {errors.departureCity && (
              <p className="text-xs text-rose-700 mt-1.5">
                {errors.departureCity}
              </p>
            )}
          </div>

          {/* Preferred Destinations */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-medium text-[#334155]">
                Preferred Destinations{" "}
                {!values.openToSuggestions && (
                  <span className="text-[#102A43]">*</span>
                )}
              </label>
              <span className="text-xs text-[#475569]">
                Select one or more, or add your own
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {POPULAR_INDIAN_DESTINATIONS.map((dest) => {
                const selected = values.destinations.includes(dest);
                return (
                  <button
                    key={dest}
                    type="button"
                    onClick={() =>
                      updateField(
                        "destinations",
                        toggleMultiItem(values.destinations, dest),
                      )
                    }
                    className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition-all flex items-center gap-1.5 ${
                      selected
                        ? "bg-[#FFC928] text-[#102A43] border-[#FFD60A] font-semibold"
                        : "bg-white text-[#334155] border-[#CBD5E1] hover:border-[#FFD60A]/60"
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                    {dest}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                value={customDestinationInput}
                onChange={(e) => setCustomDestinationInput(e.target.value)}
                onKeyDown={handleCustomDestinationKeyDown}
                placeholder="Add another destination (e.g. Hampi, Spiti Valley, Dubai)..."
                className="flex-1 bg-white border border-[#CBD5E1] rounded-xl px-4 py-2.5 text-sm text-[#102A43] placeholder-gray-500 focus:outline-none focus:border-[#102A43]"
              />
              <Button
                type="button"
                variant="outline"
                onClick={addCustomDestination}
                className="bg-transparent border-[#FFC928] text-[#102A43] hover:bg-[#FFF8DD] hover:text-[#102A43]"
              >
                <Plus className="w-4 h-4 mr-1" /> Add Destination
              </Button>
            </div>

            {values.destinations.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {values.destinations.map((dest) => (
                  <span
                    key={dest}
                    className="inline-flex items-center gap-1.5 bg-[#FFF8DD] text-[#102A43] border border-[#FFC928]/50 border border-[#FFC928] rounded-full px-3 py-1 text-xs font-medium"
                  >
                    <MapPin className="w-3 h-3" />
                    {dest}
                    <button
                      type="button"
                      aria-label={`Remove ${dest}`}
                      onClick={() =>
                        updateField(
                          "destinations",
                          values.destinations.filter((d) => d !== dest),
                        )
                      }
                      className="hover:text-[#102A43]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <label className="flex items-center gap-3 p-3.5 rounded-xl bg-[#F3F8FC] border border-[#E2E8F0] cursor-pointer hover:border-[#FFC928] transition-colors">
              <input
                type="checkbox"
                checked={values.openToSuggestions}
                onChange={(e) => {
                  updateField("openToSuggestions", e.target.checked);
                  clearError("destinations");
                }}
                className="w-4 h-4 accent-[#FFD60A] rounded"
              />
              <span className="text-sm text-[#334155] flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#102A43]" />
                I&apos;m open to destination suggestions from Royal Pravas
              </span>
            </label>

            {errors.destinations && (
              <p className="text-xs text-rose-700">{errors.destinations}</p>
            )}
          </div>

          {/* Travel Dates & Flexible Toggle */}
          <div className="space-y-4 p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#102A43]" />
                <span className="text-sm font-medium text-[#102A43]">
                  Travel Dates
                </span>
              </div>

              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={values.flexibleDates}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    updateField("flexibleDates", checked);
                    if (checked) {
                      clearError("departureDate");
                      clearError("returnDate");
                    }
                  }}
                  className="w-4 h-4 accent-[#FFD60A] rounded"
                />
                <span className="text-xs sm:text-sm text-[#334155] font-medium">
                  Flexible Dates (exact dates optional)
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="enquiry-departure-date"
                  className="block text-xs font-medium text-[#475569] mb-1.5"
                >
                  Departure Date{" "}
                  {values.flexibleDates ? (
                    <span className="text-[#475569]">(Optional)</span>
                  ) : (
                    <span className="text-[#102A43]">*</span>
                  )}
                </label>
                <input
                  id="enquiry-departure-date"
                  type="date"
                  min={todayIso}
                  value={values.departureDate}
                  onChange={(e) => updateField("departureDate", e.target.value)}
                  className={`w-full bg-[#041537] border ${
                    errors.departureDate ? "border-red-400" : "border-[#CBD5E1]"
                  } rounded-xl px-4 py-2.5 text-[#102A43] focus:outline-none focus:border-[#102A43]`}
                />
                {errors.departureDate && (
                  <p className="text-xs text-rose-700 mt-1">
                    {errors.departureDate}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="enquiry-return-date"
                  className="block text-xs font-medium text-[#475569] mb-1.5"
                >
                  Return Date{" "}
                  {values.flexibleDates ? (
                    <span className="text-[#475569]">(Optional)</span>
                  ) : (
                    <span className="text-[#102A43]">*</span>
                  )}
                </label>
                <input
                  id="enquiry-return-date"
                  type="date"
                  min={values.departureDate || todayIso}
                  value={values.returnDate}
                  onChange={(e) => updateField("returnDate", e.target.value)}
                  className={`w-full bg-[#041537] border ${
                    errors.returnDate ? "border-red-400" : "border-[#CBD5E1]"
                  } rounded-xl px-4 py-2.5 text-[#102A43] focus:outline-none focus:border-[#102A43]`}
                />
                {errors.returnDate && (
                  <p className="text-xs text-rose-700 mt-1">
                    {errors.returnDate}
                  </p>
                )}
              </div>
            </div>
            {(() => {
              const calculatedDuration = calculateTripDurationFromDates(
                values.departureDate || null,
                values.returnDate || null,
              );
              return calculatedDuration ? (
                <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white border border-emerald-200">
                  <span className="text-xs font-medium text-[#475569]">
                    Calculated Trip Duration
                  </span>
                  <span
                    data-testid="calculated-trip-duration"
                    className="text-sm font-bold text-[#102A43]"
                  >
                    {calculatedDuration}
                  </span>
                </div>
              ) : null;
            })()}
          </div>

          {/* Approximate Trip Duration (only shown when Flexible Dates is enabled and no exact date range is selected) */}
          {values.flexibleDates &&
            !calculateTripDurationFromDates(
              values.departureDate || null,
              values.returnDate || null,
            ) && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-sm font-medium text-[#334155]">
                    Approximate Trip Duration{" "}
                    <span className="text-xs font-normal text-[#475569]">
                      (Optional)
                    </span>
                  </label>
                  <span className="text-xs text-[#475569]">
                    Leave unselected if undecided
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {TRIP_DURATIONS.map((duration) => {
                    const selected = values.tripDuration === duration;
                    return (
                      <button
                        key={duration}
                        type="button"
                        onClick={() =>
                          updateField(
                            "tripDuration",
                            selected ? "" : duration,
                          )
                        }
                        className={`px-3.5 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                          selected
                            ? "bg-[#FFC928] text-[#102A43] border-[#FFD60A] font-semibold"
                            : "bg-white text-[#334155] border-[#CBD5E1] hover:border-[#FFD60A]/60"
                        }`}
                      >
                        {duration}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

          {/* Travellers */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-[#334155] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#102A43]" />
                Travellers <span className="text-[#102A43]">*</span>
              </label>
              <span className="text-xs text-[#475569]">
                Total: {totalTravellers}{" "}
                {totalTravellers === 1 ? "person" : "people"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  key: "adults" as const,
                  label: "Adults",
                  hint: "18+ years",
                  count: values.adults,
                },
                {
                  key: "children" as const,
                  label: "Children",
                  hint: "Under 18",
                  count: values.children,
                },
                {
                  key: "seniorCitizens" as const,
                  label: "Senior Citizens",
                  hint: "60+ years",
                  count: values.seniorCitizens,
                },
              ].map((item) => (
                <div
                  key={item.key}
                  className="bg-white border border-[#CBD5E1] rounded-2xl p-4 flex items-center justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#102A43]">
                      {item.label}
                    </p>
                    <p className="text-xs text-[#475569]">{item.hint}</p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label={`Decrease ${item.label}`}
                      onClick={() => adjustTravellerCount(item.key, -1)}
                      className="w-8 h-8 rounded-lg bg-[#041537] border border-[#CBD5E1] flex items-center justify-center text-[#102A43] hover:border-[#FFD60A] disabled:opacity-40"
                      disabled={item.count <= 0}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center font-bold text-[#102A43]">
                      {item.count}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${item.label}`}
                      onClick={() => adjustTravellerCount(item.key, 1)}
                      className="w-8 h-8 rounded-lg bg-[#041537] border border-[#CBD5E1] flex items-center justify-center text-[#102A43] hover:border-[#FFD60A]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {errors.travellers && (
              <p className="text-xs text-rose-700">{errors.travellers}</p>
            )}

            {/* Conditional Children Ages */}
            {values.children > 0 && (
              <div className="bg-[#F8FAFC] border border-[#FFC928] rounded-2xl p-4 space-y-3">
                <p className="text-sm font-medium text-[#102A43]">
                  Children&apos;s Ages ({values.children}{" "}
                  {values.children === 1 ? "child" : "children"}) *
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {Array.from({ length: values.children }).map((_, idx) => (
                    <div key={idx}>
                      <label
                        htmlFor={`child-age-${idx}`}
                        className="block text-xs text-[#475569] mb-1"
                      >
                        Child {idx + 1} Age
                      </label>
                      <select
                        id={`child-age-${idx}`}
                        value={values.childrenAges[idx] ?? ""}
                        onChange={(e) => updateChildAge(idx, e.target.value)}
                        className="w-full bg-[#041537] border border-[#CBD5E1] rounded-xl px-3 py-2 text-sm text-[#102A43] focus:outline-none focus:border-[#102A43]"
                      >
                        <option value="">Select age</option>
                        {CHILD_AGE_OPTIONS.map((age) => (
                          <option key={age} value={age}>
                            {age}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                {errors.childrenAges && (
                  <p className="text-xs text-rose-700">{errors.childrenAges}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: TRAVEL PREFERENCES */}
      {step === 3 && (
        <div className="space-y-8">
          {/* A. Trip Type */}
          <div className="space-y-3">
            <label className="block text-sm font-medium text-[#334155]">
              A. Trip Type <span className="text-[#102A43]">*</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {TRIP_TYPES.map((type) => {
                const selected = values.tripType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => updateField("tripType", type)}
                    className={`px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-all ${
                      selected
                        ? "bg-[#FFC928] text-[#102A43] border-[#FFD60A] font-semibold"
                        : "bg-white text-[#334155] border-[#CBD5E1] hover:border-[#FFD60A]/60"
                    }`}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
            {errors.tripType && (
              <p className="text-xs text-rose-700">{errors.tripType}</p>
            )}

            {values.tripType === "Other" && (
              <div className="pt-2">
                <label
                  htmlFor="enquiry-custom-trip-type"
                  className="block text-xs font-medium text-[#102A43] mb-1.5"
                >
                  Specify Your Trip Type *
                </label>
                <input
                  id="enquiry-custom-trip-type"
                  type="text"
                  value={values.customTripType}
                  onChange={(e) =>
                    updateField("customTripType", e.target.value)
                  }
                  placeholder="e.g. College Reunion, Photography Expedition, Destination Wedding"
                  className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-2.5 text-sm text-[#102A43] placeholder-gray-500 focus:outline-none focus:border-[#102A43]"
                />
                {errors.customTripType && (
                  <p className="text-xs text-rose-700 mt-1">
                    {errors.customTripType}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* B. Approximate Budget */}
          <div className="space-y-3 p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <label className="text-sm font-medium text-[#102A43] flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#102A43]" />
                  B. Approximate Budget <span className="text-[#102A43]">*</span>
                </label>
                <p className="text-xs text-[#475569] mt-1">
                  Consider your expected overall trip expenditure including
                  accommodation, transportation, and activities.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-[#041537] p-1 border border-[#E2E8F0]">
                {BUDGET_TYPES.map((type) => {
                  const active = values.budgetType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => updateField("budgetType", type)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        active
                          ? "bg-[#FFC928] text-[#102A43]"
                          : "text-[#475569] hover:text-[#102A43]"
                      }`}
                    >
                      {type}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {BUDGET_RANGES.map((range) => {
                const selected = values.budget === range;
                return (
                  <button
                    key={range}
                    type="button"
                    onClick={() => updateField("budget", range)}
                    className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium transition-all ${
                      selected
                        ? "bg-[#FFC928] text-[#102A43] border-[#FFD60A] font-semibold"
                        : "bg-[#041537] text-[#334155] border-[#CBD5E1] hover:border-[#FFD60A]/60"
                    }`}
                  >
                    {range}
                  </button>
                );
              })}
            </div>
            {errors.budget && (
              <p className="text-xs text-rose-700">{errors.budget}</p>
            )}
          </div>

          {/* C. Transportation Preference */}
          <div className="space-y-2.5">
            <label className="block text-sm font-medium text-[#334155]">
              C. Transportation Preference{" "}
              <span className="text-[#102A43]">*</span>{" "}
              <span className="text-xs font-normal text-[#475569]">
                (Select one or more)
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              {TRANSPORTATION_PREFERENCES.map((mode) => {
                const selected =
                  values.transportationPreferences.includes(mode);
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => toggleTransportPreference(mode)}
                    className={`px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-all flex items-center gap-1.5 ${
                      selected
                        ? "bg-[#FFC928] text-[#102A43] border-[#FFD60A] font-semibold"
                        : "bg-white text-[#334155] border-[#CBD5E1] hover:border-[#FFD60A]/60"
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                    {mode}
                  </button>
                );
              })}
            </div>
            {errors.transportationPreferences && (
              <p className="text-xs text-rose-700">
                {errors.transportationPreferences}
              </p>
            )}
          </div>

          {/* D. Accommodation Preference */}
          <div className="space-y-3">
            <label className="block text-sm font-medium text-[#334155] flex items-center gap-2">
              <Hotel className="w-4 h-4 text-[#102A43]" />
              D. Accommodation Preference{" "}
              <span className="text-[#102A43]">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {ACCOMMODATION_PREFERENCES.map((acc) => {
                const selected = values.accommodationPreference === acc;
                return (
                  <button
                    key={acc}
                    type="button"
                    onClick={() => updateField("accommodationPreference", acc)}
                    className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium text-left transition-all ${
                      selected
                        ? "bg-[#FFC928] text-[#102A43] border-[#FFD60A] font-semibold"
                        : "bg-white text-[#334155] border-[#CBD5E1] hover:border-[#FFD60A]/60"
                    }`}
                  >
                    {acc}
                  </button>
                );
              })}
            </div>
            {errors.accommodationPreference && (
              <p className="text-xs text-rose-700">
                {errors.accommodationPreference}
              </p>
            )}

            {values.accommodationPreference &&
              values.accommodationPreference !== "No Accommodation Required" && (
                <div className="max-w-xs pt-1">
                  <label
                    htmlFor="enquiry-rooms-required"
                    className="block text-xs text-[#475569] mb-1.5"
                  >
                    Number of Rooms Required (Optional)
                  </label>
                  <input
                    id="enquiry-rooms-required"
                    type="number"
                    min={1}
                    max={100}
                    value={values.roomsRequired}
                    onChange={(e) =>
                      updateField("roomsRequired", e.target.value)
                    }
                    placeholder="e.g. 2"
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-2.5 text-sm text-[#102A43] placeholder-gray-500 focus:outline-none focus:border-[#102A43]"
                  />
                  {errors.roomsRequired && (
                    <p className="text-xs text-rose-700 mt-1">
                      {errors.roomsRequired}
                    </p>
                  )}
                </div>
              )}
          </div>

          {/* E. Travel Experiences */}
          <div className="space-y-2.5">
            <label className="block text-sm font-medium text-[#334155] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#102A43]" />
              E. Travel Experiences{" "}
              <span className="text-xs font-normal text-[#475569]">
                (Optional — select all that interest you)
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              {TRAVEL_EXPERIENCES.map((exp) => {
                const selected = values.travelExperiences.includes(exp);
                return (
                  <button
                    key={exp}
                    type="button"
                    onClick={() =>
                      updateField(
                        "travelExperiences",
                        toggleMultiItem(values.travelExperiences, exp),
                      )
                    }
                    className={`px-3.5 py-2 rounded-full border text-xs sm:text-sm font-medium transition-all flex items-center gap-1.5 ${
                      selected
                        ? "bg-[#FFC928] text-[#102A43] border-[#FFD60A] font-semibold"
                        : "bg-white text-[#334155] border-[#CBD5E1] hover:border-[#FFD60A]/60"
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                    {exp}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: ADDITIONAL REQUIREMENTS & REVIEW */}
      {step === 4 && (
        <div className="space-y-7">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="md:col-span-2">
              <label
                htmlFor="enquiry-must-visit"
                className="block text-sm font-medium text-[#334155] mb-1.5"
              >
                Must-Visit Places / Attractions (Optional)
              </label>
              <textarea
                id="enquiry-must-visit"
                rows={2}
                value={values.mustVisitPlaces}
                onChange={(e) => updateField("mustVisitPlaces", e.target.value)}
                placeholder="e.g. Pangong Lake, Dudhsagar Falls, Evening Ganga Aarti..."
                className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] placeholder-gray-500 focus:outline-none focus:border-[#102A43]"
              />
            </div>

            <div>
              <label
                htmlFor="enquiry-dietary"
                className="block text-sm font-medium text-[#334155] mb-1.5"
              >
                Dietary Preferences
              </label>
              <select
                id="enquiry-dietary"
                value={values.dietaryPreference}
                onChange={(e) =>
                  updateField("dietaryPreference", e.target.value)
                }
                className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] focus:outline-none focus:border-[#102A43]"
              >
                {DIETARY_PREFERENCES.map((diet) => (
                  <option key={diet} value={diet}>
                    {diet}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="enquiry-occasion"
                className="block text-sm font-medium text-[#334155] mb-1.5"
              >
                Special Occasion
              </label>
              <select
                id="enquiry-occasion"
                value={values.specialOccasion}
                onChange={(e) => updateField("specialOccasion", e.target.value)}
                className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] focus:outline-none focus:border-[#102A43]"
              >
                {SPECIAL_OCCASIONS.map((occ) => (
                  <option key={occ} value={occ}>
                    {occ}
                  </option>
                ))}
              </select>
            </div>

            {values.specialOccasion !== "None" && (
              <div className="md:col-span-2">
                <label
                  htmlFor="enquiry-occasion-details"
                  className="block text-sm font-medium text-[#102A43] mb-1.5"
                >
                  Special Occasion Details{" "}
                  {values.specialOccasion === "Other" ? "*" : "(Optional)"}
                </label>
                <input
                  id="enquiry-occasion-details"
                  type="text"
                  value={values.specialOccasionDetails}
                  onChange={(e) =>
                    updateField("specialOccasionDetails", e.target.value)
                  }
                  placeholder="Share celebration date, surprise setup wishes, cake/decor requests..."
                  className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] placeholder-gray-500 focus:outline-none focus:border-[#102A43]"
                />
                {errors.specialOccasionDetails && (
                  <p className="text-xs text-rose-700 mt-1">
                    {errors.specialOccasionDetails}
                  </p>
                )}
              </div>
            )}

            <div className="md:col-span-2">
              <label
                htmlFor="enquiry-accessibility"
                className="block text-sm font-medium text-[#334155] mb-1.5"
              >
                Accessibility Requirements (Optional)
              </label>
              <input
                id="enquiry-accessibility"
                type="text"
                value={values.accessibilityRequirements}
                onChange={(e) =>
                  updateField("accessibilityRequirements", e.target.value)
                }
                placeholder="e.g. Wheelchair assistance, ground-floor hotel rooms, senior-friendly pace"
                className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] placeholder-gray-500 focus:outline-none focus:border-[#102A43]"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="enquiry-notes"
                className="block text-sm font-medium text-[#334155] mb-1.5"
              >
                Additional Requests / Message (Optional)
              </label>
              <textarea
                id="enquiry-notes"
                rows={3}
                value={values.specialRequirements}
                onChange={(e) =>
                  updateField("specialRequirements", e.target.value)
                }
                placeholder="Any other specific preferences, preferred callback time, or questions for our team..."
                className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] placeholder-gray-500 focus:outline-none focus:border-[#102A43]"
              />
            </div>
          </div>

          {/* Final Review Summary */}
          <div className="bg-white border border-[#FFD60A]/25 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-bold text-[#102A43]">
                Final Enquiry Review
              </h3>
              <span className="text-xs text-[#475569]">
                Verify details before submitting
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-wider text-[#475569]">
                    Contact
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs text-[#102A43] hover:underline"
                  >
                    Edit
                  </button>
                </div>
                <p className="text-[#102A43] font-medium">{values.name}</p>
                <p className="text-[#475569] text-xs">{values.email}</p>
                <p className="text-[#475569] text-xs">
                  {values.countryCode} {values.phone}
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-wider text-[#475569]">
                    Trip Overview
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="text-xs text-[#102A43] hover:underline"
                  >
                    Edit
                  </button>
                </div>
                <p className="text-[#102A43] font-medium">
                  From {values.departureCity} → {destinationSummary}
                </p>
                {(() => {
                  const reviewDuration =
                    calculateTripDurationFromDates(
                      values.departureDate || null,
                      values.returnDate || null,
                    ) ||
                    (values.flexibleDates
                      ? values.tripDuration || "Not decided yet"
                      : null);
                  return (
                    <p className="text-[#475569] text-xs">
                      {computeTravelDatesSummary({
                        departureDate: values.departureDate || null,
                        returnDate: values.returnDate || null,
                        flexibleDates: values.flexibleDates,
                        tripDuration: reviewDuration,
                      })}
                      {reviewDuration ? ` • ${reviewDuration}` : ""}
                    </p>
                  );
                })()}
                <p className="text-[#475569] text-xs">
                  {values.adults} Adults, {values.children} Children
                  {values.children > 0
                    ? ` (${values.childrenAges.join(", ")})`
                    : ""}
                  , {values.seniorCitizens} Seniors
                </p>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-wider text-[#475569]">
                    Preferences
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="text-xs text-[#102A43] hover:underline"
                  >
                    Edit
                  </button>
                </div>
                <p className="text-[#334155] text-xs leading-relaxed">
                  <strong>Trip Type:</strong>{" "}
                  {values.tripType === "Other"
                    ? `Other (${values.customTripType})`
                    : values.tripType}{" "}
                  • <strong>Budget:</strong> {values.budget} ({values.budgetType}
                  ) • <strong>Transport:</strong>{" "}
                  {values.transportationPreferences.join(", ")} •{" "}
                  <strong>Accommodation:</strong>{" "}
                  {values.accommodationPreference}
                  {values.roomsRequired
                    ? ` (${values.roomsRequired} rooms)`
                    : ""}
                </p>
                {values.travelExperiences.length > 0 && (
                  <p className="text-[#475569] text-xs">
                    <strong>Experiences:</strong>{" "}
                    {values.travelExperiences.join(", ")}
                  </p>
                )}
              </div>
            </div>
          </div>

          {submitError && (
            <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-400/40 text-red-200 text-sm">
              {submitError}
            </div>
          )}
        </div>
      )}

      {/* Navigation Buttons */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
        {step > 1 ? (
          <Button
            type="button"
            variant="outline"
            onClick={handleBack}
            disabled={createLeadMutation.isPending}
            className="bg-transparent border-[#CBD5E1] text-[#102A43] hover:bg-[#E2E8F0] hover:text-[#102A43]"
          >
            <ArrowLeft className="w-4 h-4 mr-2" /> Back
          </Button>
        ) : (
          <div className="text-xs text-[#475569]">
            No payment required — personalised quotation sent after review
          </div>
        )}

        {step < 4 ? (
          <Button
            type="button"
            onClick={handleNext}
            className="bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold px-6"
          >
            Continue <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        ) : (
          <Button
            type="submit"
            disabled={createLeadMutation.isPending}
            className="bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold px-8 h-11"
          >
            {createLeadMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Submitting Enquiry...
              </>
            ) : (
              <>
                <Send className="w-4 h-4 mr-2" />
                Submit Trip Enquiry
              </>
            )}
          </Button>
        )}
      </div>
    </form>
  );
}
