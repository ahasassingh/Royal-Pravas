import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import ImageUrlField from "./ImageUrlField";
import LocalTourFeasibilitySimulator from "./LocalTourFeasibilitySimulator";
import {
  formatInrFromPaise,
  paiseToRupeesInput,
  rupeesToPaise,
} from "./utils";
import {
  ATTRACTION_CATEGORIES,
  DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  RECOMMENDED_VISIT_TIMES,
  TRAVEL_ESTIMATE_SOURCES,
  TRAVEL_PACES,
  TRAVEL_VERIFICATION_STATUSES,
  WALKING_INTENSITIES,
  WEEKLY_CLOSURE_DAYS,
  type AttractionCategory,
  type LocalTourPlanningPolicy,
  type OpeningHoursMode,
  type RecommendedVisitTime,
  type TravelEstimateSource,
  type TravelPace,
  type TravelVerificationStatus,
  type WalkingIntensity,
  type WeeklyClosureDay,
} from "../../../../contracts/local-tour-customizer";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Pencil,
  Play,
  Plus,
  Route,
  Search,
  Settings,
  Trash2,
  X,
} from "lucide-react";

type SubTab = "catalogue" | "package_config" | "travel_matrix" | "simulator";

interface LocalTourAttractionsManagerProps {
  selectedPackageId: number | null;
  onSelectPackageId: (id: number | null) => void;
}

export default function LocalTourAttractionsManager({
  selectedPackageId,
  onSelectPackageId,
}: LocalTourAttractionsManagerProps) {
  const [subTab, setSubTab] = useState<SubTab>("catalogue");
  const utils = trpc.useUtils();
  const locationDiagQuery =
    trpc.localTour.admin.getLocationDiagnostics.useQuery();
  const runLocationDiagMutation =
    trpc.localTour.admin.runLocationDiagnostics.useMutation({
      onSuccess: (data) => {
        const passed = data.checks.filter((c) => c.ok).length;
        toast.success(
          `Location diagnostics complete: ${passed}/${data.checks.length} checks passed.`,
        );
      },
      onError: (err) => {
        toast.error(err.message || "Failed to run location diagnostics");
      },
    });

  // =========================================================================
  // SUB-TAB 1: DESTINATION-LEVEL ATTRACTION CATALOGUE
  // =========================================================================
  const [destFilter, setDestFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [coordFilter, setCoordFilter] = useState<
    "all" | "missing" | "needs_review" | "agency_verified" | "road_access"
  >("all");
  const [coordModalAttr, setCoordModalAttr] = useState<{
    id: number;
    name: string;
    destination: string;
    latitude: string;
    longitude: string;
    coordinateSource: string;
    coordinateVerificationStatus: "unverified" | "needs_review" | "agency_verified";
    roadAccessible: boolean;
    roadAccessLabel: string;
    roadAccessLatitude: string;
    roadAccessLongitude: string;
    sameStopGroupKey: string;
  } | null>(null);
  const [foundCandidates, setFoundCandidates] = useState<
    Array<{
      source: string;
      label: string;
      latitude: number;
      longitude: number;
      providerId: string | null;
    }>
  >([]);
  const [editingAttrId, setEditingAttrId] = useState<number | null>(null);
  const [attrDest, setAttrDest] = useState("Mumbai");
  const [attrName, setAttrName] = useState("");
  const [attrShortDesc, setAttrShortDesc] = useState("");
  const [attrImage, setAttrImage] = useState("");
  const [attrZone, setAttrZone] = useState("");
  const [attrLat, setAttrLat] = useState("");
  const [attrLng, setAttrLng] = useState("");
  const [attrDurationMins, setAttrDurationMins] = useState("60");
  const [attrHoursMode, setAttrHoursMode] =
    useState<OpeningHoursMode>("unknown");
  const [attrOpenTime, setAttrOpenTime] = useState("09:00");
  const [attrCloseTime, setAttrCloseTime] = useState("18:00");
  const [attrClosures, setAttrClosures] = useState<WeeklyClosureDay[]>([]);
  const [attrFeeInr, setAttrFeeInr] = useState("");
  const [attrCategory, setAttrCategory] =
    useState<AttractionCategory>("heritage");
  const [attrAccessibility, setAttrAccessibility] = useState("");
  const [attrWalking, setAttrWalking] = useState<WalkingIntensity>("moderate");
  const [attrBestTime, setAttrBestTime] =
    useState<RecommendedVisitTime>("anytime");
  const [attrActive, setAttrActive] = useState(true);

  const attractionsQuery = trpc.localTour.admin.listAttractions.useQuery({
    destination: destFilter.trim() || undefined,
    search: searchTerm.trim() || undefined,
    includeInactive: true,
  });

  const coverageQuery =
    trpc.localTour.admin.getCoordinateCoverageReport.useQuery();

  const searchCandidatesMutation =
    trpc.localTour.admin.searchAttractionCoordinateCandidates.useMutation({
      onSuccess: (res) => {
        setFoundCandidates(res.candidates);
        if (res.candidates.length === 0) {
          toast.info("No automatic coordinate candidates found.");
        }
      },
      onError: (err) => toast.error(err.message),
    });

  const updateCoordsMutation =
    trpc.localTour.admin.updateAttractionCoordinates.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.listAttractions.invalidate(),
          utils.localTour.admin.getCoordinateCoverageReport.invalidate(),
        ]);
        toast.success("Attraction coordinates updated.");
        setCoordModalAttr(null);
        setFoundCandidates([]);
      },
      onError: (err) => toast.error(err.message),
    });

  const clearCoordsMutation =
    trpc.localTour.admin.clearAttractionCoordinates.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.listAttractions.invalidate(),
          utils.localTour.admin.getCoordinateCoverageReport.invalidate(),
        ]);
        toast.success("Attraction coordinates cleared.");
        setCoordModalAttr(null);
      },
      onError: (err) => toast.error(err.message),
    });

  const createAttrMutation = trpc.localTour.admin.createAttraction.useMutation({
    onSuccess: async () => {
      await utils.localTour.admin.listAttractions.invalidate();
      toast.success("Attraction created in destination catalogue.");
      resetAttrForm();
    },
    onError: (err) => toast.error(err.message),
  });

  const updateAttrMutation = trpc.localTour.admin.updateAttraction.useMutation({
    onSuccess: async () => {
      await utils.localTour.admin.listAttractions.invalidate();
      await utils.localTour.admin.getPackagePlanningConfig.invalidate();
      toast.success("Attraction updated.");
      resetAttrForm();
    },
    onError: (err) => toast.error(err.message),
  });

  const toggleAttrActiveMutation =
    trpc.localTour.admin.setAttractionActive.useMutation({
      onSuccess: async () => {
        await utils.localTour.admin.listAttractions.invalidate();
        toast.success("Attraction status updated.");
      },
      onError: (err) => toast.error(err.message),
    });

  function resetAttrForm() {
    setEditingAttrId(null);
    setAttrName("");
    setAttrShortDesc("");
    setAttrImage("");
    setAttrZone("");
    setAttrLat("");
    setAttrLng("");
    setAttrDurationMins("60");
    setAttrHoursMode("unknown");
    setAttrOpenTime("09:00");
    setAttrCloseTime("18:00");
    setAttrClosures([]);
    setAttrFeeInr("");
    setAttrCategory("heritage");
    setAttrAccessibility("");
    setAttrWalking("moderate");
    setAttrBestTime("anytime");
    setAttrActive(true);
  }

  function handleSaveAttraction(e: FormEvent) {
    e.preventDefault();
    try {
      const feePaise = attrFeeInr.trim()
        ? rupeesToPaise(attrFeeInr.trim())
        : null;
      const lat = attrLat.trim() ? Number(attrLat) : null;
      const lng = attrLng.trim() ? Number(attrLng) : null;

      const payload = {
        destination: attrDest.trim(),
        name: attrName.trim(),
        shortDescription: attrShortDesc.trim(),
        images: attrImage.trim() ? [attrImage.trim()] : [],
        zone: attrZone.trim(),
        latitude: lat,
        longitude: lng,
        estimatedVisitMinutes: Number(attrDurationMins) || 60,
        openingHoursMode: attrHoursMode,
        openingTime: attrHoursMode === "fixed_hours" ? attrOpenTime : null,
        closingTime: attrHoursMode === "fixed_hours" ? attrCloseTime : null,
        weeklyClosureDays: attrClosures,
        indicativeEntryFeePaise: feePaise,
        category: attrCategory,
        accessibilityInfo: attrAccessibility.trim() || null,
        walkingIntensity: attrWalking,
        recommendedVisitTime: attrBestTime,
        isActive: attrActive,
      };

      if (editingAttrId !== null) {
        updateAttrMutation.mutate({ id: editingAttrId, ...payload });
      } else {
        createAttrMutation.mutate(payload);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid attraction.");
    }
  }

  // =========================================================================
  // SUB-TAB 2: PACKAGE ATTRACTIONS & PLANNING POLICY
  // =========================================================================
  const packagesQuery = trpc.localTour.admin.listPackages.useQuery();
  const activePkgId =
    selectedPackageId ?? packagesQuery.data?.[0]?.id ?? null;

  const pkgConfigQuery =
    trpc.localTour.admin.getPackagePlanningConfig.useQuery(
      { packageId: activePkgId ?? 0 },
      { enabled: Boolean(activePkgId) },
    );

  const [policyDraft, setPolicyDraft] = useState<LocalTourPlanningPolicy>(
    DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  );
  const [isCustomizableDraft, setIsCustomizableDraft] = useState(false);
  const [maxDaysDraft, setMaxDaysDraft] = useState(5);
  const [loadedPkgId, setLoadedPkgId] = useState<number | null>(null);

  if (pkgConfigQuery.data && pkgConfigQuery.data.packageId !== loadedPkgId) {
    setLoadedPkgId(pkgConfigQuery.data.packageId);
    setPolicyDraft(pkgConfigQuery.data.planningPolicy);
    setIsCustomizableDraft(pkgConfigQuery.data.isCustomizable);
    setMaxDaysDraft(pkgConfigQuery.data.maxDurationDays);
  }

  const [assignAttrId, setAssignAttrId] = useState<string>("");
  const [assignDefaultSelected, setAssignDefaultSelected] = useState(false);
  const [assignOverrideMins, setAssignOverrideMins] = useState("");

  const updatePolicyMutation =
    trpc.localTour.admin.updatePackagePlanningConfig.useMutation({
      onSuccess: async () => {
        await utils.localTour.admin.getPackagePlanningConfig.invalidate();
        toast.success("Package planning policy saved.");
      },
      onError: (err) => toast.error(err.message),
    });

  const assignAttrMutation =
    trpc.localTour.admin.assignAttractionToPackage.useMutation({
      onSuccess: async () => {
        await utils.localTour.admin.getPackagePlanningConfig.invalidate();
        toast.success("Attraction assigned to package.");
        setAssignAttrId("");
        setAssignOverrideMins("");
        setAssignDefaultSelected(false);
      },
      onError: (err) => toast.error(err.message),
    });

  const updatePkgAttrMutation =
    trpc.localTour.admin.updatePackageAttraction.useMutation({
      onSuccess: async () => {
        await utils.localTour.admin.getPackagePlanningConfig.invalidate();
        toast.success("Package attraction setting updated.");
      },
      onError: (err) => toast.error(err.message),
    });

  const removePkgAttrMutation =
    trpc.localTour.admin.removeAttractionFromPackage.useMutation({
      onSuccess: async () => {
        await utils.localTour.admin.getPackagePlanningConfig.invalidate();
        toast.success("Removed attraction from package (master record kept).");
      },
      onError: (err) => toast.error(err.message),
    });

  const reorderPkgAttrsMutation =
    trpc.localTour.admin.reorderPackageAttractions.useMutation({
      onSuccess: async () => {
        await utils.localTour.admin.getPackagePlanningConfig.invalidate();
      },
      onError: (err) => toast.error(err.message),
    });

  // =========================================================================
  // SUB-TAB 3: DIRECTIONAL ZONE-TO-ZONE TRAVEL-TIME MATRIX
  // =========================================================================
  const [matrixDestFilter, setMatrixDestFilter] = useState("");
  const [ttDest, setTtDest] = useState("Mumbai");
  const [ttFromZone, setTtFromZone] = useState("");
  const [ttToZone, setTtToZone] = useState("");
  const [ttMinutes, setTtMinutes] = useState("30");
  const [ttDistanceKm, setTtDistanceKm] = useState("");
  const [ttSource, setTtSource] =
    useState<TravelEstimateSource>("admin_configured");
  const [ttVerification, setTtVerification] =
    useState<TravelVerificationStatus>("unverified");
  const [ttNotes, setTtNotes] = useState("");

  const travelTimesQuery = trpc.localTour.admin.listZoneTravelTimes.useQuery({
    destination: matrixDestFilter.trim() || undefined,
  });

  const upsertTravelTimeMutation =
    trpc.localTour.admin.upsertZoneTravelTime.useMutation({
      onSuccess: async () => {
        await utils.localTour.admin.listZoneTravelTimes.invalidate();
        toast.success("Zone travel-time estimate saved.");
        setTtFromZone("");
        setTtToZone("");
        setTtDistanceKm("");
        setTtNotes("");
      },
      onError: (err) => toast.error(err.message),
    });

  const deleteTravelTimeMutation =
    trpc.localTour.admin.deleteZoneTravelTime.useMutation({
      onSuccess: async () => {
        await utils.localTour.admin.listZoneTravelTimes.invalidate();
        toast.success("Travel-time entry deleted.");
      },
      onError: (err) => toast.error(err.message),
    });

  // Intercity corridor travel times (e.g. Pune -> Mumbai)
  const [icOriginCity, setIcOriginCity] = useState("Pune");
  const [icDestination, setIcDestination] = useState("Mumbai");
  const [icEntryZone, setIcEntryZone] = useState("");
  const [icMinutes, setIcMinutes] = useState("180");
  const [icDistanceKm, setIcDistanceKm] = useState("150");
  const [icSource, setIcSource] =
    useState<TravelEstimateSource>("admin_configured");
  const [icVerification, setIcVerification] =
    useState<TravelVerificationStatus>("unverified");
  const [icNotes, setIcNotes] = useState("");

  const intercityTravelTimesQuery =
    trpc.localTour.admin.listIntercityTravelTimes.useQuery({
      destination: matrixDestFilter.trim() || undefined,
    });

  const upsertIntercityMutation =
    trpc.localTour.admin.upsertIntercityTravelTime.useMutation({
      onSuccess: async () => {
        await utils.localTour.admin.listIntercityTravelTimes.invalidate();
        toast.success("Intercity travel-time estimate saved.");
        setIcEntryZone("");
        setIcNotes("");
      },
      onError: (err) => toast.error(err.message),
    });

  const deleteIntercityMutation =
    trpc.localTour.admin.deleteIntercityTravelTime.useMutation({
      onSuccess: async () => {
        await utils.localTour.admin.listIntercityTravelTimes.invalidate();
        toast.success("Intercity travel-time entry deleted.");
      },
      onError: (err) => toast.error(err.message),
    });

  const sameDestAttractions = (attractionsQuery.data ?? []).filter((a) =>
    pkgConfigQuery.data
      ? a.destinationKey === pkgConfigQuery.data.destinationKey
      : true,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">
            Attractions, Policies &amp; Travel Matrix
          </h1>
          <p className="text-xs text-[#CED0CE]/75 mt-1">
            Phase LT-C2: Manage reusable destination attractions, package
            policies, travel-time matrices, and run feasibility simulations.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: "catalogue" as const, label: "Attraction Catalogue", icon: Compass },
            { id: "package_config" as const, label: "Package & Policies", icon: Settings },
            { id: "travel_matrix" as const, label: "Travel-Time Matrix", icon: Route },
            { id: "simulator" as const, label: "Feasibility Simulator", icon: Play },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  active
                    ? "bg-[#FFD60A] text-[#001233] border-[#FFD60A]"
                    : "bg-[#2B2D42]/40 text-[#CED0CE] border-white/10 hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* SUB-TAB 4: PHASE LT-C2 DETERMINISTIC FEASIBILITY SIMULATOR          */}
      {/* =================================================================== */}
      {subTab === "simulator" && (
        <LocalTourFeasibilitySimulator
          selectedPackageId={selectedPackageId}
          onSelectPackageId={onSelectPackageId}
        />
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 1: DESTINATION-LEVEL ATTRACTION CATALOGUE                   */}
      {/* =================================================================== */}
      {subTab === "catalogue" && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveAttraction}
            className="bg-[#2B2D42]/30 border border-white/10 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#FFD60A]">
                {editingAttrId !== null
                  ? "Edit Destination Attraction"
                  : "Add Destination Attraction"}
              </h2>
              {editingAttrId !== null && (
                <button
                  type="button"
                  onClick={resetAttrForm}
                  className="text-xs text-gray-300 hover:text-white inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-gray-300 mb-1">
                  Destination *
                </label>
                <input
                  type="text"
                  required
                  value={attrDest}
                  onChange={(e) => setAttrDest(e.target.value)}
                  placeholder="e.g. Mumbai, Mahabaleshwar"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-300 mb-1">
                  Attraction Name *
                </label>
                <input
                  type="text"
                  required
                  value={attrName}
                  onChange={(e) => setAttrName(e.target.value)}
                  placeholder="e.g. Gateway of India"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-300 mb-1">
                  Geographical Zone *
                </label>
                <input
                  type="text"
                  required
                  value={attrZone}
                  onChange={(e) => setAttrZone(e.target.value)}
                  placeholder="e.g. Colaba / South Mumbai"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-300 mb-1">
                  Visit Duration (mins) *
                </label>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  required
                  value={attrDurationMins}
                  onChange={(e) => setAttrDurationMins(e.target.value)}
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs text-gray-300 mb-1">
                  Short Description *
                </label>
                <input
                  type="text"
                  required
                  value={attrShortDesc}
                  onChange={(e) => setAttrShortDesc(e.target.value)}
                  placeholder="Concise sightseeing summary..."
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-300 mb-1">
                  Latitude (-90..90)
                </label>
                <input
                  type="number"
                  step="any"
                  value={attrLat}
                  onChange={(e) => setAttrLat(e.target.value)}
                  placeholder="18.9220"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-300 mb-1">
                  Longitude (-180..180)
                </label>
                <input
                  type="number"
                  step="any"
                  value={attrLng}
                  onChange={(e) => setAttrLng(e.target.value)}
                  placeholder="72.8347"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-gray-300 mb-1">
                  Category
                </label>
                <select
                  value={attrCategory}
                  onChange={(e) =>
                    setAttrCategory(e.target.value as AttractionCategory)
                  }
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                >
                  {ATTRACTION_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-300 mb-1">
                  Walking Intensity
                </label>
                <select
                  value={attrWalking}
                  onChange={(e) =>
                    setAttrWalking(e.target.value as WalkingIntensity)
                  }
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                >
                  {WALKING_INTENSITIES.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-300 mb-1">
                  Recommended Visit Time
                </label>
                <select
                  value={attrBestTime}
                  onChange={(e) =>
                    setAttrBestTime(e.target.value as RecommendedVisitTime)
                  }
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                >
                  {RECOMMENDED_VISIT_TIMES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-300 mb-1">
                  Indicative Entry Fee (INR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={attrFeeInr}
                  onChange={(e) => setAttrFeeInr(e.target.value)}
                  placeholder="Optional"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-gray-300 mb-1">
                  Opening Hours Mode
                </label>
                <select
                  value={attrHoursMode}
                  onChange={(e) =>
                    setAttrHoursMode(e.target.value as OpeningHoursMode)
                  }
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="unknown">Unknown / Verify Locally</option>
                  <option value="open_24_hours">Open 24 Hours</option>
                  <option value="fixed_hours">Fixed Opening Hours</option>
                </select>
              </div>

              {attrHoursMode === "fixed_hours" && (
                <>
                  <div>
                    <label className="block text-xs text-gray-300 mb-1">
                      Opening Time (HH:MM)
                    </label>
                    <input
                      type="time"
                      value={attrOpenTime}
                      onChange={(e) => setAttrOpenTime(e.target.value)}
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-300 mb-1">
                      Closing Time (HH:MM)
                    </label>
                    <input
                      type="time"
                      value={attrCloseTime}
                      onChange={(e) => setAttrCloseTime(e.target.value)}
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                </>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs text-gray-300 mb-1">
                  Accessibility Information
                </label>
                <input
                  type="text"
                  value={attrAccessibility}
                  onChange={(e) => setAttrAccessibility(e.target.value)}
                  placeholder="Wheelchair ramp, steps, senior-friendly..."
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-gray-300 mb-1.5">
                Weekly Closure Days
              </label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKLY_CLOSURE_DAYS.map((day) => {
                  const selected = attrClosures.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() =>
                        setAttrClosures((prev) =>
                          prev.includes(day)
                            ? prev.filter((d) => d !== day)
                            : [...prev, day],
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] border capitalize ${
                        selected
                          ? "bg-red-500/20 border-red-400 text-red-200"
                          : "bg-[#001233] border-white/15 text-gray-300"
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <ImageUrlField
              label="Attraction Image"
              value={attrImage}
              onChange={setAttrImage}
              showPresets
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={
                  createAttrMutation.isPending || updateAttrMutation.isPending
                }
                className="inline-flex items-center gap-1.5 bg-[#FFD60A] text-[#001233] font-bold text-xs px-5 py-2.5 rounded-xl hover:bg-[#e5c009]"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingAttrId !== null
                  ? "Update Attraction"
                  : "Save Attraction"}
              </button>
            </div>
          </form>

          {/* Location Services Diagnostics */}
          <div
            data-testid="admin-location-diagnostics"
            className="bg-[#001233]/80 border border-white/15 rounded-2xl p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#FFD60A]">
                  <Compass className="w-4 h-4" />
                  <span>Location & Routing Services Diagnostics</span>
                </div>
                {locationDiagQuery.data && (
                  <p className="text-[11px] text-[#CED0CE]">
                    Provider: <strong>{locationDiagQuery.data.provider.toUpperCase()}</strong>{" "}
                    • Key:{" "}
                    <strong
                      className={
                        locationDiagQuery.data.orsApiKeyConfigured
                          ? "text-emerald-300"
                          : "text-rose-300"
                      }
                    >
                      {locationDiagQuery.data.orsApiKeyConfigured
                        ? "Configured"
                        : "Missing"}
                    </strong>{" "}
                    • Dynamic Routing:{" "}
                    <strong
                      className={
                        locationDiagQuery.data.dynamicRoutingEnabled
                          ? "text-emerald-300"
                          : "text-amber-300"
                      }
                    >
                      {locationDiagQuery.data.dynamicRoutingEnabled
                        ? "Enabled"
                        : "Disabled"}
                    </strong>{" "}
                    • Rate-Limit Secret:{" "}
                    <strong
                      className={
                        locationDiagQuery.data.rateLimitSecretConfigured
                          ? "text-emerald-300"
                          : "text-amber-300"
                      }
                    >
                      {locationDiagQuery.data.rateLimitSecretConfigured
                        ? "Configured"
                        : "Missing"}
                    </strong>
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={runLocationDiagMutation.isPending}
                data-testid="admin-test-location-services"
                onClick={() => runLocationDiagMutation.mutate()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFD60A]/15 hover:bg-[#FFD60A]/25 border border-[#FFD60A]/40 text-xs font-semibold text-[#FFD60A] disabled:opacity-50"
              >
                {runLocationDiagMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                Test Location Services
              </button>
            </div>

            {runLocationDiagMutation.data && (
              <div
                data-testid="admin-location-diagnostics-results"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1"
              >
                {runLocationDiagMutation.data.checks.map((c) => (
                  <div
                    key={c.check}
                    className={`rounded-xl border px-3 py-2 text-[11px] ${
                      c.ok
                        ? "bg-emerald-500/10 border-emerald-400/30 text-emerald-200"
                        : "bg-rose-500/10 border-rose-400/30 text-rose-200"
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span>{c.check}</span>
                      <span>{c.ok ? "OK" : c.diagnosticCode ?? "FAIL"}</span>
                    </div>
                    <p className="text-[10px] opacity-85 truncate mt-0.5">
                      {c.latencyMs}ms • {c.detail}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Coordinate Coverage Summary */}
          {coverageQuery.data && (
            <div className="bg-[#001233]/80 border border-white/15 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#FFD60A]">
                  <MapPin className="w-4 h-4" />
                  <span>
                    Catalogue Coordinate Coverage:{" "}
                    {coverageQuery.data.validCoordinatesCount} /{" "}
                    {coverageQuery.data.totalAttractions} resolved
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px] text-[#CED0CE]">
                  <span>
                    Verified:{" "}
                    <strong className="text-emerald-300">
                      {coverageQuery.data.agencyVerifiedCount}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Needs Review:{" "}
                    <strong className="text-amber-300">
                      {coverageQuery.data.needsReviewCount}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Missing:{" "}
                    <strong className="text-rose-300">
                      {coverageQuery.data.missingCoordinatesCount}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Road-Access Review:{" "}
                    <strong className="text-sky-300">
                      {coverageQuery.data.requiresSeparateRoadAccessCount}
                    </strong>
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(coverageQuery.data.byDestination).map(
                  ([dk, st]) => (
                    <span
                      key={dk}
                      className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[10px] text-[#CED0CE]"
                    >
                      <strong className="text-[#F7FFF7] capitalize">
                        {dk}
                      </strong>
                      : {st.resolved}/{st.total} ({st.verified} verified)
                    </span>
                  ),
                )}
              </div>
            </div>
          )}

          {/* Filter & Catalogue List */}
          <div className="flex flex-wrap gap-3 items-center">
            <input
              type="text"
              value={destFilter}
              onChange={(e) => setDestFilter(e.target.value)}
              placeholder="Filter by destination..."
              className="bg-[#001233] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white w-52"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search attraction or zone..."
              className="bg-[#001233] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white flex-1 min-w-[200px]"
            />
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "missing", label: "Missing Coords" },
                  { id: "needs_review", label: "Needs Review" },
                  { id: "agency_verified", label: "Agency Verified" },
                  { id: "road_access", label: "Road-Access Review" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCoordFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${
                    coordFilter === f.id
                      ? "bg-[#FFD60A] text-[#001233] border-[#FFD60A]"
                      : "bg-[#001233] text-[#CED0CE] border-white/15"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {attractionsQuery.isLoading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-6 h-6 text-[#FFD60A] animate-spin" />
            </div>
          ) : (attractionsQuery.data ?? []).length === 0 ? (
            <div className="bg-[#2B2D42]/20 border border-white/10 rounded-2xl p-8 text-center text-xs text-gray-400">
              No attractions in catalogue yet. Add reusable attractions above.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(attractionsQuery.data ?? [])
                .filter((attr) => {
                  const hasCoords =
                    attr.latitude != null && attr.longitude != null;
                  if (coordFilter === "missing") return !hasCoords;
                  if (coordFilter === "needs_review")
                    return (
                      attr.coordinateVerificationStatus === "needs_review"
                    );
                  if (coordFilter === "agency_verified")
                    return (
                      attr.coordinateVerificationStatus === "agency_verified"
                    );
                  if (coordFilter === "road_access")
                    return (
                      attr.transportMode === "ferry_or_non_road" ||
                      /\b(fort|caves|sanctuary|wildlife|waterfall|trek|peak|island)\b/i.test(
                        attr.name,
                      )
                    );
                  return true;
                })
                .map((attr) => (
                <div
                  key={attr.id}
                  className="bg-[#2B2D42]/30 border border-white/10 rounded-2xl p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#FFD60A]/15 text-[#FFD60A] font-semibold">
                          {attr.destination}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-gray-300">
                          {attr.zone}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full ${
                            attr.isActive
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-gray-500/20 text-gray-400"
                          }`}
                        >
                          {attr.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-white mt-1.5">
                        {attr.name}
                      </h3>
                      <p className="text-xs text-gray-300">
                        {attr.shortDescription}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1.5 text-[10px]">
                        <span
                          className={`px-2 py-0.5 rounded-full border ${
                            attr.coordinateVerificationStatus === "agency_verified"
                              ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                              : attr.latitude != null
                                ? "bg-amber-500/15 border-amber-400/40 text-amber-300"
                                : "bg-rose-500/15 border-rose-400/40 text-rose-300"
                          }`}
                        >
                          {attr.latitude != null && attr.longitude != null
                            ? `${Number(attr.latitude).toFixed(4)}, ${Number(attr.longitude).toFixed(4)} (${attr.coordinateVerificationStatus})`
                            : "Missing coordinates"}
                        </span>
                        {attr.latitude != null && attr.longitude != null && (
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${attr.latitude}&mlon=${attr.longitude}#map=16/${attr.latitude}/${attr.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-sky-300 hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Map
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setFoundCandidates([]);
                            setCoordModalAttr({
                              id: attr.id,
                              name: attr.name,
                              destination: attr.destination,
                              latitude: attr.latitude ?? "",
                              longitude: attr.longitude ?? "",
                              coordinateSource: attr.coordinateSource ?? "manual",
                              coordinateVerificationStatus:
                                (attr.coordinateVerificationStatus as
                                  | "unverified"
                                  | "needs_review"
                                  | "agency_verified") ?? "unverified",
                              roadAccessible: attr.roadAccessible ?? true,
                              roadAccessLabel: attr.roadAccessLabel ?? "",
                              roadAccessLatitude: attr.roadAccessLatitude ?? "",
                              roadAccessLongitude: attr.roadAccessLongitude ?? "",
                              sameStopGroupKey: attr.sameStopGroupKey ?? "",
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-[#FFD60A] hover:text-[#001233] text-[#F7FFF7] font-medium"
                        >
                          <MapPin className="w-3 h-3" />
                          Manage Coords
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAttrId(attr.id);
                          setAttrDest(attr.destination);
                          setAttrName(attr.name);
                          setAttrShortDesc(attr.shortDescription);
                          setAttrImage(attr.images[0] ?? "");
                          setAttrZone(attr.zone);
                          setAttrLat(attr.latitude ?? "");
                          setAttrLng(attr.longitude ?? "");
                          setAttrDurationMins(
                            String(attr.estimatedVisitMinutes),
                          );
                          setAttrHoursMode(
                            attr.openingHoursMode as OpeningHoursMode,
                          );
                          setAttrOpenTime(attr.openingTime ?? "09:00");
                          setAttrCloseTime(attr.closingTime ?? "18:00");
                          setAttrClosures(
                            (attr.weeklyClosureDays as WeeklyClosureDay[]) ??
                              [],
                          );
                          setAttrFeeInr(
                            paiseToRupeesInput(attr.indicativeEntryFeePaise),
                          );
                          setAttrCategory(attr.category as AttractionCategory);
                          setAttrAccessibility(attr.accessibilityInfo ?? "");
                          setAttrWalking(
                            attr.walkingIntensity as WalkingIntensity,
                          );
                          setAttrBestTime(
                            attr.recommendedVisitTime as RecommendedVisitTime,
                          );
                          setAttrActive(attr.isActive);
                        }}
                        className="p-1.5 rounded-lg bg-white/5 text-gray-300 hover:text-[#FFD60A]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          toggleAttrActiveMutation.mutate({
                            id: attr.id,
                            isActive: !attr.isActive,
                          })
                        }
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-white/10 text-gray-200 hover:bg-white/20"
                      >
                        {attr.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] text-gray-400 flex flex-wrap gap-3 pt-1 border-t border-white/10">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#FFD60A]" />
                      {attr.estimatedVisitMinutes} mins
                    </span>
                    <span>Walking: {attr.walkingIntensity}</span>
                    <span>
                      Hours:{" "}
                      {attr.openingHoursMode === "fixed_hours"
                        ? `${attr.openingTime}–${attr.closingTime}`
                        : attr.openingHoursMode}
                    </span>
                    {attr.indicativeEntryFeePaise != null && (
                      <span className="text-[#FFD60A]">
                        Entry: {formatInrFromPaise(attr.indicativeEntryFeePaise)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 2: PACKAGE ATTRACTIONS & PLANNING POLICIES                  */}
      {/* =================================================================== */}
      {subTab === "package_config" && (
        <div className="space-y-6">
          <div className="bg-[#2B2D42]/30 border border-white/10 rounded-2xl p-4 flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-gray-300">
              Select Package:
            </label>
            <select
              value={activePkgId ?? ""}
              onChange={(e) => {
                const nextId = Number(e.target.value) || null;
                setLoadedPkgId(null);
                onSelectPackageId(nextId);
              }}
              className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white flex-1 max-w-md"
            >
              {(packagesQuery.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.destination})
                </option>
              ))}
            </select>
          </div>

          {pkgConfigQuery.data && (
            <>
              {/* Planning Policy & Driver Constraints Form */}
              <div className="bg-[#2B2D42]/30 border border-white/10 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#FFD60A]">
                    Customizable Mode &amp; Planning Policy (
                    {pkgConfigQuery.data.destination})
                  </h2>
                  <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isCustomizableDraft}
                      onChange={(e) =>
                        setIsCustomizableDraft(e.target.checked)
                      }
                      className="accent-[#FFD60A]"
                    />
                    Enable Customizable Attraction Selection
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Comfortable Daily (mins)
                    </label>
                    <input
                      type="number"
                      value={policyDraft.comfortableDailyMinutes}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          comfortableDailyMinutes: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Max Daily (mins)
                    </label>
                    <input
                      type="number"
                      value={policyDraft.maxDailyMinutes}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          maxDailyMinutes: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(policyDraft.dynamicRoutingEnabled)}
                        onChange={(e) =>
                          setPolicyDraft((p) => ({
                            ...p,
                            dynamicRoutingEnabled: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-[#FFD60A]"
                      />
                      Enable Dynamic Road Routing for this Package (requires global flag)
                    </label>
                  </div>
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Rec. Attractions / Day
                    </label>
                    <input
                      type="number"
                      value={policyDraft.recommendedAttractionsPerDay}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          recommendedAttractionsPerDay:
                            Number(e.target.value) || 1,
                        }))
                      }
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Max Attractions / Day
                    </label>
                    <input
                      type="number"
                      value={policyDraft.maxAttractionsPerDay}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          maxAttractionsPerDay: Number(e.target.value) || 1,
                        }))
                      }
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Lunch Break (mins)
                    </label>
                    <input
                      type="number"
                      value={policyDraft.lunchBreakMinutes}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          lunchBreakMinutes: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Other Rest (mins)
                    </label>
                    <input
                      type="number"
                      value={policyDraft.otherRestMinutes}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          otherRestMinutes: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Traffic Buffer (%)
                    </label>
                    <input
                      type="number"
                      value={policyDraft.trafficBufferPercent}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          trafficBufferPercent: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Max Supported Days
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={14}
                      value={maxDaysDraft}
                      onChange={(e) => {
                        const d = Number(e.target.value) || 1;
                        setMaxDaysDraft(d);
                        setPolicyDraft((p) => ({
                          ...p,
                          maxSupportedDurationDays: d,
                        }));
                      }}
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Default Travel Pace
                    </label>
                    <select
                      value={policyDraft.defaultTravelPace}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          defaultTravelPace: e.target.value as TravelPace,
                        }))
                      }
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                    >
                      {TRAVEL_PACES.map((tp) => (
                        <option key={tp} value={tp}>
                          {tp.replace("_", " ")}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Max Driver Duty (mins)
                    </label>
                    <input
                      type="number"
                      value={policyDraft.driverConstraints.maxDriverDutyMinutes}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          driverConstraints: {
                            ...p.driverConstraints,
                            maxDriverDutyMinutes: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Max Driving (mins)
                    </label>
                    <input
                      type="number"
                      value={policyDraft.driverConstraints.maxDrivingMinutes}
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          driverConstraints: {
                            ...p.driverConstraints,
                            maxDrivingMinutes: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Continuous Driving Limit
                    </label>
                    <input
                      type="number"
                      value={
                        policyDraft.driverConstraints
                          .continuousDrivingLimitMinutes
                      }
                      onChange={(e) =>
                        setPolicyDraft((p) => ({
                          ...p,
                          driverConstraints: {
                            ...p.driverConstraints,
                            continuousDrivingLimitMinutes:
                              Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-gray-400">
                    Agency operational planning defaults (not statutory limits).
                  </span>
                  <button
                    type="button"
                    disabled={updatePolicyMutation.isPending}
                    onClick={() =>
                      updatePolicyMutation.mutate({
                        packageId: pkgConfigQuery.data.packageId,
                        isCustomizable: isCustomizableDraft,
                        maxDurationDays: maxDaysDraft,
                        planningPolicy: policyDraft,
                      })
                    }
                    className="bg-[#FFD60A] text-[#001233] font-bold text-xs px-5 py-2 rounded-xl hover:bg-[#e5c009]"
                  >
                    Save Policy &amp; Settings
                  </button>
                </div>
              </div>

              {/* Assign Attractions to Package */}
              <div className="bg-[#2B2D42]/30 border border-white/10 rounded-2xl p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#FFD60A]">
                  Assigned Attractions ({pkgConfigQuery.data.attractions.length})
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-gray-300 mb-1">
                      Assign Existing {pkgConfigQuery.data.destination}{" "}
                      Attraction
                    </label>
                    <select
                      value={assignAttrId}
                      onChange={(e) => setAssignAttrId(e.target.value)}
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="">Select attraction...</option>
                      {sameDestAttractions.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.zone} • {a.estimatedVisitMinutes}m)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-300 mb-1">
                      Duration Override (mins)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      value={assignOverrideMins}
                      onChange={(e) => setAssignOverrideMins(e.target.value)}
                      placeholder="Optional"
                      className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-200">
                      <input
                        type="checkbox"
                        checked={assignDefaultSelected}
                        onChange={(e) =>
                          setAssignDefaultSelected(e.target.checked)
                        }
                        className="accent-[#FFD60A]"
                      />
                      Default
                    </label>
                    <button
                      type="button"
                      disabled={!assignAttrId || assignAttrMutation.isPending}
                      onClick={() =>
                        assignAttrMutation.mutate({
                          packageId: pkgConfigQuery.data.packageId,
                          attractionId: Number(assignAttrId),
                          isDefaultSelected: assignDefaultSelected,
                          visitDurationOverrideMinutes:
                            assignOverrideMins.trim()
                              ? Number(assignOverrideMins)
                              : null,
                        })
                      }
                      className="bg-[#FFD60A] text-[#001233] font-bold text-xs px-4 py-2 rounded-xl disabled:opacity-50"
                    >
                      Assign
                    </button>
                  </div>
                </div>

                {pkgConfigQuery.data.attractions.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {pkgConfigQuery.data.attractions.map((m, idx, arr) => (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-[#001233]/80 border border-white/10 rounded-xl p-3 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-white">
                            {idx + 1}. {m.attraction.name}
                          </span>{" "}
                          <span className="text-gray-400">
                            ({m.attraction.zone} •{" "}
                            {m.visitDurationOverrideMinutes ??
                              m.attraction.estimatedVisitMinutes}{" "}
                            mins
                            {m.visitDurationOverrideMinutes
                              ? " override"
                              : ""}
                            )
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <label className="inline-flex items-center gap-1 text-[11px] text-gray-300 mr-2">
                            <input
                              type="checkbox"
                              checked={m.isDefaultSelected}
                              onChange={(e) =>
                                updatePkgAttrMutation.mutate({
                                  id: m.id,
                                  isDefaultSelected: e.target.checked,
                                })
                              }
                              className="accent-[#FFD60A]"
                            />
                            Default
                          </label>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              const ids = arr.map((x) => x.id);
                              const [moved] = ids.splice(idx, 1);
                              ids.splice(idx - 1, 0, moved!);
                              reorderPkgAttrsMutation.mutate({
                                packageId: pkgConfigQuery.data.packageId,
                                mappingIds: ids,
                              });
                            }}
                            className="p-1 rounded bg-white/5 text-gray-300 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === arr.length - 1}
                            onClick={() => {
                              const ids = arr.map((x) => x.id);
                              const [moved] = ids.splice(idx, 1);
                              ids.splice(idx + 1, 0, moved!);
                              reorderPkgAttrsMutation.mutate({
                                packageId: pkgConfigQuery.data.packageId,
                                mappingIds: ids,
                              });
                            }}
                            className="p-1 rounded bg-white/5 text-gray-300 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              removePkgAttrMutation.mutate({ id: m.id })
                            }
                            className="p-1 rounded bg-red-500/10 text-red-300"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 3: DIRECTIONAL ZONE-TO-ZONE TRAVEL-TIME MATRIX              */}
      {/* =================================================================== */}
      {subTab === "travel_matrix" && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              upsertTravelTimeMutation.mutate({
                destination: ttDest.trim(),
                fromZone: ttFromZone.trim(),
                toZone: ttToZone.trim(),
                estimatedMinutes: Number(ttMinutes) || 0,
                estimatedDistanceKm: ttDistanceKm.trim()
                  ? Number(ttDistanceKm)
                  : null,
                estimateSource: ttSource,
                verificationStatus: ttVerification,
                notes: ttNotes.trim() || null,
              });
            }}
            className="bg-[#2B2D42]/30 border border-white/10 rounded-2xl p-5 space-y-4"
          >
            <h2 className="text-sm font-bold text-[#FFD60A]">
              Add / Update Directional Zone Travel Estimate
            </h2>
            <p className="text-[11px] text-gray-400">
              Supports directional asymmetry (A → B separate from B → A) and
              same-zone intra-area transit (A → A).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <input
                type="text"
                required
                value={ttDest}
                onChange={(e) => setTtDest(e.target.value)}
                placeholder="Destination (e.g. Mumbai)"
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                required
                value={ttFromZone}
                onChange={(e) => setTtFromZone(e.target.value)}
                placeholder="Origin Zone"
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="text"
                required
                value={ttToZone}
                onChange={(e) => setTtToZone(e.target.value)}
                placeholder="Destination Zone"
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="number"
                min={0}
                max={1440}
                required
                value={ttMinutes}
                onChange={(e) => setTtMinutes(e.target.value)}
                placeholder="Est. Minutes"
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
              />
              <input
                type="number"
                step="0.1"
                min={0}
                value={ttDistanceKm}
                onChange={(e) => setTtDistanceKm(e.target.value)}
                placeholder="Est. Distance (km, optional)"
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
              />
              <select
                value={ttSource}
                onChange={(e) =>
                  setTtSource(e.target.value as TravelEstimateSource)
                }
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
              >
                {TRAVEL_ESTIMATE_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace("_", " ")}
                  </option>
                ))}
              </select>
              <select
                value={ttVerification}
                onChange={(e) =>
                  setTtVerification(e.target.value as TravelVerificationStatus)
                }
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
              >
                {TRAVEL_VERIFICATION_STATUSES.map((v) => (
                  <option key={v} value={v}>
                    {v.replace("_", " ")}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={ttNotes}
                onChange={(e) => setTtNotes(e.target.value)}
                placeholder="Peak traffic notes..."
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={upsertTravelTimeMutation.isPending}
                className="bg-[#FFD60A] text-[#001233] font-bold text-xs px-5 py-2 rounded-xl"
              >
                Save Zone Estimate
              </button>
            </div>
          </form>

          <input
            type="text"
            value={matrixDestFilter}
            onChange={(e) => setMatrixDestFilter(e.target.value)}
            placeholder="Filter matrix by destination..."
            className="bg-[#001233] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white w-60"
          />

          <div className="space-y-2">
            {(travelTimesQuery.data ?? []).map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 bg-[#2B2D42]/30 border border-white/10 rounded-xl p-3.5 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="text-white font-semibold">
                    <MapPin className="w-3 h-3 inline text-[#FFD60A] mr-1" />
                    {row.destination}: {row.fromZone} → {row.toZone}
                  </p>
                  <p className="text-gray-300">
                    {row.estimatedMinutes} mins
                    {row.estimatedDistanceKm
                      ? ` • ~${row.estimatedDistanceKm} km`
                      : ""}{" "}
                    • {row.estimateSource} ({row.verificationStatus})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    deleteTravelTimeMutation.mutate({ id: row.id })
                  }
                  className="p-1.5 rounded-lg bg-red-500/10 text-red-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* INTERCITY CORRIDOR TRAVEL TIMES */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              upsertIntercityMutation.mutate({
                originCity: icOriginCity,
                destination: icDestination,
                destinationEntryZone: icEntryZone.trim() || null,
                estimatedMinutes: Number(icMinutes) || 180,
                estimatedDistanceKm: icDistanceKm.trim()
                  ? Number(icDistanceKm)
                  : null,
                estimateSource: icSource,
                verificationStatus: icVerification,
                notes: icNotes.trim() || null,
              });
            }}
            className="bg-[#2B2D42]/40 border border-white/10 rounded-2xl p-5 space-y-4 mt-6"
          >
            <div>
              <h3 className="text-sm font-bold text-white">
                Intercity Corridor Travel Times (Origin City → Destination)
              </h3>
              <p className="text-xs text-gray-300 mt-0.5">
                Configure outbound/return corridor travel times (e.g. Pune → Mumbai, or Pune → Mumbai entry zone) separately from intra-destination zone travel.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={icOriginCity}
                onChange={(e) => setIcOriginCity(e.target.value)}
                placeholder="Origin city (e.g. Pune)"
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                required
                value={icDestination}
                onChange={(e) => setIcDestination(e.target.value)}
                placeholder="Destination (e.g. Mumbai)"
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={icEntryZone}
                onChange={(e) => setIcEntryZone(e.target.value)}
                placeholder="Entry zone (optional, blank = city default)"
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
              />
              <input
                type="number"
                min={1}
                max={2880}
                required
                value={icMinutes}
                onChange={(e) => setIcMinutes(e.target.value)}
                placeholder="Minutes"
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
              />
              <input
                type="number"
                min={0}
                step="0.5"
                value={icDistanceKm}
                onChange={(e) => setIcDistanceKm(e.target.value)}
                placeholder="Distance km (optional)"
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
              />
              <select
                value={icSource}
                onChange={(e) =>
                  setIcSource(e.target.value as TravelEstimateSource)
                }
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
              >
                {TRAVEL_ESTIMATE_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={icVerification}
                onChange={(e) =>
                  setIcVerification(e.target.value as TravelVerificationStatus)
                }
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
              >
                {TRAVEL_VERIFICATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={icNotes}
                onChange={(e) => setIcNotes(e.target.value)}
                placeholder="Corridor notes (e.g. Expressway toll route)"
                className="md:col-span-2 bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={upsertIntercityMutation.isPending}
                className="px-4 py-2 rounded-xl bg-[#FFD60A] text-[#001233] text-xs font-bold"
              >
                Save Intercity Travel Time
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {(intercityTravelTimesQuery.data ?? []).map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 bg-[#2B2D42]/30 border border-white/10 rounded-xl p-3.5 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="text-white font-semibold">
                    <MapPin className="w-3 h-3 inline text-[#FFD60A] mr-1" />
                    {row.originCity} → {row.destination}
                    {row.destinationEntryZone
                      ? ` (${row.destinationEntryZone})`
                      : " (City Default)"}
                  </p>
                  <p className="text-gray-300">
                    {row.estimatedMinutes} mins
                    {row.estimatedDistanceKm
                      ? ` • ~${row.estimatedDistanceKm} km`
                      : ""}{" "}
                    • {row.estimateSource} ({row.verificationStatus})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    deleteIntercityMutation.mutate({ id: row.id })
                  }
                  className="p-1.5 rounded-lg bg-red-500/10 text-red-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {coordModalAttr && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div className="max-w-xl w-full bg-[#001233] border border-[#FFD60A]/40 rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-base text-[#FFD60A]">
                  Coordinate &amp; Road-Access Editor
                </h3>
                <p className="text-xs text-[#CED0CE]">
                  {coordModalAttr.name} ({coordModalAttr.destination})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCoordModalAttr(null)}
                className="p-1 text-[#CED0CE] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={searchCandidatesMutation.isPending}
                onClick={() =>
                  searchCandidatesMutation.mutate({
                    attractionId: coordModalAttr.id,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-[#F7FFF7]"
              >
                {searchCandidatesMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FFD60A]" />
                ) : (
                  <Search className="w-3.5 h-3.5 text-[#FFD60A]" />
                )}
                Search Multi-Source Candidates
              </button>
              {coordModalAttr.latitude && coordModalAttr.longitude && (
                <a
                  href={`https://www.openstreetmap.org/?mlat=${coordModalAttr.latitude}&mlon=${coordModalAttr.longitude}#map=16/${coordModalAttr.latitude}/${coordModalAttr.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-500/15 text-sky-300 text-xs hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Verify on OpenStreetMap
                </a>
              )}
            </div>

            {foundCandidates.length > 0 && (
              <div className="space-y-1.5 bg-black/25 border border-white/10 rounded-xl p-3 max-h-40 overflow-y-auto">
                <p className="text-[11px] font-semibold text-[#FFD60A]">
                  Candidate Matches (Click to populate)
                </p>
                {foundCandidates.map((c, idx) => (
                  <button
                    key={`${c.source}-${idx}`}
                    type="button"
                    onClick={() =>
                      setCoordModalAttr((prev) =>
                        prev
                          ? {
                              ...prev,
                              latitude: c.latitude.toFixed(6),
                              longitude: c.longitude.toFixed(6),
                              coordinateSource: c.source,
                              coordinateVerificationStatus: "needs_review",
                            }
                          : null,
                      )
                    }
                    className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-[#FFD60A]/20 text-[11px] text-[#F7FFF7] flex items-center justify-between gap-2"
                  >
                    <span className="truncate">
                      <strong>[{c.source}]</strong> {c.label}
                    </span>
                    <span className="text-[#FFD60A] shrink-0 font-mono">
                      {c.latitude.toFixed(4)}, {c.longitude.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#CED0CE] mb-1">Latitude</label>
                <input
                  type="text"
                  value={coordModalAttr.latitude}
                  onChange={(e) =>
                    setCoordModalAttr((p) =>
                      p ? { ...p, latitude: e.target.value } : null,
                    )
                  }
                  placeholder="18.519500"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#CED0CE] mb-1">Longitude</label>
                <input
                  type="text"
                  value={coordModalAttr.longitude}
                  onChange={(e) =>
                    setCoordModalAttr((p) =>
                      p ? { ...p, longitude: e.target.value } : null,
                    )
                  }
                  placeholder="73.855300"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#CED0CE] mb-1">
                  Verification Status
                </label>
                <select
                  value={coordModalAttr.coordinateVerificationStatus}
                  onChange={(e) =>
                    setCoordModalAttr((p) =>
                      p
                        ? {
                            ...p,
                            coordinateVerificationStatus: e.target.value as
                              | "unverified"
                              | "needs_review"
                              | "agency_verified",
                          }
                        : null,
                    )
                  }
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                >
                  <option value="unverified">Unverified</option>
                  <option value="needs_review">Needs Review</option>
                  <option value="agency_verified">Agency Verified</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs text-[#F7FFF7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={coordModalAttr.roadAccessible}
                    onChange={(e) =>
                      setCoordModalAttr((p) =>
                        p ? { ...p, roadAccessible: e.target.checked } : null,
                      )
                    }
                    className="w-4 h-4 accent-[#FFD60A]"
                  />
                  Vehicle Road Accessible
                </label>
              </div>
            </div>

            <div className="border-t border-white/10 pt-3 space-y-2 text-xs">
              <p className="font-semibold text-[#F7FFF7]">
                Separate Vehicle Access / Parking / Ferry Pier (Optional)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={coordModalAttr.roadAccessLabel}
                  onChange={(e) =>
                    setCoordModalAttr((p) =>
                      p ? { ...p, roadAccessLabel: e.target.value } : null,
                    )
                  }
                  placeholder="Parking / Pier label"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                />
                <input
                  type="text"
                  value={coordModalAttr.roadAccessLatitude}
                  onChange={(e) =>
                    setCoordModalAttr((p) =>
                      p ? { ...p, roadAccessLatitude: e.target.value } : null,
                    )
                  }
                  placeholder="Access Lat"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                />
                <input
                  type="text"
                  value={coordModalAttr.roadAccessLongitude}
                  onChange={(e) =>
                    setCoordModalAttr((p) =>
                      p ? { ...p, roadAccessLongitude: e.target.value } : null,
                    )
                  }
                  placeholder="Access Lon"
                  className="w-full bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={clearCoordsMutation.isPending}
                onClick={() =>
                  clearCoordsMutation.mutate({
                    attractionId: coordModalAttr.id,
                  })
                }
                className="px-3 py-2 rounded-xl bg-rose-500/15 text-rose-300 text-xs font-semibold hover:bg-rose-500/25"
              >
                Clear Invalid Coords
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={updateCoordsMutation.isPending}
                  onClick={() => {
                    const lat = coordModalAttr.latitude.trim()
                      ? Number(coordModalAttr.latitude)
                      : null;
                    const lon = coordModalAttr.longitude.trim()
                      ? Number(coordModalAttr.longitude)
                      : null;
                    const rLat = coordModalAttr.roadAccessLatitude.trim()
                      ? Number(coordModalAttr.roadAccessLatitude)
                      : null;
                    const rLon = coordModalAttr.roadAccessLongitude.trim()
                      ? Number(coordModalAttr.roadAccessLongitude)
                      : null;
                    updateCoordsMutation.mutate({
                      attractionId: coordModalAttr.id,
                      latitude: lat,
                      longitude: lon,
                      coordinateSource:
                        (coordModalAttr.coordinateSource as "manual") ||
                        "manual",
                      coordinateVerificationStatus:
                        coordModalAttr.coordinateVerificationStatus,
                      roadAccessible: coordModalAttr.roadAccessible,
                      roadAccessLabel:
                        coordModalAttr.roadAccessLabel.trim() || null,
                      roadAccessLatitude: rLat,
                      roadAccessLongitude: rLon,
                      sameStopGroupKey:
                        coordModalAttr.sameStopGroupKey.trim() || null,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFD60A] text-[#001233] font-bold text-xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Save Coordinates
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
