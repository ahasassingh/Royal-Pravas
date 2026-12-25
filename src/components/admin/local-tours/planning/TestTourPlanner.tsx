import { lazy, Suspense, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  Play,
  RotateCcw,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  TOUR_MODES,
  TRAVEL_PACES,
  type FeasibilityEvaluationResult,
  type TourMode,
  type TravelPace,
} from "../../../../../contracts/local-tour-customizer";
import type { NormalizedLocation } from "../../../../../contracts/location-services";
import {
  AdminCard,
  AdminStatusBadge,
} from "../../ui/AdminUiPrimitives";
import { formatMinutesHuman } from "./duration-format";

const LazyLocationMapPicker = lazy(
  () => import("@/components/local-tours/LocationMapPicker"),
);

interface TestTourPlannerProps {
  selectedPackageId: number | null;
  onSelectPackageId?: (id: number | null) => void;
  lockPackageSelector?: boolean;
}

function getDefaultFutureDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().slice(0, 10);
}

function mapAdminRoutingSourceLabel(source?: string | null): string {
  switch (source) {
    case "provider_routing":
      return "Road Routing Provider";
    case "agency_verified":
    case "admin_configured":
    case "manual_survey":
      return "Agency Verified Estimate";
    case "coordinate_estimate":
      return "Coordinate-Based Approximation";
    case "static_corridor":
      return "Configured Intercity Estimate";
    case "same_location":
      return "Confirmed Same Location";
    default:
      return "Travel Time Unavailable";
  }
}

export default function TestTourPlanner({
  selectedPackageId,
  onSelectPackageId,
  lockPackageSelector = false,
}: TestTourPlannerProps) {
  const packagesQuery = trpc.localTour.admin.listPackages.useQuery();
  const activePkgId = selectedPackageId ?? packagesQuery.data?.[0]?.id ?? null;

  const pkgConfigQuery =
    trpc.localTour.admin.getPackagePlanningConfig.useQuery(
      { packageId: activePkgId ?? 0 },
      { enabled: Boolean(activePkgId) },
    );

  const [loadedPkgId, setLoadedPkgId] = useState<number | null>(null);
  const [tourMode, setTourMode] = useState<TourMode>("one_day");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [mustVisitIds, setMustVisitIds] = useState<number[]>([]);
  const [travelDate, setTravelDate] = useState(getDefaultFutureDate);
  const [pickupTime, setPickupTime] = useState("07:00");
  const [pickupCity, setPickupCity] = useState("Pune");
  const [pickupLocation, setPickupLocation] = useState(
    "Wakad, Pune",
  );
  const [pickupResolved, setPickupResolved] =
    useState<NormalizedLocation | null>(null);
  const [samePickupAndDrop, setSamePickupAndDrop] = useState(true);
  const [dropCity, setDropCity] = useState("Pune");
  const [dropLocation, setDropLocation] = useState("Wakad, Pune");
  const [dropResolved, setDropResolved] = useState<NormalizedLocation | null>(
    null,
  );
  const [adults, setAdults] = useState("2");
  const [children, setChildren] = useState("0");
  const [seniors, setSeniors] = useState("0");
  const [travelPace, setTravelPace] = useState<TravelPace>("balanced");
  const [mapMode, setMapMode] = useState<"pickup" | "drop" | null>(null);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [result, setResult] = useState<FeasibilityEvaluationResult | null>(
    null,
  );

  if (pkgConfigQuery.data && pkgConfigQuery.data.packageId !== loadedPkgId) {
    setLoadedPkgId(pkgConfigQuery.data.packageId);
    const activeAttrs = pkgConfigQuery.data.attractions.filter(
      (a) => a.attraction.isActive,
    );
    setSelectedIds(activeAttrs.slice(0, 3).map((a) => a.attractionId));
    setMustVisitIds([]);
    const pkgSummary = packagesQuery.data?.find(
      (p) => p.id === pkgConfigQuery.data?.packageId,
    );
    const depCity = pkgSummary?.departureCity || "Pune";
    setPickupCity(depCity);
    setDropCity(depCity);
    setTourMode(
      pkgConfigQuery.data.planningPolicy.oneDaySupported
        ? "one_day"
        : "multi_day",
    );
    setTravelPace(pkgConfigQuery.data.planningPolicy.defaultTravelPace);
    setResult(null);
  }

  const simulateMutation =
    trpc.localTour.admin.simulateFeasibility.useMutation({
      onSuccess: (data) => {
        setResult(data);
        toast.success(
          `Test tour ready: ${data.recommendedDays} Day(s) / ${data.overnightNights} Night(s)`,
        );
      },
      onError: (err) => toast.error(err.message || "Simulation failed."),
    });

  const handleRun = (e: FormEvent) => {
    e.preventDefault();
    if (!activePkgId) return;
    if (selectedIds.length === 0) {
      toast.error("Select at least one attraction to test.");
      return;
    }
    const effectiveDropCity = samePickupAndDrop ? pickupCity : dropCity;
    const effectiveDropLoc = samePickupAndDrop ? pickupLocation : dropLocation;
    const effectiveDropCoords = samePickupAndDrop
      ? pickupResolved
      : dropResolved;

    simulateMutation.mutate({
      packageId: activePkgId,
      selectedAttractionIds: selectedIds,
      mustVisitAttractionIds: mustVisitIds,
      travelDate,
      preferredPickupTime: pickupTime,
      pickupCity: pickupCity.trim() || "Pune",
      pickupLocation: pickupLocation.trim() || "Pune Pickup",
      pickupResolvedLocation: pickupResolved
        ? {
            formattedAddress:
              pickupResolved.formattedAddress ?? pickupResolved.enteredAddress,
            city: pickupResolved.city,
            latitude: pickupResolved.latitude ?? 0,
            longitude: pickupResolved.longitude ?? 0,
            provider: pickupResolved.providerName ?? "ors",
            precision: pickupResolved.precision,
          }
        : null,
      dropCity: effectiveDropCity.trim() || "Pune",
      dropLocation: effectiveDropLoc.trim() || "Pune Drop-off",
      dropResolvedLocation: effectiveDropCoords
        ? {
            formattedAddress:
              effectiveDropCoords.formattedAddress ??
              effectiveDropCoords.enteredAddress,
            city: effectiveDropCoords.city,
            latitude: effectiveDropCoords.latitude ?? 0,
            longitude: effectiveDropCoords.longitude ?? 0,
            provider: effectiveDropCoords.providerName ?? "ors",
            precision: effectiveDropCoords.precision,
          }
        : null,
      adults: Math.max(1, Number.parseInt(adults, 10) || 2),
      children: Math.max(0, Number.parseInt(children, 10) || 0),
      childAges: [],
      seniorCitizens: Math.max(0, Number.parseInt(seniors, 10) || 0),
      travelPace,
      tourMode,
    });
  };

  const handleReset = () => {
    setResult(null);
    setMustVisitIds([]);
    setPickupResolved(null);
    setDropResolved(null);
    setSamePickupAndDrop(true);
  };

  const activeAttractions = (pkgConfigQuery.data?.attractions ?? []).filter(
    (a) => a.attraction.isActive,
  );

  const routingSegments =
    result?.proposedDays.flatMap((d) =>
      d.blocks
        .filter((t) => t.durationMinutes > 0 && t.category !== "sightseeing")
        .map((t, idx) => ({
          key: `${d.dayNumber}-${idx}`,
          day: d.dayNumber,
          label: t.title,
          distanceKm: t.estimatedDistanceKm ?? null,
          minutes: t.durationMinutes,
          source: t.travelEstimateSource ?? "unknown",
        })),
    ) ?? [];

  return (
    <div className="space-y-4">
      <AdminCard className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="rp-admin-heading font-bold text-lg text-[#102A43]">
            Test Tour Planner
          </h2>
          <p className="text-xs text-[#64748B]">
            Administrative schedule &amp; routing simulator. Running tests never
            creates customer enquiries or bookings.
          </p>
        </div>
        <AdminStatusBadge label="Admin Testing Tool" tone="info" />
      </AdminCard>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left 58%: Configuration */}
        <AdminCard className="xl:col-span-7 p-4 sm:p-5">
          <form onSubmit={handleRun} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {!lockPackageSelector && (
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Package
                  </label>
                  <select
                    value={activePkgId ?? ""}
                    onChange={(e) =>
                      onSelectPackageId?.(
                        e.target.value ? Number(e.target.value) : null,
                      )
                    }
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs text-[#102A43]"
                  >
                    {(packagesQuery.data ?? []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Tour Mode
                </label>
                <select
                  value={tourMode}
                  onChange={(e) => setTourMode(e.target.value as TourMode)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs text-[#102A43]"
                >
                  {TOUR_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m === "one_day" ? "One-Day Tour" : "Multi-Day Tour"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Travel Date
                </label>
                <input
                  type="date"
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Pickup Time
                </label>
                <input
                  type="time"
                  value={pickupTime}
                  onChange={(e) => setPickupTime(e.target.value)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Travel Pace
                </label>
                <select
                  value={travelPace}
                  onChange={(e) => setTravelPace(e.target.value as TravelPace)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs text-[#102A43]"
                >
                  {TRAVEL_PACES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Pickup & Drop */}
            <div className="space-y-2.5 border border-[#E2E8F0] rounded-xl p-3 bg-[#F8FAFC]">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Pickup City
                  </label>
                  <input
                    type="text"
                    value={pickupCity}
                    onChange={(e) => setPickupCity(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs"
                  />
                </div>
                <div className="sm:col-span-2 flex gap-2 items-end">
                  <div className="flex-1">
                    <label className="block font-semibold text-[#102A43] mb-1">
                      Pickup Location
                    </label>
                    <input
                      type="text"
                      value={pickupLocation}
                      onChange={(e) => {
                        setPickupLocation(e.target.value);
                        setPickupResolved(null);
                      }}
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setMapMode("pickup")}
                    className="h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#FFF8DD] font-semibold text-[#102A43] inline-flex items-center gap-1 shrink-0"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Map
                  </button>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 font-semibold text-[#102A43]">
                <input
                  type="checkbox"
                  checked={samePickupAndDrop}
                  onChange={(e) => setSamePickupAndDrop(e.target.checked)}
                />
                Same pickup and drop location
              </label>

              {!samePickupAndDrop && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                  <div>
                    <label className="block font-semibold text-[#102A43] mb-1">
                      Drop City
                    </label>
                    <input
                      type="text"
                      value={dropCity}
                      onChange={(e) => setDropCity(e.target.value)}
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2 flex gap-2 items-end">
                    <div className="flex-1">
                      <label className="block font-semibold text-[#102A43] mb-1">
                        Drop Location
                      </label>
                      <input
                        type="text"
                        value={dropLocation}
                        onChange={(e) => {
                          setDropLocation(e.target.value);
                          setDropResolved(null);
                        }}
                        className="w-full h-9 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setMapMode("drop")}
                      className="h-9 px-3 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#FFF8DD] font-semibold text-[#102A43] inline-flex items-center gap-1 shrink-0"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Map
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Travellers */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Adults
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={adults}
                  onChange={(e) => setAdults(e.target.value)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Children
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={children}
                  onChange={(e) => setChildren(e.target.value)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Senior Citizens
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={seniors}
                  onChange={(e) => setSeniors(e.target.value)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                />
              </div>
            </div>

            {/* Attractions Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#102A43]">
                  Select Attractions ({selectedIds.length} selected)
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-[11px] font-semibold text-[#64748B] hover:text-[#102A43]"
                >
                  Clear All
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
                {activeAttractions.map((item) => {
                  const checked = selectedIds.includes(item.attractionId);
                  const mustVisit = mustVisitIds.includes(item.attractionId);
                  return (
                    <div
                      key={item.attractionId}
                      className="px-3 py-2 flex items-center justify-between gap-2 bg-white"
                    >
                      <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            if (checked) {
                              setSelectedIds((prev) =>
                                prev.filter((id) => id !== item.attractionId),
                              );
                              setMustVisitIds((prev) =>
                                prev.filter((id) => id !== item.attractionId),
                              );
                            } else {
                              setSelectedIds((prev) => [
                                ...prev,
                                item.attractionId,
                              ]);
                            }
                          }}
                        />
                        <span className="font-medium text-[#102A43] truncate">
                          {item.attraction.name}
                        </span>
                        <span className="text-[11px] text-[#64748B] shrink-0">
                          ({item.attraction.zone})
                        </span>
                      </label>
                      {checked && (
                        <button
                          type="button"
                          onClick={() =>
                            setMustVisitIds((prev) =>
                              mustVisit
                                ? prev.filter((id) => id !== item.attractionId)
                                : [...prev, item.attractionId],
                            )
                          }
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                            mustVisit
                              ? "bg-[#FFF8DD] border-[#FFC928] text-[#102A43]"
                              : "bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]"
                          }`}
                        >
                          {mustVisit ? "Must-Visit" : "Mark Must-Visit"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={simulateMutation.isPending}
                className="h-10 px-5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] inline-flex items-center gap-1.5"
              >
                {simulateMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                Run Test Tour
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="h-10 px-4 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </form>
        </AdminCard>

        {/* Right 42%: Simulation Results */}
        <div className="xl:col-span-5 space-y-4">
          {!result ? (
            <AdminCard className="p-8 text-center space-y-2">
              <Clock className="w-8 h-8 text-[#64748B] mx-auto" />
              <p className="rp-admin-heading font-bold text-sm text-[#102A43]">
                Ready to simulate
              </p>
              <p className="text-xs text-[#64748B]">
                Configure attractions, pickup location, and pace, then click Run
                Test Tour to inspect the generated schedule and routing details.
              </p>
            </AdminCard>
          ) : (
            <>
              <AdminCard className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="rp-admin-heading font-bold text-sm text-[#102A43]">
                    Simulation Summary
                  </h3>
                  <AdminStatusBadge
                    label={result.feasibilityStatus.replace(/_/g, " ")}
                    tone={
                      result.feasibilityStatus === "comfortable"
                        ? "success"
                        : result.feasibilityStatus ===
                              "overloaded_requires_extension" ||
                            result.feasibilityStatus ===
                              "requires_agency_verification"
                          ? "warning"
                          : "error"
                    }
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-[11px] text-[#64748B]">Duration</p>
                    <p className="font-bold text-[#102A43]">
                      {result.recommendedDays}D / {result.overnightNights}N
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-[11px] text-[#64748B]">Attractions</p>
                    <p className="font-bold text-[#102A43]">
                      {result.scheduledAttractionCount} /{" "}
                      {result.selectedAttractionCount}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-[11px] text-[#64748B]">Total Driving</p>
                    <p className="font-bold text-[#102A43]">
                      {formatMinutesHuman(result.totalDriverDrivingMinutes)}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-[11px] text-[#64748B]">Sightseeing</p>
                    <p className="font-bold text-[#102A43]">
                      {formatMinutesHuman(result.totalVisitMinutes)}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-[11px] text-[#64748B]">Unscheduled</p>
                    <p className="font-bold text-[#102A43]">
                      {result.unscheduledAttractions.length}
                    </p>
                  </div>
                </div>

                {result.warnings.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {result.warnings.map((w, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-[#FFFBEB] border border-amber-200 px-3 py-2 text-xs text-[#92400E] flex items-start gap-2"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{w.message}</span>
                      </div>
                    ))}
                  </div>
                )}
              </AdminCard>

              {/* Day-Wise Timeline */}
              {result.proposedDays.map((day) => (
                <AdminCard key={day.dayNumber} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <h4 className="rp-admin-heading font-bold text-[#102A43]">
                      Day {day.dayNumber} — {day.date}
                    </h4>
                    <span className="text-[#64748B]">
                      {day.startTime} – {day.endTime} • Duty{" "}
                      {formatMinutesHuman(day.driverDutyMinutes)}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {day.blocks.map((step, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#102A43] truncate">
                            {step.title}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {step.startTime}–{step.endTime}
                            {step.estimatedDistanceKm != null
                              ? ` • ${step.estimatedDistanceKm} km`
                              : ""}
                          </p>
                        </div>
                        <span className="text-[11px] font-semibold text-[#475569] shrink-0">
                          {step.durationMinutes}m
                        </span>
                      </div>
                    ))}
                  </div>
                </AdminCard>
              ))}

              {/* Travel Calculation Details */}
              <AdminCard className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setDiagnosticsOpen((v) => !v)}
                  aria-expanded={diagnosticsOpen}
                  className="w-full px-4 py-3 flex items-center justify-between bg-[#F8FAFC] text-xs font-bold text-[#102A43]"
                >
                  <span>Travel Calculation Details</span>
                  {diagnosticsOpen ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>
                {diagnosticsOpen && (
                  <div className="p-4 space-y-2 text-xs">
                    {routingSegments.length === 0 ? (
                      <p className="text-[#64748B]">
                        No travel segments recorded.
                      </p>
                    ) : (
                      routingSegments.map((seg) => (
                        <div
                          key={seg.key}
                          className="border border-[#E2E8F0] rounded-xl p-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#102A43] truncate">
                              Day {seg.day}: {seg.label}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {mapAdminRoutingSourceLabel(seg.source)}
                              {seg.distanceKm != null
                                ? ` • ${seg.distanceKm} km`
                                : ""}
                            </p>
                          </div>
                          <span className="font-bold text-[#102A43] shrink-0">
                            {seg.minutes}m
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </AdminCard>
            </>
          )}
        </div>
      </div>

      {mapMode && (
        <Suspense fallback={null}>
          <LazyLocationMapPicker
            label={
              mapMode === "pickup"
                ? "Select Test Pickup Location"
                : "Select Test Drop Location"
            }
            cityBias={mapMode === "pickup" ? pickupCity : dropCity}
            initialLocation={
              mapMode === "pickup" ? pickupResolved : dropResolved
            }
            onConfirm={(loc) => {
              if (mapMode === "pickup") {
                setPickupLocation(loc.formattedAddress || "Pinned Pickup");
                setPickupResolved(loc);
              } else {
                setDropLocation(loc.formattedAddress || "Pinned Drop");
                setDropResolved(loc);
              }
              setMapMode(null);
            }}
            onClose={() => setMapMode(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
