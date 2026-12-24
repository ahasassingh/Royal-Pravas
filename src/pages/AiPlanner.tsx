import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import {
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  Heart,
  Hotel,
  Lightbulb,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  Utensils,
  Wallet,
} from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/sections/Footer";
import FloatingWhatsAppButton from "@/components/customer/FloatingWhatsAppButton";
import { CustomerContainer } from "@/components/customer/DesignPrimitives";
import { trpc } from "@/providers/trpc";
import { usePageMeta } from "@/lib/usePageMeta";
import {
  calculateTripDurationFromDates,
  generateEnquiryIdempotencyKey,
  getTodayIsoDate,
} from "../../contracts/trip-enquiry";

interface TripForm {
  destination: string;
  departureCity: string;
  travelDates: string;
  adults: number;
  children: number;
  budget: string;
  travelStyle: string;
  tripPurpose: string;
  specialRequirements: string;
}

const initialForm: TripForm = {
  destination: "",
  departureCity: "",
  travelDates: "",
  adults: 2,
  children: 0,
  budget: "",
  travelStyle: "mid-range",
  tripPurpose: "family",
  specialRequirements: "",
};

const SUGGESTED_DESTINATIONS = [
  "Kerala",
  "Goa",
  "Kashmir",
  "Rajasthan",
  "Ladakh",
  "Himachal Pradesh",
];

const LOADING_MESSAGES = [
  "Considering your travel preferences",
  "Organising your day-wise itinerary",
  "Preparing your travel suggestions",
];

const PURPOSE_OPTIONS = [
  { id: "family", label: "Family", icon: Users },
  { id: "honeymoon", label: "Honeymoon", icon: Heart },
  { id: "friends", label: "Friends", icon: Compass },
  { id: "solo", label: "Solo", icon: User },
  { id: "business", label: "Business", icon: Briefcase },
];

const STYLE_OPTIONS = [
  {
    id: "budget",
    label: "Budget",
    desc: "Practical stays and value-focused sightseeing",
  },
  {
    id: "mid-range",
    label: "Mid-Range",
    desc: "Comfortable 3–4 star stays and private transfers",
  },
  {
    id: "luxury",
    label: "Luxury",
    desc: "Premium resorts and curated private experiences",
  },
];

const WHATSAPP_NUMBER = "917709805086";

function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function AiPlanner() {
  usePageMeta({
    title: "AI Trip Planner | Royal Pravas",
    description:
      "Create a personalised day-by-day travel itinerary with our AI Trip Planner and request an official quotation from Royal Pravas.",
  });
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState<TripForm>(initialForm);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [todayIso] = useState(() => getTodayIsoDate());
  const [stepError, setStepError] = useState<string | null>(null);

  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [showPlannerForm, setShowPlannerForm] = useState(true);
  const [expandedDays, setExpandedDays] = useState<Record<number, boolean>>({
    0: true,
  });

  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const [showQuoteForm, setShowQuoteForm] = useState(false);
  const [quoteSubmittedId, setQuoteSubmittedId] = useState<number | null>(null);
  const [quoteData, setQuoteData] = useState({
    name: "",
    phone: "",
    email: "",
  });
  const [quoteIdempotencyKey, setQuoteIdempotencyKey] = useState(() =>
    generateEnquiryIdempotencyKey(),
  );

  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const generateMutation = trpc.ai.generateTrip.useMutation({
    onSuccess: (data) => {
      if (!data || typeof data !== "object") {
        setStepError(
          "We received an incomplete itinerary response. Please try generating again.",
        );
        return;
      }
      setResult(data as Record<string, unknown>);
      setExpandedDays({ 0: true });
      setShowPlannerForm(false);
      setShowQuoteForm(false);
      setQuoteSubmittedId(null);
      setQuoteIdempotencyKey(generateEnquiryIdempotencyKey());
    },
  });

  const leadMutation = trpc.lead.create.useMutation({
    onSuccess: (data) => {
      setQuoteSubmittedId(data.id);
    },
  });

  useEffect(() => {
    if (!generateMutation.isPending) return;
    const timer = window.setInterval(() => {
      setLoadingMsgIdx((i) => (i + 1) % LOADING_MESSAGES.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [generateMutation.isPending]);

  const computedDuration = useMemo(
    () => calculateTripDurationFromDates(startDate || null, endDate || null),
    [startDate, endDate],
  );

  const handleDateSync = (nextStart: string, nextEnd: string) => {
    const fStart = formatDisplayDate(nextStart);
    const fEnd = formatDisplayDate(nextEnd);
    const travelDates =
      fStart && fEnd ? `${fStart} to ${fEnd}` : fStart || fEnd || "";
    setForm((prev) => ({ ...prev, travelDates }));
  };

  const goToStep = (next: 1 | 2 | 3) => {
    setStepError(null);
    setStep(next);
    window.setTimeout(() => stepHeadingRef.current?.focus(), 50);
  };

  const handleNextFromStep1 = () => {
    if (!form.destination.trim()) {
      setStepError("Please enter or choose a destination.");
      return;
    }
    if (!startDate || !endDate) {
      setStepError("Please select both departure and return dates.");
      return;
    }
    if (endDate < startDate) {
      setStepError("Return date cannot be earlier than departure date.");
      return;
    }
    goToStep(2);
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (generateMutation.isPending) return;
    setStepError(null);
    generateMutation.mutate(form);
  };

  const handleQuoteRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (leadMutation.isPending) return;
    leadMutation.mutate({
      ...form,
      departureDate: startDate || null,
      returnDate: endDate || null,
      tripDuration: computedDuration || undefined,
      ...quoteData,
      generatedItinerary: result || undefined,
      estimatedBudget: (result?.estimatedBudget as string) || undefined,
      enquirySource: "ai_planner",
      idempotencyKey: quoteIdempotencyKey,
    });
  };

  const dayByDayPlan =
    (result?.dayByDayPlan as Array<Record<string, unknown>>) || [];
  const suggestedHotels =
    (result?.suggestedHotels as Array<Record<string, unknown>>) || [];
  const suggestedActivities =
    (result?.suggestedActivities as Array<Record<string, unknown>>) || [];
  const travelTips = (result?.travelTips as string[]) || [];

  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Hi Royal Pravas, I generated an AI trip plan for ${form.destination || "my holiday"} (${form.travelDates || "flexible dates"}, ${form.adults} adult(s)${form.children > 0 ? `, ${form.children} child(ren)` : ""}). Could you share an official quotation?`,
  )}`;

  return (
    <div className="rp-customer min-h-screen flex flex-col bg-[#F3F8FC]">
      <Navigation />

      <main id="main-content" className="flex-1 pt-24 pb-20">
        {/* Compact Light Introduction */}
        <section className="bg-white border-b border-[#E2E8F0] py-8 sm:py-10">
          <CustomerContainer>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs text-[#475569] mb-3"
            >
              <Link to="/" className="hover:text-[#102A43] hover:underline">
                Home
              </Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="font-semibold text-[#102A43]">
                AI Trip Planner
              </span>
            </nav>

            <div className="max-w-3xl space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF8DD] border border-[#FFC928]/50 text-[#102A43] text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                AI Trip Planner
              </div>
              <h1 className="rp-heading font-bold text-3xl sm:text-4xl text-[#102A43]">
                Plan Your Dream Trip with AI
              </h1>
              <p className="text-sm sm:text-base text-[#475569]">
                Tell us a little about your travel plans and we&apos;ll create a
                personalised itinerary for you.
              </p>
              <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold text-[#102A43]">
                <span className="inline-flex items-center gap-1.5 bg-[#F3F8FC] border border-[#E2E8F0] px-3 py-1.5 rounded-full">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Personalised itinerary
                </span>
                <span className="inline-flex items-center gap-1.5 bg-[#F3F8FC] border border-[#E2E8F0] px-3 py-1.5 rounded-full">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Day-wise travel plan
                </span>
                <span className="inline-flex items-center gap-1.5 bg-[#F3F8FC] border border-[#E2E8F0] px-3 py-1.5 rounded-full">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Flexible travel preferences
                </span>
              </div>
            </div>
          </CustomerContainer>
        </section>

        <CustomerContainer className="pt-8">
          {/* Loading Experience */}
          {generateMutation.isPending && (
            <div
              role="status"
              aria-live="polite"
              className="max-w-2xl mx-auto bg-white border border-[#E2E8F0] rounded-3xl p-8 sm:p-12 text-center shadow-sm space-y-5"
            >
              <div className="w-16 h-16 rounded-2xl bg-[#FFF8DD] border border-[#FFC928]/60 flex items-center justify-center mx-auto text-[#102A43]">
                <Sparkles className="w-8 h-8 animate-pulse" />
              </div>
              <h2 className="rp-heading font-bold text-2xl text-[#102A43]">
                Creating Your Personalised Journey
              </h2>
              <p className="text-sm sm:text-base text-[#475569] flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#102A43]" />
                {LOADING_MESSAGES[loadingMsgIdx]}
              </p>
              <p className="text-xs text-[#64748B]">
                Planning {form.destination} • {form.travelDates}
              </p>
            </div>
          )}

          {/* Error Recovery Banner */}
          {!generateMutation.isPending && generateMutation.isError && (
            <div className="max-w-2xl mx-auto mb-6 bg-rose-50 border border-rose-200 rounded-2xl p-5 text-sm text-rose-900 space-y-3">
              <p className="font-bold">
                We couldn&apos;t generate your itinerary right now
              </p>
              <p className="text-xs text-rose-800">
                {generateMutation.error?.message?.includes("Too many") ||
                generateMutation.error?.message?.includes("rate")
                  ? "Too many requests right now. Please wait a moment and try again."
                  : "Our AI planner is temporarily busy. Your preferences are saved — please try again."}
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => generateMutation.mutate(form)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] text-[#102A43] text-xs font-bold"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Try Again
                </button>
                <button
                  type="button"
                  onClick={() => setShowPlannerForm(true)}
                  className="px-4 py-2 rounded-xl bg-white border border-rose-300 text-rose-900 text-xs font-semibold"
                >
                  Edit Preferences
                </button>
              </div>
            </div>
          )}

          {/* 3-Step Guided Form */}
          {!generateMutation.isPending && showPlannerForm && (
            <div className="max-w-3xl mx-auto space-y-6">
              {/* Stepper */}
              <nav
                aria-label="AI planner steps"
                className="grid grid-cols-3 gap-2 sm:gap-3 bg-white border border-[#E2E8F0] rounded-2xl p-2 shadow-sm"
              >
                {[
                  { num: 1 as const, title: "Destination & Dates" },
                  { num: 2 as const, title: "Travellers & Preferences" },
                  { num: 3 as const, title: "Budget & Requirements" },
                ].map(({ num, title }) => {
                  const isCurrent = step === num;
                  const isDone = step > num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => goToStep(num)}
                      className={`flex items-center gap-2 sm:gap-3 px-3 py-2.5 rounded-xl text-left transition-all ${
                        isCurrent
                          ? "bg-[#102A43] text-white"
                          : isDone
                            ? "bg-[#FFF8DD] text-[#102A43]"
                            : "text-[#475569] hover:bg-[#F3F8FC]"
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          isCurrent
                            ? "bg-[#FFC928] text-[#102A43]"
                            : isDone
                              ? "bg-[#102A43] text-white"
                              : "bg-[#E2E8F0] text-[#475569]"
                        }`}
                      >
                        {isDone ? <Check className="w-3.5 h-3.5" /> : num}
                      </span>
                      <span className="text-xs sm:text-sm font-semibold truncate">
                        {title}
                      </span>
                    </button>
                  );
                })}
              </nav>

              <form
                onSubmit={handleGenerate}
                className="bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 shadow-sm space-y-6"
              >
                {stepError && (
                  <div
                    role="alert"
                    className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs font-medium text-rose-900"
                  >
                    {stepError}
                  </div>
                )}

                {/* STEP 1 */}
                {step === 1 && (
                  <div className="space-y-5">
                    <h2
                      ref={stepHeadingRef}
                      tabIndex={-1}
                      className="rp-heading font-bold text-xl text-[#102A43] focus:outline-none"
                    >
                      Where would you like to go?
                    </h2>

                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-[#334155]">
                        Destination *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g., Kerala, Goa, Kashmir, Rajasthan"
                        value={form.destination}
                        onChange={(e) =>
                          setForm({ ...form, destination: e.target.value })
                        }
                        className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                      />
                      <div className="flex flex-wrap gap-2 pt-1">
                        {SUGGESTED_DESTINATIONS.map((dest) => (
                          <button
                            key={dest}
                            type="button"
                            onClick={() =>
                              setForm({ ...form, destination: dest })
                            }
                            className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                              form.destination === dest
                                ? "bg-[#FFC928] text-[#102A43] border-[#FFC928]"
                                : "bg-[#F3F8FC] text-[#334155] border-[#E2E8F0] hover:border-[#102A43]/40"
                            }`}
                          >
                            {dest}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                        Departure City
                      </label>
                      <input
                        type="text"
                        placeholder="e.g., Pune, Mumbai, Delhi"
                        value={form.departureCity}
                        onChange={(e) =>
                          setForm({ ...form, departureCity: e.target.value })
                        }
                        className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                          Departure Date *
                        </label>
                        <input
                          type="date"
                          required
                          min={todayIso}
                          value={startDate}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStartDate(val);
                            handleDateSync(val, endDate);
                          }}
                          className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                          Return Date *
                        </label>
                        <input
                          type="date"
                          required
                          min={startDate || todayIso}
                          value={endDate}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEndDate(val);
                            handleDateSync(startDate, val);
                          }}
                          className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                        />
                      </div>
                    </div>

                    {computedDuration && (
                      <div className="inline-flex items-center gap-2 bg-[#FFF8DD] border border-[#FFC928]/50 text-[#102A43] text-xs font-bold px-3.5 py-2 rounded-xl">
                        <Calendar className="w-4 h-4" />
                        Trip Duration: {computedDuration}
                      </div>
                    )}

                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        onClick={handleNextFromStep1}
                        className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm transition-colors"
                      >
                        Continue to Travellers
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 2 */}
                {step === 2 && (
                  <div className="space-y-6">
                    <h2
                      ref={stepHeadingRef}
                      tabIndex={-1}
                      className="rp-heading font-bold text-xl text-[#102A43] focus:outline-none"
                    >
                      Who&apos;s travelling with you?
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="flex items-center justify-between border border-[#E2E8F0] rounded-2xl p-4 bg-[#F8FAFC]">
                        <div>
                          <p className="text-sm font-bold text-[#102A43]">
                            Adults
                          </p>
                          <p className="text-xs text-[#475569]">10+ years</p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            aria-label="Decrease adults"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                adults: Math.max(1, f.adults - 1),
                              }))
                            }
                            className="w-8 h-8 rounded-full border border-[#CBD5E1] bg-white flex items-center justify-center text-[#102A43]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center font-bold text-sm text-[#102A43]">
                            {form.adults}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase adults"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                adults: Math.min(30, f.adults + 1),
                              }))
                            }
                            className="w-8 h-8 rounded-full border border-[#CBD5E1] bg-white flex items-center justify-center text-[#102A43]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border border-[#E2E8F0] rounded-2xl p-4 bg-[#F8FAFC]">
                        <div>
                          <p className="text-sm font-bold text-[#102A43]">
                            Children
                          </p>
                          <p className="text-xs text-[#475569]">0–9 years</p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            aria-label="Decrease children"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                children: Math.max(0, f.children - 1),
                              }))
                            }
                            className="w-8 h-8 rounded-full border border-[#CBD5E1] bg-white flex items-center justify-center text-[#102A43]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center font-bold text-sm text-[#102A43]">
                            {form.children}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase children"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                children: Math.min(20, f.children + 1),
                              }))
                            }
                            className="w-8 h-8 rounded-full border border-[#CBD5E1] bg-white flex items-center justify-center text-[#102A43]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <label className="block text-xs font-semibold text-[#334155]">
                        Trip Purpose
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {PURPOSE_OPTIONS.map((opt) => {
                          const Icon = opt.icon;
                          const active = form.tripPurpose === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setForm({ ...form, tripPurpose: opt.id })
                              }
                              className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3.5 text-xs font-semibold transition-all ${
                                active
                                  ? "bg-[#FFF8DD] border-[#FFC928] text-[#102A43] ring-2 ring-[#FFC928]/40"
                                  : "bg-white border-[#E2E8F0] text-[#475569] hover:border-[#102A43]/40"
                              }`}
                            >
                              <Icon className="w-4 h-4 text-[#102A43]" />
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <label className="block text-xs font-semibold text-[#334155]">
                        Travel Style
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {STYLE_OPTIONS.map((opt) => {
                          const active = form.travelStyle === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setForm({ ...form, travelStyle: opt.id })
                              }
                              className={`text-left rounded-2xl border p-4 transition-all ${
                                active
                                  ? "bg-[#FFF8DD] border-[#FFC928] ring-2 ring-[#FFC928]/40"
                                  : "bg-white border-[#E2E8F0] hover:border-[#102A43]/40"
                              }`}
                            >
                              <p className="text-sm font-bold text-[#102A43]">
                                {opt.label}
                              </p>
                              <p className="text-xs text-[#475569] mt-1">
                                {opt.desc}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => goToStep(1)}
                        className="px-5 py-3 rounded-xl border border-[#CBD5E1] text-[#102A43] text-sm font-semibold hover:bg-[#F3F8FC]"
                      >
                        ← Back
                      </button>
                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm transition-colors"
                      >
                        Continue to Budget
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 3 */}
                {step === 3 && (
                  <div className="space-y-6">
                    <h2
                      ref={stepHeadingRef}
                      tabIndex={-1}
                      className="rp-heading font-bold text-xl text-[#102A43] focus:outline-none"
                    >
                      Let&apos;s Personalise Your Experience
                    </h2>

                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                        Approximate Total Group Budget (Optional)
                      </label>
                      <div className="relative">
                        <Wallet className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="e.g., ₹60,000 for the whole group"
                          value={form.budget}
                          onChange={(e) =>
                            setForm({ ...form, budget: e.target.value })
                          }
                          className="w-full bg-white border border-[#CBD5E1] rounded-xl pl-10 pr-4 py-3 text-sm text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                        />
                      </div>
                      <p className="text-[11px] text-[#475569] mt-1">
                        Enter your approximate budget for the entire group so
                        suggestions match your expectations.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                        Special Requirements (Optional)
                      </label>
                      <textarea
                        rows={3}
                        placeholder="e.g., Vegetarian meals, wheelchair accessibility, must-visit temples, relaxed mornings..."
                        value={form.specialRequirements}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            specialRequirements: e.target.value,
                          })
                        }
                        className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                      />
                    </div>

                    <div className="bg-[#F3F8FC] border border-[#E2E8F0] rounded-2xl p-4 space-y-1.5 text-xs text-[#334155]">
                      <p className="font-bold text-[#102A43]">Trip Summary</p>
                      <p>
                        <strong>Destination:</strong> {form.destination}
                        {form.departureCity
                          ? ` (from ${form.departureCity})`
                          : ""}
                      </p>
                      <p>
                        <strong>Dates:</strong> {form.travelDates}{" "}
                        {computedDuration ? `(${computedDuration})` : ""}
                      </p>
                      <p>
                        <strong>Travellers:</strong> {form.adults} Adult(s)
                        {form.children > 0
                          ? `, ${form.children} Child(ren)`
                          : ""}{" "}
                        • <span className="capitalize">{form.tripPurpose}</span>{" "}
                        • <span className="capitalize">{form.travelStyle}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => goToStep(2)}
                        className="px-5 py-3 rounded-xl border border-[#CBD5E1] text-[#102A43] text-sm font-semibold hover:bg-[#F3F8FC]"
                      >
                        ← Back
                      </button>
                      <button
                        type="submit"
                        disabled={generateMutation.isPending}
                        className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm disabled:opacity-50 transition-colors"
                      >
                        <Sparkles className="w-4 h-4" />
                        Generate My Itinerary
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* Generated AI Itinerary Presentation */}
          {!generateMutation.isPending && !showPlannerForm && result && (
            <div className="max-w-5xl mx-auto space-y-8">
              <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF8DD] border border-[#FFC928]/50 text-[#102A43] text-xs font-bold">
                      <Sparkles className="w-3.5 h-3.5" />
                      Suggested Itinerary
                    </span>
                    <h2 className="rp-heading font-bold text-2xl sm:text-3xl text-[#102A43]">
                      {form.destination} Trip Plan
                    </h2>
                    <p className="text-xs sm:text-sm text-[#475569]">
                      {form.travelDates}
                      {computedDuration ? ` • ${computedDuration}` : ""} •{" "}
                      {form.adults} Adult(s)
                      {form.children > 0
                        ? `, ${form.children} Child(ren)`
                        : ""}
                    </p>
                  </div>

                  {Boolean(result.estimatedBudget) && (
                    <div className="bg-[#F3F8FC] border border-[#E2E8F0] rounded-2xl px-4 py-3 shrink-0">
                      <p className="text-[11px] text-[#475569]">
                        Indicative Budget Estimate
                      </p>
                      <p className="rp-heading font-bold text-base text-[#102A43]">
                        {String(result.estimatedBudget)}
                      </p>
                    </div>
                  )}
                </div>

                {Boolean(result.summary) && (
                  <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
                    {String(result.summary)}
                  </p>
                )}

                <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl p-3.5 text-xs text-[#1E40AF]">
                  This AI-generated itinerary is a suggested travel plan. Our
                  travel experts will confirm availability, timings and final
                  pricing.
                </div>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPlannerForm(true)}
                    className="px-4 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-[#102A43] text-xs font-semibold hover:bg-[#F3F8FC]"
                  >
                    Edit Preferences
                  </button>
                  <button
                    type="button"
                    onClick={() => generateMutation.mutate(form)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-[#102A43] text-xs font-semibold hover:bg-[#F3F8FC]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Regenerate Itinerary
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQuoteForm(true)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-xs font-bold"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Get a Quote for This Trip
                  </button>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Contact on WhatsApp
                  </a>
                </div>
              </div>

              {/* Day-by-Day Expandable Timeline */}
              {dayByDayPlan.length > 0 && (
                <section className="bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="rp-heading font-bold text-xl text-[#102A43] flex items-center gap-2">
                      <Calendar className="w-5 h-5" />
                      Day-Wise Schedule
                    </h3>
                    <div className="flex gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          const all: Record<number, boolean> = {};
                          dayByDayPlan.forEach((_, idx) => {
                            all[idx] = true;
                          });
                          setExpandedDays(all);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-[#102A43] font-semibold"
                      >
                        Expand All Days
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedDays({})}
                        className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-[#475569] font-semibold"
                      >
                        Collapse All Days
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {dayByDayPlan.map((day, index) => {
                      const isOpen = Boolean(expandedDays[index]);
                      const highlights = Array.isArray(day.highlights)
                        ? (day.highlights as string[])
                        : [];
                      return (
                        <div
                          key={index}
                          className="border border-[#E2E8F0] rounded-2xl overflow-hidden"
                        >
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() =>
                              setExpandedDays((prev) => ({
                                ...prev,
                                [index]: !prev[index],
                              }))
                            }
                            className="w-full px-5 py-4 bg-[#F3F8FC] hover:bg-[#E2E8F0]/50 flex items-center justify-between gap-3 text-left"
                          >
                            <div className="flex items-center gap-3">
                              <span className="px-3 py-1 rounded-full bg-[#102A43] text-white text-xs font-bold shrink-0">
                                Day {(day.day as number) || index + 1}
                              </span>
                              <span className="rp-heading font-bold text-sm sm:text-base text-[#102A43]">
                                {String(day.title ?? "")}
                              </span>
                            </div>
                            {isOpen ? (
                              <ChevronUp className="w-4 h-4 text-[#102A43]" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-[#475569]" />
                            )}
                          </button>
                          {isOpen && (
                            <div className="p-5 bg-white space-y-3 text-sm text-[#334155]">
                              <p className="leading-relaxed">
                                {String(day.description ?? "")}
                              </p>
                              {highlights.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {highlights.map((h, i) => (
                                    <span
                                      key={i}
                                      className="px-2.5 py-1 rounded-full bg-[#F3F8FC] border border-[#E2E8F0] text-xs font-medium text-[#102A43]"
                                    >
                                      {h}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Suggested Hotels */}
              {suggestedHotels.length > 0 && (
                <section className="space-y-4">
                  <h3 className="rp-heading font-bold text-xl text-[#102A43] flex items-center gap-2">
                    <Hotel className="w-5 h-5" />
                    Suggested Accommodation
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {suggestedHotels.map((hotel, index) => (
                      <div
                        key={index}
                        className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="rp-heading font-bold text-base text-[#102A43]">
                            {String(hotel.name ?? "")}
                          </h4>
                          {Boolean(hotel.category) && (
                            <span className="text-xs font-semibold bg-[#FFF8DD] text-[#102A43] px-2.5 py-0.5 rounded-full">
                              {String(hotel.category)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#475569] leading-relaxed">
                          {String(hotel.description ?? "")}
                        </p>
                        {Boolean(hotel.estimatedPrice) && (
                          <p className="text-xs font-bold text-[#102A43]">
                            {String(hotel.estimatedPrice)}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Suggested Activities */}
              {suggestedActivities.length > 0 && (
                <section className="space-y-4">
                  <h3 className="rp-heading font-bold text-xl text-[#102A43] flex items-center gap-2">
                    <Utensils className="w-5 h-5" />
                    Suggested Activities
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {suggestedActivities.map((act, index) => (
                      <div
                        key={index}
                        className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm space-y-2"
                      >
                        <h4 className="rp-heading font-bold text-sm text-[#102A43]">
                          {String(act.name ?? "")}
                        </h4>
                        <p className="text-xs text-[#475569]">
                          {String(act.description ?? "")}
                        </p>
                        <div className="flex justify-between text-xs text-[#475569] pt-1">
                          <span>{String(act.duration ?? "")}</span>
                          <span className="font-semibold text-[#102A43]">
                            {String(act.price ?? "")}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Travel Tips */}
              {travelTips.length > 0 && (
                <section className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm space-y-3">
                  <h3 className="rp-heading font-bold text-lg text-[#102A43] flex items-center gap-2">
                    <Lightbulb className="w-5 h-5" />
                    Travel Recommendations
                  </h3>
                  <ul className="space-y-2 text-sm text-[#334155]">
                    {travelTips.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* AI-to-Enquiry Handoff Section */}
              {showQuoteForm && quoteSubmittedId === null && (
                <section className="bg-white border-2 border-[#FFC928] rounded-3xl p-6 sm:p-8 shadow-md space-y-5">
                  <div>
                    <h3 className="rp-heading font-bold text-xl text-[#102A43]">
                      Get a Quote for This Trip
                    </h3>
                    <p className="text-sm text-[#475569] mt-1">
                      Your trip preferences and AI itinerary are already
                      attached. Just add your contact details below.
                    </p>
                  </div>

                  <div className="bg-[#F3F8FC] border border-[#E2E8F0] rounded-2xl p-4 text-xs text-[#334155] grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <p>
                      <strong className="text-[#102A43]">Destination:</strong>{" "}
                      {form.destination}
                    </p>
                    <p>
                      <strong className="text-[#102A43]">Dates:</strong>{" "}
                      {form.travelDates}
                    </p>
                    <p>
                      <strong className="text-[#102A43]">Travellers:</strong>{" "}
                      {form.adults} Adult(s)
                      {form.children > 0
                        ? `, ${form.children} Child(ren)`
                        : ""}
                    </p>
                    <p>
                      <strong className="text-[#102A43]">Style:</strong>{" "}
                      <span className="capitalize">{form.travelStyle}</span> (
                      <span className="capitalize">{form.tripPurpose}</span>)
                    </p>
                  </div>

                  {leadMutation.isError && (
                    <div
                      role="alert"
                      className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-900"
                    >
                      {leadMutation.error?.message ||
                        "Could not submit your quote request. Please try again."}
                    </div>
                  )}

                  <form
                    onSubmit={handleQuoteRequest}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                  >
                    <input
                      type="text"
                      required
                      placeholder="Full Name *"
                      value={quoteData.name}
                      onChange={(e) =>
                        setQuoteData({ ...quoteData, name: e.target.value })
                      }
                      className="bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43]"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="Phone / WhatsApp Number *"
                      value={quoteData.phone}
                      onChange={(e) =>
                        setQuoteData({ ...quoteData, phone: e.target.value })
                      }
                      className="bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43]"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Email Address *"
                      value={quoteData.email}
                      onChange={(e) =>
                        setQuoteData({ ...quoteData, email: e.target.value })
                      }
                      className="bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43]"
                    />
                    <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
                      <p className="text-xs text-[#475569] flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-700" />
                        No advance payment required.
                      </p>
                      <button
                        type="submit"
                        disabled={leadMutation.isPending}
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm disabled:opacity-50"
                      >
                        {leadMutation.isPending ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        Submit Quote Request
                      </button>
                    </div>
                  </form>
                </section>
              )}

              {quoteSubmittedId !== null && (
                <section className="bg-white border border-emerald-200 rounded-3xl p-8 text-center shadow-sm space-y-4">
                  <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                    Enquiry Reference #{quoteSubmittedId}
                  </p>
                  <h3 className="rp-heading font-bold text-2xl text-[#102A43]">
                    Thank You for Reaching Out!
                  </h3>
                  <p className="text-sm text-[#475569] max-w-lg mx-auto">
                    Our travel team has received your AI-planned itinerary and
                    will contact you shortly with an official quotation.
                  </p>
                  <div className="flex flex-wrap justify-center gap-3 pt-2">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Chat on WhatsApp
                    </a>
                    <Link
                      to="/local-tours"
                      className="px-5 py-2.5 rounded-xl bg-[#FFC928] text-[#102A43] text-xs font-bold"
                    >
                      Explore Local Tours
                    </Link>
                  </div>
                </section>
              )}
            </div>
          )}
        </CustomerContainer>
      </main>

      <Footer />
      <FloatingWhatsAppButton />
    </div>
  );
}
