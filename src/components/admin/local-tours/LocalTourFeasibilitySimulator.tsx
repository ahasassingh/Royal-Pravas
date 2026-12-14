import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import {
  TRAVEL_PACES,
  type FeasibilityEvaluationResult,
  type TravelPace,
} from "../../../../contracts/local-tour-customizer";
import { AlertTriangle, Calendar, CheckCircle2, Clock, Play } from "lucide-react";

interface LocalTourFeasibilitySimulatorProps {
  selectedPackageId: number | null;
  onSelectPackageId: (id: number | null) => void;
}

function getDefaultFutureDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().slice(0, 10);
}

export default function LocalTourFeasibilitySimulator({
  selectedPackageId,
  onSelectPackageId,
}: LocalTourFeasibilitySimulatorProps) {
  const packagesQuery = trpc.localTour.admin.listPackages.useQuery();
  const activePkgId = selectedPackageId ?? packagesQuery.data?.[0]?.id ?? null;

  const pkgConfigQuery =
    trpc.localTour.admin.getPackagePlanningConfig.useQuery(
      { packageId: activePkgId ?? 0 },
      { enabled: Boolean(activePkgId) },
    );

  const [loadedPkgId, setLoadedPkgId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [mustVisitIds, setMustVisitIds] = useState<number[]>([]);
  const [travelDate, setTravelDate] = useState(getDefaultFutureDate);
  const [pickupTime, setPickupTime] = useState("07:00");
  const [pickupCity, setPickupCity] = useState("Pune");
  const [pickupLocation, setPickupLocation] = useState("Pune Station / Home Pickup");
  const [dropCity, setDropCity] = useState("Pune");
  const [dropLocation, setDropLocation] = useState("Pune Drop-off");
  const [adults, setAdults] = useState("2");
  const [children, setChildren] = useState("0");
  const [seniors, setSeniors] = useState("0");
  const [travelPace, setTravelPace] = useState<TravelPace>("balanced");
  const [result, setResult] = useState<FeasibilityEvaluationResult | null>(null);

  if (pkgConfigQuery.data && pkgConfigQuery.data.packageId !== loadedPkgId) {
    setLoadedPkgId(pkgConfigQuery.data.packageId);
    const activeAttrs = pkgConfigQuery.data.attractions.filter(
      (a) => a.attraction.isActive,
    );
    const defaults = activeAttrs
      .filter((a) => a.isDefaultSelected)
      .map((a) => a.attractionId);
    setSelectedIds(
      defaults.length > 0
        ? defaults
        : activeAttrs.slice(0, 3).map((a) => a.attractionId),
    );
    setMustVisitIds([]);
    const pkgSummary = packagesQuery.data?.find(
      (p) => p.id === pkgConfigQuery.data?.packageId,
    );
    setPickupCity(pkgSummary?.departureCity || "Pune");
    setDropCity(pkgSummary?.departureCity || "Pune");
    setTravelPace(pkgConfigQuery.data.planningPolicy.defaultTravelPace);
    setResult(null);
  }

  const simulateMutation =
    trpc.localTour.admin.simulateFeasibility.useMutation({
      onSuccess: (data) => {
        setResult(data);
        toast.success(
          `Simulation complete: ${data.recommendedDays} Day(s) / ${data.overnightNights} Night(s)`,
        );
      },
      onError: (err) => toast.error(err.message),
    });

  function toggleAttraction(id: number) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        setMustVisitIds((m) => m.filter((x) => x !== id));
        return prev.filter((x) => x !== id);
      }
      return [...prev, id];
    });
  }

  function toggleMustVisit(id: number) {
    if (!selectedIds.includes(id)) {
      setSelectedIds((prev) => [...prev, id]);
    }
    setMustVisitIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function handleRun(e: FormEvent) {
    e.preventDefault();
    if (!activePkgId) return;
    if (selectedIds.length === 0) {
      toast.error("Select at least one attraction to simulate.");
      return;
    }
    simulateMutation.mutate({
      packageId: activePkgId,
      selectedAttractionIds: selectedIds,
      mustVisitAttractionIds: mustVisitIds,
      travelDate,
      preferredPickupTime: pickupTime,
      pickupCity,
      pickupLocation,
      dropCity,
      dropLocation,
      adults: Math.max(1, Number(adults) || 1),
      children: Math.max(0, Number(children) || 0),
      seniorCitizens: Math.max(0, Number(seniors) || 0),
      travelPace,
    });
  }

  const statusBadgeColor: Record<string, string> = {
    comfortable: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30",
    overloaded_requires_extension:
      "bg-amber-500/20 text-amber-300 border-amber-400/30",
    requires_agency_verification:
      "bg-blue-500/20 text-blue-300 border-blue-400/30",
    custom_planning_required:
      "bg-purple-500/20 text-purple-300 border-purple-400/30",
    infeasible: "bg-red-500/20 text-red-300 border-red-400/30",
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleRun}
        className="bg-[#2B2D42]/40 border border-white/10 rounded-2xl p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Deterministic Feasibility Simulator
            </h2>
            <p className="text-xs text-gray-300 mt-0.5">
              Evaluates day-wise schedules, travel estimates, comfort limits, and
              driver duty without persisting customer enquiries.
            </p>
          </div>
          <select
            value={activePkgId ?? ""}
            onChange={(e) => onSelectPackageId(Number(e.target.value) || null)}
            className="bg-[#001233] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white"
          >
            {(packagesQuery.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.isCustomizable ? "Customizable" : "Fixed"})
              </option>
            ))}
          </select>
        </div>

        {/* Attractions checklist */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-gray-300">
            Select Attractions ({selectedIds.length} selected)
          </p>
          {pkgConfigQuery.data?.attractions.length ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {pkgConfigQuery.data.attractions.map((m) => {
                const isSel = selectedIds.includes(m.attractionId);
                const isMust = mustVisitIds.includes(m.attractionId);
                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 border text-xs ${
                      isSel
                        ? "bg-[#FFD60A]/10 border-[#FFD60A]/40 text-white"
                        : "bg-[#001233]/60 border-white/10 text-gray-300"
                    }`}
                  >
                    <label className="flex items-center gap-2 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        disabled={!m.attraction.isActive}
                        checked={isSel}
                        onChange={() => toggleAttraction(m.attractionId)}
                        className="accent-[#FFD60A]"
                      />
                      <span>
                        {m.attraction.name} ({m.attraction.zone},{" "}
                        {m.visitDurationOverrideMinutes ??
                          m.attraction.estimatedVisitMinutes}
                        m)
                        {!m.attraction.isActive ? " [Inactive]" : ""}
                      </span>
                    </label>
                    <button
                      type="button"
                      disabled={!m.attraction.isActive}
                      onClick={() => toggleMustVisit(m.attractionId)}
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        isMust
                          ? "bg-[#FFD60A] text-[#001233]"
                          : "bg-white/10 text-gray-300"
                      }`}
                    >
                      Must Visit
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-gray-400">
              No attractions mapped to this package yet. Map attractions in Package &amp; Policies first.
            </p>
          )}
        </div>

        {/* Trip & Traveller Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-gray-300 mb-1">Travel Date</label>
            <input
              type="date"
              required
              value={travelDate}
              onChange={(e) => setTravelDate(e.target.value)}
              className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-gray-300 mb-1">Pickup Time</label>
            <input
              type="time"
              required
              value={pickupTime}
              onChange={(e) => setPickupTime(e.target.value)}
              className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-gray-300 mb-1">Travel Pace</label>
            <select
              value={travelPace}
              onChange={(e) => setTravelPace(e.target.value as TravelPace)}
              className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
            >
              {TRAVEL_PACES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-gray-300 mb-1">Adults</label>
              <input
                type="number"
                min={1}
                value={adults}
                onChange={(e) => setAdults(e.target.value)}
                className="w-full bg-[#001233] border border-white/15 rounded-xl px-2 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-gray-300 mb-1">Children</label>
              <input
                type="number"
                min={0}
                value={children}
                onChange={(e) => setChildren(e.target.value)}
                className="w-full bg-[#001233] border border-white/15 rounded-xl px-2 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-gray-300 mb-1">Seniors</label>
              <input
                type="number"
                min={0}
                value={seniors}
                onChange={(e) => setSeniors(e.target.value)}
                className="w-full bg-[#001233] border border-white/15 rounded-xl px-2 py-2 text-white"
              />
            </div>
          </div>

          <input
            type="text"
            required
            value={pickupCity}
            onChange={(e) => setPickupCity(e.target.value)}
            placeholder="Pickup City"
            className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
          />
          <input
            type="text"
            required
            value={pickupLocation}
            onChange={(e) => setPickupLocation(e.target.value)}
            placeholder="Pickup Location"
            className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
          />
          <input
            type="text"
            required
            value={dropCity}
            onChange={(e) => setDropCity(e.target.value)}
            placeholder="Drop City"
            className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
          />
          <input
            type="text"
            required
            value={dropLocation}
            onChange={(e) => setDropLocation(e.target.value)}
            placeholder="Drop Location"
            className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={simulateMutation.isPending || selectedIds.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFD60A] text-[#001233] text-xs font-bold disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {simulateMutation.isPending
              ? "Simulating..."
              : "Run Feasibility Simulation"}
          </button>
        </div>
      </form>

      {/* Simulation Output */}
      {result && (
        <div className="space-y-4">
          <div className="bg-[#2B2D42]/40 border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${
                    statusBadgeColor[result.feasibilityStatus] ??
                    "bg-white/10 text-white"
                  }`}
                >
                  {result.feasibilityStatus}
                </span>
                <span className="text-sm font-bold text-white">
                  {result.recommendedDays} Day(s) / {result.overnightNights}{" "}
                  Night(s)
                </span>
              </div>
              <span className="text-[11px] font-mono text-gray-300">
                Fingerprint: {result.itineraryFingerprint} ({result.executionTimeMs}ms)
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
              <div className="bg-[#001233]/70 rounded-xl p-3">
                <p className="text-gray-400">Attractions</p>
                <p className="text-white font-bold mt-0.5">
                  {result.scheduledAttractionCount} / {result.selectedAttractionCount}
                </p>
              </div>
              <div className="bg-[#001233]/70 rounded-xl p-3">
                <p className="text-gray-400">Customer Duration</p>
                <p className="text-white font-bold mt-0.5">
                  {result.totalCustomerDurationMinutes} mins
                </p>
              </div>
              <div className="bg-[#001233]/70 rounded-xl p-3">
                <p className="text-gray-400">Driver Duty / Driving</p>
                <p className="text-white font-bold mt-0.5">
                  {result.totalDriverDutyMinutes}m / {result.totalDriverDrivingMinutes}m
                </p>
              </div>
              <div className="bg-[#001233]/70 rounded-xl p-3">
                <p className="text-gray-400">Confidence</p>
                <p className="text-white font-bold mt-0.5">
                  {result.estimationConfidence}
                </p>
              </div>
              <div className="bg-[#001233]/70 rounded-xl p-3">
                <p className="text-gray-400">Agency Verification</p>
                <p className="text-white font-bold mt-0.5">
                  {result.agencyVerificationRequired ? "Required" : "Not Needed"}
                </p>
              </div>
            </div>

            {result.reasonsForAdditionalDays.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-400/25 rounded-xl p-3 text-xs text-amber-200 space-y-1">
                <p className="font-bold">Reasons for Multi-Day Extension:</p>
                {result.reasonsForAdditionalDays.map((r, i) => (
                  <p key={i}>• {r}</p>
                ))}
              </div>
            )}

            {result.warnings.length > 0 && (
              <div className="bg-blue-500/10 border border-blue-400/25 rounded-xl p-3 text-xs text-blue-200 space-y-1">
                <p className="font-bold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Warnings &amp; Policy Notes:
                </p>
                {result.warnings.map((w, i) => (
                  <p key={i}>
                    • [{w.severity}] {w.message}
                  </p>
                ))}
              </div>
            )}

            {result.unscheduledAttractions.length > 0 && (
              <div className="bg-red-500/10 border border-red-400/25 rounded-xl p-3 text-xs text-red-200 space-y-1">
                <p className="font-bold">Unscheduled Attractions:</p>
                {result.unscheduledAttractions.map((u) => (
                  <p key={u.attractionId}>
                    • {u.name} ({u.reasonCode}): {u.reason}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Day-wise proposed blocks */}
          <div className="space-y-3">
            {result.proposedDays.map((day) => (
              <div
                key={day.dayNumber}
                className="bg-[#2B2D42]/40 border border-white/10 rounded-2xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[#FFD60A]" />
                      {day.title} ({day.date})
                    </h3>
                    <p className="text-xs text-gray-300 mt-0.5">
                      {day.startTime} – {day.endTime} • {day.attractionCount}{" "}
                      attractions • Visit {day.visitMinutes}m • Travel{" "}
                      {day.travelMinutes}m • Breaks {day.breakMinutes}m • Driver
                      Duty {day.driverDutyMinutes}m (Drive {day.driverDrivingMinutes}m)
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {day.overnightStayRequired
                      ? `Overnight: ${day.overnightZone}`
                      : "Tour Concludes"}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {day.blocks.map((b) => (
                    <div
                      key={b.order}
                      className="flex flex-wrap items-center justify-between gap-2 bg-[#001233]/70 rounded-lg px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <Clock className="w-3 h-3 text-[#FFD60A]" />
                        <span className="font-mono text-gray-300">
                          {b.startTime}–{b.endTime}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] uppercase text-gray-200">
                          {b.category}
                        </span>
                        <span className="text-white font-medium">{b.title}</span>
                      </div>
                      <span className="text-gray-400">
                        {b.durationMinutes}m
                        {b.travelEstimateSource
                          ? ` • ${b.travelEstimateSource}`
                          : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
