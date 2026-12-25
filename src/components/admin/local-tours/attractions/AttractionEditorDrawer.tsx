import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Plus, Trash2, X } from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  ATTRACTION_CATEGORIES,
  OPENING_HOURS_MODES,
  RECOMMENDED_VISIT_TIMES,
  WALKING_INTENSITIES,
  WEEKLY_CLOSURE_DAYS,
  type AttractionCategory,
  type OpeningHoursMode,
  type RecommendedVisitTime,
  type WalkingIntensity,
  type WeeklyClosureDay,
} from "../../../../../contracts/local-tour-customizer";
import ImageUrlField from "../ImageUrlField";
import {
  isValidImageUrl,
  paiseToRupeesInput,
  rupeesToPaise,
} from "../utils";

export interface AttractionRecordForEdit {
  id: number;
  name: string;
  destination: string;
  destinationKey: string;
  zone: string;
  category: string;
  shortDescription: string;
  estimatedVisitMinutes: number;
  recommendedVisitTime: string;
  openingHoursMode: string;
  openingTime: string | null;
  closingTime: string | null;
  weeklyClosureDays: string[] | null;
  indicativeEntryFeePaise: number | null;
  walkingIntensity: string;
  accessibilityInfo: string | null;
  transportMode: string;
  images: string[] | null;
  isActive: boolean;
  latitude: string | null;
  longitude: string | null;
  coordinateSource?: string | null;
  coordinateVerificationStatus?: string | null;
}

interface AttractionEditorDrawerProps {
  open: boolean;
  attraction: AttractionRecordForEdit | null;
  defaultDestination?: string;
  onClose: () => void;
  onSaved?: () => void;
}

export default function AttractionEditorDrawer({
  open,
  attraction,
  defaultDestination = "",
  onClose,
  onSaved,
}: AttractionEditorDrawerProps) {
  const utils = trpc.useUtils();
  const isEditing = attraction !== null;

  const [name, setName] = useState("");
  const [destination, setDestination] = useState(defaultDestination);
  const [zone, setZone] = useState("");
  const [category, setCategory] = useState<AttractionCategory>("heritage");
  const [shortDescription, setShortDescription] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [estimatedVisitMinutes, setEstimatedVisitMinutes] = useState("45");
  const [recommendedVisitTime, setRecommendedVisitTime] =
    useState<RecommendedVisitTime>("anytime");
  const [openingHoursMode, setOpeningHoursMode] =
    useState<OpeningHoursMode>("fixed_hours");
  const [openingTime, setOpeningTime] = useState("09:00");
  const [closingTime, setClosingTime] = useState("18:00");
  const [weeklyClosureDays, setWeeklyClosureDays] = useState<WeeklyClosureDay[]>(
    [],
  );
  const [entryFeeMode, setEntryFeeMode] = useState<
    "unknown" | "free" | "paid"
  >("unknown");
  const [entryFeeRupees, setEntryFeeRupees] = useState("");

  const [walkingIntensity, setWalkingIntensity] =
    useState<WalkingIntensity>("moderate");
  const [accessibilityInfo, setAccessibilityInfo] = useState("");
  const [transportMode, setTransportMode] = useState<
    "road" | "ferry_or_non_road"
  >("road");

  const [images, setImages] = useState<string[]>([]);
  const [newImageUrl, setNewImageUrl] = useState("");
  const [isDirty, setIsDirty] = useState(false);

  const [syncedKey, setSyncedKey] = useState("");
  const currentKey = open
    ? attraction
      ? `edit-${attraction.id}-${attraction.name}-${attraction.isActive}`
      : `new-${defaultDestination}`
    : "closed";

  if (open && currentKey !== syncedKey) {
    if (!attraction) {
      setName("");
      setDestination(defaultDestination);
      setZone("");
      setCategory("heritage");
      setShortDescription("");
      setIsActive(true);
      setEstimatedVisitMinutes("45");
      setRecommendedVisitTime("anytime");
      setOpeningHoursMode("fixed_hours");
      setOpeningTime("09:00");
      setClosingTime("18:00");
      setWeeklyClosureDays([]);
      setEntryFeeMode("unknown");
      setEntryFeeRupees("");
      setWalkingIntensity("moderate");
      setAccessibilityInfo("");
      setTransportMode("road");
      setImages([]);
      setNewImageUrl("");
      setIsDirty(false);
    } else {
      setName(attraction.name);
      setDestination(attraction.destination);
      setZone(attraction.zone);
      setCategory(
        (ATTRACTION_CATEGORIES.includes(
          attraction.category as AttractionCategory,
        )
          ? attraction.category
          : "heritage") as AttractionCategory,
      );
      setShortDescription(attraction.shortDescription ?? "");
      setIsActive(attraction.isActive);
      setEstimatedVisitMinutes(String(attraction.estimatedVisitMinutes ?? 45));
      setRecommendedVisitTime(
        (RECOMMENDED_VISIT_TIMES.includes(
          attraction.recommendedVisitTime as RecommendedVisitTime,
        )
          ? attraction.recommendedVisitTime
          : "anytime") as RecommendedVisitTime,
      );
      setOpeningHoursMode(
        (OPENING_HOURS_MODES.includes(
          attraction.openingHoursMode as OpeningHoursMode,
        )
          ? attraction.openingHoursMode
          : "unknown") as OpeningHoursMode,
      );
      setOpeningTime(attraction.openingTime ?? "09:00");
      setClosingTime(attraction.closingTime ?? "18:00");
      setWeeklyClosureDays(
        (Array.isArray(attraction.weeklyClosureDays)
          ? attraction.weeklyClosureDays.filter((d) =>
              WEEKLY_CLOSURE_DAYS.includes(d as WeeklyClosureDay),
            )
          : []) as WeeklyClosureDay[],
      );
      if (attraction.indicativeEntryFeePaise === null) {
        setEntryFeeMode("unknown");
        setEntryFeeRupees("");
      } else if (attraction.indicativeEntryFeePaise === 0) {
        setEntryFeeMode("free");
        setEntryFeeRupees("0");
      } else {
        setEntryFeeMode("paid");
        setEntryFeeRupees(paiseToRupeesInput(attraction.indicativeEntryFeePaise));
      }
      setWalkingIntensity(
        (WALKING_INTENSITIES.includes(
          attraction.walkingIntensity as WalkingIntensity,
        )
          ? attraction.walkingIntensity
          : "moderate") as WalkingIntensity,
      );
      setAccessibilityInfo(attraction.accessibilityInfo ?? "");
      setTransportMode(
        attraction.transportMode === "ferry_or_non_road"
          ? "ferry_or_non_road"
          : "road",
      );
      setImages(Array.isArray(attraction.images) ? attraction.images : []);
      setNewImageUrl("");
      setIsDirty(false);
    }
    setSyncedKey(currentKey);
  }

  const createMutation = trpc.localTour.admin.createAttraction.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.localTour.admin.listAttractions.invalidate(),
        utils.localTour.admin.listDestinationSummaries.invalidate(),
      ]);
      toast.success("Attraction created.");
      setIsDirty(false);
      onSaved?.();
      onClose();
    },
    onError: (err) => toast.error(err.message || "Failed to create attraction."),
  });

  const updateMutation = trpc.localTour.admin.updateAttraction.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.localTour.admin.listAttractions.invalidate(),
        utils.localTour.admin.getPackagePlanningConfig.invalidate(),
        utils.localTour.admin.listDestinationSummaries.invalidate(),
      ]);
      toast.success("Attraction updated.");
      setIsDirty(false);
      onSaved?.();
      onClose();
    },
    onError: (err) => toast.error(err.message || "Failed to update attraction."),
  });

  const attemptClose = () => {
    if (isDirty) {
      const ok = window.confirm(
        "You have unsaved attraction changes. Discard and close?",
      );
      if (!ok) return;
    }
    setIsDirty(false);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") attemptClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!open) return null;

  const isSaving = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !destination.trim() || !zone.trim()) {
      toast.error("Name, destination, and area/zone are required.");
      return;
    }

    let indicativeEntryFeePaise: number | null = null;
    if (entryFeeMode === "free") {
      indicativeEntryFeePaise = 0;
    } else if (entryFeeMode === "paid") {
      try {
        indicativeEntryFeePaise = rupeesToPaise(entryFeeRupees.trim() || "0");
      } catch {
        toast.error("Enter a valid entry fee in INR.");
        return;
      }
    }

    const visitMinutes = Math.max(
      10,
      Math.min(720, Number.parseInt(estimatedVisitMinutes, 10) || 45),
    );

    const payload = {
      name: name.trim(),
      destination: destination.trim(),
      zone: zone.trim(),
      category,
      shortDescription:
        shortDescription.trim() || `${name.trim()} in ${zone.trim()}`,
      isActive,
      estimatedVisitMinutes: visitMinutes,
      recommendedVisitTime,
      openingHoursMode,
      openingTime:
        openingHoursMode === "fixed_hours" ? openingTime.trim() || null : null,
      closingTime:
        openingHoursMode === "fixed_hours" ? closingTime.trim() || null : null,
      weeklyClosureDays,
      indicativeEntryFeePaise,
      walkingIntensity,
      accessibilityInfo: accessibilityInfo.trim() || null,
      transportMode,
      images,
    };

    if (isEditing && attraction) {
      updateMutation.mutate({ id: attraction.id, ...payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#071D33]/50 backdrop-blur-[1px]"
        onClick={attemptClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? "Edit attraction" : "Add attraction"}
        className="relative z-10 w-full sm:w-[560px] lg:w-[640px] h-full bg-[#F5F7FA] border-l border-[#E2E8F0] shadow-2xl flex flex-col"
      >
        <div className="h-14 px-5 bg-white border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
          <h2 className="rp-admin-heading font-bold text-base text-[#102A43] truncate">
            {isEditing ? `Edit Attraction: ${attraction?.name}` : "Add Attraction"}
          </h2>
          <button
            type="button"
            onClick={attemptClose}
            aria-label="Close attraction editor"
            className="p-2 rounded-xl text-[#64748B] hover:text-[#102A43] hover:bg-[#F5F7FA]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-5 space-y-4 text-xs"
        >
          {isEditing && (
            <div className="rounded-xl bg-[#FFFBEB] border border-amber-200 px-3.5 py-2.5 flex items-start gap-2 text-[#92400E]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Changes to this attraction may affect other packages that use it.
              </span>
            </div>
          )}

          {/* SECTION 1 — Basic Information */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3">
            <h3 className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
              1. Basic Information
            </h3>
            <div>
              <label className="block font-semibold text-[#102A43] mb-1">
                Attraction Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Destination *
                </label>
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => {
                    setDestination(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Area / Zone *
                </label>
                <input
                  type="text"
                  required
                  value={zone}
                  onChange={(e) => {
                    setZone(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value as AttractionCategory);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs text-[#102A43]"
                >
                  {ATTRACTION_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-[#102A43] mb-1">
                Short Description
              </label>
              <textarea
                rows={2}
                value={shortDescription}
                onChange={(e) => {
                  setShortDescription(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-xl border border-[#CBD5E1] p-2.5 text-xs text-[#102A43]"
              />
            </div>
            <label className="inline-flex items-center gap-2 font-semibold text-[#102A43]">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => {
                  setIsActive(e.target.checked);
                  setIsDirty(true);
                }}
              />
              Active across destination catalogue
            </label>
          </div>

          {/* SECTION 2 — Visit Planning */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3">
            <h3 className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
              2. Visit Planning
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Est. Visit Duration (min)
                </label>
                <input
                  type="number"
                  min={10}
                  max={720}
                  value={estimatedVisitMinutes}
                  onChange={(e) => {
                    setEstimatedVisitMinutes(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Recommended Time
                </label>
                <select
                  value={recommendedVisitTime}
                  onChange={(e) => {
                    setRecommendedVisitTime(
                      e.target.value as RecommendedVisitTime,
                    );
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs text-[#102A43]"
                >
                  {RECOMMENDED_VISIT_TIMES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Opening Hours Mode
                </label>
                <select
                  value={openingHoursMode}
                  onChange={(e) => {
                    setOpeningHoursMode(e.target.value as OpeningHoursMode);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs text-[#102A43]"
                >
                  {OPENING_HOURS_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {openingHoursMode === "fixed_hours" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Opening Time (HH:MM)
                  </label>
                  <input
                    type="text"
                    value={openingTime}
                    onChange={(e) => {
                      setOpeningTime(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="09:00"
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Closing Time (HH:MM)
                  </label>
                  <input
                    type="text"
                    value={closingTime}
                    onChange={(e) => {
                      setClosingTime(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="18:00"
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                  />
                </div>
              </div>
            )}

            <div>
              <span className="block font-semibold text-[#102A43] mb-1.5">
                Weekly Closures
              </span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKLY_CLOSURE_DAYS.map((day) => {
                  const active = weeklyClosureDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => {
                        setWeeklyClosureDays((prev) =>
                          prev.includes(day)
                            ? prev.filter((d) => d !== day)
                            : [...prev, day],
                        );
                        setIsDirty(true);
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold capitalize ${
                        active
                          ? "bg-[#102A43] text-white border-[#102A43]"
                          : "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]"
                      }`}
                    >
                      {day.slice(0, 3)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Entry Fee Status
                </label>
                <select
                  value={entryFeeMode}
                  onChange={(e) => {
                    setEntryFeeMode(e.target.value as typeof entryFeeMode);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs text-[#102A43]"
                >
                  <option value="unknown">Unknown / Not Confirmed</option>
                  <option value="free">Free Entry (₹0)</option>
                  <option value="paid">Configured Paid Entry (INR)</option>
                </select>
              </div>
              {entryFeeMode === "paid" && (
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Indicative Entry Fee (INR)
                  </label>
                  <input
                    type="text"
                    value={entryFeeRupees}
                    onChange={(e) => {
                      setEntryFeeRupees(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="e.g. 50"
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* SECTION 3 — Visitor Requirements */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3">
            <h3 className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
              3. Visitor Requirements
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Walking Intensity
                </label>
                <select
                  value={walkingIntensity}
                  onChange={(e) => {
                    setWalkingIntensity(e.target.value as WalkingIntensity);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs text-[#102A43]"
                >
                  {WALKING_INTENSITIES.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Transport Mode
                </label>
                <select
                  value={transportMode}
                  onChange={(e) => {
                    setTransportMode(
                      e.target.value as "road" | "ferry_or_non_road",
                    );
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs text-[#102A43]"
                >
                  <option value="road">Road Accessible</option>
                  <option value="ferry_or_non_road">
                    Ferry / Non-Road Transfer
                  </option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-[#102A43] mb-1">
                Accessibility & Advisories
              </label>
              <input
                type="text"
                value={accessibilityInfo}
                onChange={(e) => {
                  setAccessibilityInfo(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Wheelchair access, steps, dress code..."
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
              />
            </div>
          </div>

          {/* SECTION 4 — Images */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3">
            <h3 className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
              4. Images
            </h3>
            <div className="flex flex-col sm:flex-row gap-2 items-end">
              <div className="flex-1 w-full">
                <ImageUrlField
                  label="Add Photo URL"
                  value={newImageUrl}
                  onChange={setNewImageUrl}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const trimmed = newImageUrl.trim();
                  if (!trimmed || !isValidImageUrl(trimmed)) {
                    toast.error("Provide a valid image URL or /images/... path.");
                    return;
                  }
                  setImages((prev) => [...prev, trimmed]);
                  setNewImageUrl("");
                  setIsDirty(true);
                }}
                className="h-9 px-3.5 rounded-xl bg-[#102A43] text-white font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Add Photo
              </button>
            </div>
            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                {images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative border border-[#E2E8F0] rounded-xl overflow-hidden bg-[#F8FAFC]"
                  >
                    <img
                      src={url}
                      alt={`${name || "Attraction"} ${idx + 1}`}
                      className="w-full h-20 object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Remove photo ${idx + 1}`}
                      onClick={() => {
                        setImages((prev) => prev.filter((_, i) => i !== idx));
                        setIsDirty(true);
                      }}
                      className="absolute top-1 right-1 p-1 rounded-lg bg-white/90 text-[#DC2626] shadow-xs"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="sticky bottom-0 bg-white border-t border-[#E2E8F0] -mx-5 px-5 py-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={attemptClose}
              className="h-9 px-4 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="h-9 px-5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] disabled:opacity-60 text-xs font-bold text-[#102A43] inline-flex items-center gap-1.5"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isEditing ? "Save Attraction" : "Create Attraction"}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
