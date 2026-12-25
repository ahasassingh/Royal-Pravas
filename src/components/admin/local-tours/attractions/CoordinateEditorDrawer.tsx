import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Loader2,
  MapPin,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import { AdminStatusBadge } from "../../ui/AdminUiPrimitives";

const LazyLocationMapPicker = lazy(
  () => import("@/components/local-tours/LocationMapPicker"),
);

export interface CoordinateAttractionTarget {
  id: number;
  name: string;
  destination: string;
  zone: string;
  latitude: string | null;
  longitude: string | null;
  coordinateSource: string | null;
  coordinateVerificationStatus: string | null;
  roadAccessible: boolean;
  roadAccessLabel: string | null;
  roadAccessLatitude: string | null;
  roadAccessLongitude: string | null;
  sameStopGroupKey: string | null;
}

interface CoordinateEditorDrawerProps {
  open: boolean;
  attraction: CoordinateAttractionTarget | null;
  onClose: () => void;
  onSaved?: () => void;
}

export default function CoordinateEditorDrawer({
  open,
  attraction,
  onClose,
  onSaved,
}: CoordinateEditorDrawerProps) {
  const utils = trpc.useUtils();

  const [latInput, setLatInput] = useState("");
  const [lngInput, setLngInput] = useState("");
  const [verificationStatus, setVerificationStatus] = useState<
    "agency_verified" | "needs_review" | "unverified"
  >("needs_review");
  const [roadAccessible, setRoadAccessible] = useState(true);
  const [roadAccessLabel, setRoadAccessLabel] = useState("");
  const [roadLatInput, setRoadLatInput] = useState("");
  const [roadLngInput, setRoadLngInput] = useState("");
  const [sameStopGroupKey, setSameStopGroupKey] = useState("");
  const [mapMode, setMapMode] = useState<"attraction" | "road_access" | null>(
    null,
  );
  const [candidates, setCandidates] = useState<
    Array<{
      source: string;
      label: string;
      latitude: number;
      longitude: number;
    }>
  >([]);

  const [syncedId, setSyncedId] = useState<string>("");
  const key = open && attraction ? `${attraction.id}-${attraction.latitude}-${attraction.roadAccessLatitude}` : "closed";

  if (open && attraction && key !== syncedId) {
    setLatInput(attraction.latitude ?? "");
    setLngInput(attraction.longitude ?? "");
    setVerificationStatus(
      attraction.coordinateVerificationStatus === "agency_verified"
        ? "agency_verified"
        : attraction.latitude && attraction.longitude
          ? "needs_review"
          : "unverified",
    );
    setRoadAccessible(attraction.roadAccessible);
    setRoadAccessLabel(attraction.roadAccessLabel ?? "");
    setRoadLatInput(attraction.roadAccessLatitude ?? "");
    setRoadLngInput(attraction.roadAccessLongitude ?? "");
    setSameStopGroupKey(attraction.sameStopGroupKey ?? "");
    setCandidates([]);
    setMapMode(null);
    setSyncedId(key);
  }

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const searchCandidatesMutation =
    trpc.localTour.admin.searchAttractionCoordinateCandidates.useMutation({
      onSuccess: (res) => {
        setCandidates(
          (res.candidates ?? []).map((c) => ({
            source: c.source,
            label: c.label,
            latitude: c.latitude,
            longitude: c.longitude,
          })),
        );
        if (!res.candidates || res.candidates.length === 0) {
          toast.info("No coordinate candidates found. Use the map pin or manual coordinates.");
        }
      },
      onError: (err) => toast.error(err.message || "Candidate search failed."),
    });

  const updateCoordsMutation =
    trpc.localTour.admin.updateAttractionCoordinates.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.listAttractions.invalidate(),
          utils.localTour.admin.getPackagePlanningConfig.invalidate(),
          utils.localTour.admin.listDestinationSummaries.invalidate(),
        ]);
        toast.success("Coordinates updated & route cache invalidated.");
        onSaved?.();
        onClose();
      },
      onError: (err) => toast.error(err.message || "Failed to save coordinates."),
    });

  const clearCoordsMutation =
    trpc.localTour.admin.clearAttractionCoordinates.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.listAttractions.invalidate(),
          utils.localTour.admin.getPackagePlanningConfig.invalidate(),
          utils.localTour.admin.listDestinationSummaries.invalidate(),
        ]);
        toast.success("Coordinates cleared.");
        onSaved?.();
        onClose();
      },
      onError: (err) => toast.error(err.message || "Failed to clear coordinates."),
    });

  if (!open || !attraction) return null;

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const lat = Number(latInput);
    const lng = Number(lngInput);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      toast.error("Valid attraction latitude and longitude are required.");
      return;
    }

    const materialChange =
      attraction.latitude !== null &&
      attraction.longitude !== null &&
      (Math.abs(Number(attraction.latitude) - lat) > 0.0005 ||
        Math.abs(Number(attraction.longitude) - lng) > 0.0005);

    if (
      materialChange &&
      verificationStatus === "agency_verified" &&
      !window.confirm(
        "Coordinates changed materially from the previous value. Confirm this new location as Agency Verified?",
      )
    ) {
      return;
    }

    const rLat = roadLatInput.trim() ? Number(roadLatInput) : null;
    const rLng = roadLngInput.trim() ? Number(roadLngInput) : null;

    updateCoordsMutation.mutate({
      attractionId: attraction.id,
      latitude: lat,
      longitude: lng,
      coordinateSource:
        verificationStatus === "agency_verified"
          ? "manual"
          : (attraction.coordinateSource as
              | "manual"
              | "agency_verified"
              | "ors_geocoded"
              | "osm_overpass"
              | "wikidata"
              | "nominatim"
              | "unknown"
              | undefined) ?? "manual",
      coordinateVerificationStatus: verificationStatus,
      roadAccessible,
      roadAccessLabel: roadAccessLabel.trim() || null,
      roadAccessLatitude: rLat !== null && Number.isFinite(rLat) ? rLat : null,
      roadAccessLongitude: rLng !== null && Number.isFinite(rLng) ? rLng : null,
      sameStopGroupKey: sameStopGroupKey.trim() || null,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#071D33]/50 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Manage attraction coordinates"
        className="relative z-10 w-full sm:w-[560px] lg:w-[640px] h-full bg-[#F5F7FA] border-l border-[#E2E8F0] shadow-2xl flex flex-col"
      >
        <div className="h-14 px-5 bg-white border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
          <h2 className="rp-admin-heading font-bold text-base text-[#102A43] truncate">
            Location &amp; Road Access: {attraction.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close coordinate editor"
            className="p-2 rounded-xl text-[#64748B] hover:text-[#102A43] hover:bg-[#F5F7FA]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSave}
          className="flex-1 overflow-y-auto p-5 space-y-4 text-xs"
        >
          {/* Current Status Card */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#102A43]">
                {attraction.destination} • {attraction.zone}
              </span>
              <AdminStatusBadge
                label={
                  verificationStatus === "agency_verified"
                    ? "Verified"
                    : verificationStatus === "needs_review"
                      ? "Needs Review"
                      : "Missing Coordinates"
                }
                tone={
                  verificationStatus === "agency_verified"
                    ? "success"
                    : verificationStatus === "needs_review"
                      ? "warning"
                      : "error"
                }
              />
            </div>
            <p className="text-[11px] text-[#64748B]">
              Source: {attraction.coordinateSource ?? "Not set"} • Updating
              coordinates invalidates cached road routes for this attraction.
            </p>
          </div>

          {/* Candidate Discovery */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
                Attraction Coordinates
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={searchCandidatesMutation.isPending}
                  onClick={() =>
                    searchCandidatesMutation.mutate({
                      attractionId: attraction.id,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#FFF8DD] font-semibold text-[#102A43] inline-flex items-center gap-1"
                >
                  {searchCandidatesMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  Search Candidates
                </button>
                <button
                  type="button"
                  onClick={() => setMapMode("attraction")}
                  className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white font-semibold inline-flex items-center gap-1"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Pick on Map
                </button>
              </div>
            </div>

            {candidates.length > 0 && (
              <div className="space-y-1.5 border border-[#E2E8F0] rounded-xl p-2.5 bg-[#F8FAFC]">
                <p className="text-[11px] font-semibold text-[#475569]">
                  Select a candidate (marked Needs Review until you confirm):
                </p>
                {candidates.map((c, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setLatInput(String(c.latitude));
                      setLngInput(String(c.longitude));
                      setVerificationStatus("needs_review");
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#FFC928] flex items-center justify-between gap-2"
                  >
                    <span className="truncate font-medium text-[#102A43]">
                      {c.label} ({c.source})
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B] shrink-0">
                      {c.latitude.toFixed(5)}, {c.longitude.toFixed(5)}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Latitude
                </label>
                <input
                  type="text"
                  value={latInput}
                  onChange={(e) => setLatInput(e.target.value)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 font-mono text-xs text-[#102A43]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Longitude
                </label>
                <input
                  type="text"
                  value={lngInput}
                  onChange={(e) => setLngInput(e.target.value)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 font-mono text-xs text-[#102A43]"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#102A43] mb-1">
                Verification Status
              </label>
              <select
                value={verificationStatus}
                onChange={(e) =>
                  setVerificationStatus(e.target.value as typeof verificationStatus)
                }
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs text-[#102A43]"
              >
                <option value="agency_verified">Agency Verified</option>
                <option value="needs_review">Needs Review</option>
                <option value="unverified">Unverified / Missing</option>
              </select>
            </div>
          </div>

          {/* Road-Access Arrival Point */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
                Vehicle Road-Access Point
              </h3>
              <button
                type="button"
                onClick={() => setMapMode("road_access")}
                className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#FFF8DD] font-semibold text-[#102A43] inline-flex items-center gap-1"
              >
                <MapPin className="w-3.5 h-3.5" />
                Set Arrival Pin
              </button>
            </div>

            <label className="inline-flex items-center gap-2 font-semibold text-[#102A43]">
              <input
                type="checkbox"
                checked={roadAccessible}
                onChange={(e) => setRoadAccessible(e.target.checked)}
              />
              Directly road-accessible by tour vehicle
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Arrival Point Label
                </label>
                <input
                  type="text"
                  value={roadAccessLabel}
                  onChange={(e) => setRoadAccessLabel(e.target.value)}
                  placeholder="e.g. Gateway Ferry Jetty / Parking"
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Same-Stop Group Key
                </label>
                <input
                  type="text"
                  value={sameStopGroupKey}
                  onChange={(e) => setSameStopGroupKey(e.target.value)}
                  placeholder="Optional shared stop key"
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Road-Access Latitude
                </label>
                <input
                  type="text"
                  value={roadLatInput}
                  onChange={(e) => setRoadLatInput(e.target.value)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 font-mono text-xs text-[#102A43]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Road-Access Longitude
                </label>
                <input
                  type="text"
                  value={roadLngInput}
                  onChange={(e) => setRoadLngInput(e.target.value)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 font-mono text-xs text-[#102A43]"
                />
              </div>
            </div>
          </div>

          <div className="sticky bottom-0 bg-white border-t border-[#E2E8F0] -mx-5 px-5 py-3 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={clearCoordsMutation.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `Clear coordinates for "${attraction.name}"?`,
                  )
                ) {
                  clearCoordsMutation.mutate({ attractionId: attraction.id });
                }
              }}
              className="h-9 px-3 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-[#B91C1C] inline-flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Coordinates
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateCoordsMutation.isPending}
                className="h-9 px-4 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Save Coordinates
              </button>
            </div>
          </div>
        </form>
      </aside>

      {mapMode && (
        <Suspense fallback={null}>
          <LazyLocationMapPicker
            label={
              mapMode === "road_access"
                ? `Road-Access Point: ${attraction.name}`
                : `Attraction Location: ${attraction.name}`
            }
            cityBias={attraction.destination}
            initialLocation={
              mapMode === "road_access" &&
              roadLatInput &&
              roadLngInput &&
              Number.isFinite(Number(roadLatInput))
                ? {
                    enteredAddress: roadAccessLabel || attraction.name,
                    formattedAddress: roadAccessLabel || attraction.name,
                    latitude: Number(roadLatInput),
                    longitude: Number(roadLngInput),
                    providerName: "ors",
                    providerLocationId: null,
                    source: "agency_confirmed",
                    precision: "exact",
                    confidence: "high",
                    customerConfirmed: true,
                    resolvedAt: new Date().toISOString(),
                  }
                : latInput && lngInput && Number.isFinite(Number(latInput))
                  ? {
                      enteredAddress: attraction.name,
                      formattedAddress: attraction.name,
                      latitude: Number(latInput),
                      longitude: Number(lngInput),
                      providerName: "ors",
                      providerLocationId: null,
                      source: "agency_confirmed",
                      precision: "exact",
                      confidence: "high",
                      customerConfirmed: true,
                      resolvedAt: new Date().toISOString(),
                    }
                  : null
            }
            onConfirm={(loc) => {
              if (mapMode === "road_access") {
                setRoadLatInput(String(loc.latitude));
                setRoadLngInput(String(loc.longitude));
                if (!roadAccessLabel.trim()) {
                  setRoadAccessLabel(loc.formattedAddress || "Arrival Point");
                }
              } else {
                setLatInput(String(loc.latitude));
                setLngInput(String(loc.longitude));
                setVerificationStatus("agency_verified");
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
