import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { trpc } from "@/providers/trpc";
import ImageUrlField from "../ImageUrlField";
import { isValidImageUrl, slugifyTitle } from "../utils";

interface LocalPackageEditorDrawerProps {
  open: boolean;
  packageId: number | null;
  defaultDepartureCity?: string;
  defaultDestination?: string;
  onClose: () => void;
  onSaved?: (savedId: number) => void;
}

interface PackageFormState {
  title: string;
  slug: string;
  departureCity: string;
  destination: string;
  shortDescription: string;
  description: string;
  durationDays: string;
  nights: string;
  totalDistanceKm: string;
  heroImage: string;
  inclusions: string[];
  exclusions: string[];
  importantInformation: string;
  cancellationPolicy: string;
  isCustomizable: boolean;
  oneDaySupported: boolean;
  maxDurationDays: string;
  isActive: boolean;
  isFeatured: boolean;
}

function makeEmptyForm(
  defaultDepartureCity = "Pune",
  defaultDestination = "",
): PackageFormState {
  return {
    title: "",
    slug: "",
    departureCity: defaultDepartureCity,
    destination: defaultDestination,
    shortDescription: "",
    description: "",
    durationDays: "1",
    nights: "0",
    totalDistanceKm: "",
    heroImage: "",
    inclusions: [""],
    exclusions: [""],
    importantInformation: "",
    cancellationPolicy: "",
    isCustomizable: false,
    oneDaySupported: true,
    maxDurationDays: "5",
    isActive: false,
    isFeatured: false,
  };
}

export default function LocalPackageEditorDrawer({
  open,
  packageId,
  defaultDepartureCity = "Pune",
  defaultDestination = "",
  onClose,
  onSaved,
}: LocalPackageEditorDrawerProps) {
  const utils = trpc.useUtils();
  const isEditing = packageId !== null && packageId > 0;

  const pkgQuery = trpc.localTour.admin.getPackage.useQuery(
    { id: packageId ?? 0 },
    { enabled: open && isEditing },
  );

  const [form, setForm] = useState<PackageFormState>(() =>
    makeEmptyForm(defaultDepartureCity, defaultDestination),
  );
  const [slugTouched, setSlugTouched] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [activeSection, setActiveSection] = useState<
    "basic" | "details" | "media" | "policies"
  >("basic");

  const loadedPkg = pkgQuery.data;

  const [syncedPkgKey, setSyncedPkgKey] = useState<string>("");
  const currentPkgKey = isEditing
    ? `edit-${packageId}-${loadedPkg?.updatedAt ?? ""}`
    : `new-${defaultDepartureCity}-${defaultDestination}-${open}`;

  if (open && currentPkgKey !== syncedPkgKey) {
    if (!isEditing) {
      setForm(makeEmptyForm(defaultDepartureCity, defaultDestination));
      setSlugTouched(false);
      setIsDirty(false);
      setActiveSection("basic");
      setSyncedPkgKey(currentPkgKey);
    } else if (loadedPkg) {
      setForm({
        title: loadedPkg.title,
        slug: loadedPkg.slug,
        departureCity: loadedPkg.departureCity,
        destination: loadedPkg.destination,
        shortDescription: loadedPkg.shortDescription ?? "",
        description: loadedPkg.description ?? "",
        durationDays: String(loadedPkg.durationDays ?? 1),
        nights: String(loadedPkg.durationNights ?? 0),
        totalDistanceKm:
          loadedPkg.totalDistanceKm !== null &&
          loadedPkg.totalDistanceKm !== undefined
            ? String(loadedPkg.totalDistanceKm)
            : "",
        heroImage: loadedPkg.heroImage ?? "",
        inclusions:
          Array.isArray(loadedPkg.inclusions) && loadedPkg.inclusions.length > 0
            ? loadedPkg.inclusions
            : [""],
        exclusions:
          Array.isArray(loadedPkg.exclusions) && loadedPkg.exclusions.length > 0
            ? loadedPkg.exclusions
            : [""],
        importantInformation: loadedPkg.importantInformation ?? "",
        cancellationPolicy: loadedPkg.cancellationPolicy ?? "",
        isCustomizable: Boolean(loadedPkg.isCustomizable),
        oneDaySupported: Boolean(
          loadedPkg.planningPolicy?.oneDaySupported ??
            loadedPkg.durationDays <= 1,
        ),
        maxDurationDays: String(loadedPkg.maxDurationDays ?? 5),
        isActive: Boolean(loadedPkg.isActive),
        isFeatured: false,
      });
      setSlugTouched(true);
      setIsDirty(false);
      setSyncedPkgKey(currentPkgKey);
    }
  }

  const createMutation = trpc.localTour.admin.createPackage.useMutation({
    onSuccess: async (created) => {
      await Promise.all([
        utils.localTour.admin.listPackages.invalidate(),
        utils.localTour.admin.listDestinationSummaries.invalidate(),
      ]);
      toast.success("Tour package created.");
      setIsDirty(false);
      onSaved?.(created.id);
      onClose();
    },
    onError: (err) => toast.error(err.message || "Failed to create package."),
  });

  const updateMutation = trpc.localTour.admin.updatePackage.useMutation({
    onSuccess: async (updated) => {
      await Promise.all([
        utils.localTour.admin.listPackages.invalidate(),
        utils.localTour.admin.listDestinationSummaries.invalidate(),
        utils.localTour.admin.getPackage.invalidate({ id: updated.id }),
      ]);
      toast.success("Tour package updated.");
      setIsDirty(false);
      onSaved?.(updated.id);
      onClose();
    },
    onError: (err) => toast.error(err.message || "Failed to update package."),
  });

  const attemptClose = () => {
    if (isDirty) {
      const ok = window.confirm(
        "You have unsaved package changes. Discard and close?",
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

  const updateField = <K extends keyof PackageFormState>(
    key: K,
    value: PackageFormState[K],
  ) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "title" && !slugTouched && !isEditing) {
        next.slug = slugifyTitle(String(value));
      }
      return next;
    });
    setIsDirty(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.destination.trim()) {
      toast.error("Package title and destination are required.");
      return;
    }
    if (form.heroImage && !isValidImageUrl(form.heroImage)) {
      toast.error("Hero image must be a valid URL or /images/... path.");
      return;
    }

    const durationDays = Math.max(1, Number.parseInt(form.durationDays, 10) || 1);
    const durationNights = Math.max(0, Number.parseInt(form.nights, 10) || 0);
    const totalDistanceKm = form.totalDistanceKm.trim()
      ? Number(form.totalDistanceKm)
      : null;

    const payload = {
      title: form.title.trim(),
      slug: form.slug.trim() || slugifyTitle(form.title),
      departureCity: form.departureCity.trim() || "Pune",
      destination: form.destination.trim(),
      shortDescription: form.shortDescription.trim() || null,
      description: form.description.trim() || null,
      durationDays,
      durationNights,
      totalDistanceKm:
        totalDistanceKm !== null && Number.isFinite(totalDistanceKm)
          ? totalDistanceKm
          : null,
      heroImage: form.heroImage.trim() || null,
      inclusions: form.inclusions.map((s) => s.trim()).filter(Boolean),
      exclusions: form.exclusions.map((s) => s.trim()).filter(Boolean),
      importantInformation: form.importantInformation.trim() || null,
      cancellationPolicy: form.cancellationPolicy.trim() || null,
      isActive: form.isActive,
    };

    if (isEditing && packageId) {
      updateMutation.mutate({
        id: packageId,
        ...payload,
      });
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
        aria-label={isEditing ? "Edit tour package" : "New tour package"}
        className="relative z-10 w-full sm:w-[580px] lg:w-[640px] h-full bg-[#F5F7FA] border-l border-[#E2E8F0] shadow-2xl flex flex-col"
      >
        <div className="h-14 px-5 bg-white border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
          <h2 className="rp-admin-heading font-bold text-base text-[#102A43] truncate">
            {isEditing ? "Edit Tour Package" : "New Tour Package"}
          </h2>
          <button
            type="button"
            onClick={attemptClose}
            aria-label="Close package editor"
            className="p-2 rounded-xl text-[#64748B] hover:text-[#102A43] hover:bg-[#F5F7FA]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Progressive Section Tabs */}
        <div className="px-5 py-2.5 bg-white border-b border-[#E2E8F0] flex gap-2 overflow-x-auto shrink-0">
          {[
            { id: "basic", label: "Basic & Type" },
            { id: "details", label: "Description & Lists" },
            { id: "media", label: "Images" },
            { id: "policies", label: "Policies & Publish" },
          ].map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() =>
                setActiveSection(sec.id as typeof activeSection)
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border ${
                activeSection === sec.id
                  ? "bg-[#102A43] text-white border-[#102A43]"
                  : "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:text-[#102A43]"
              }`}
            >
              {sec.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-5 space-y-4 text-xs"
        >
          {isEditing && pkgQuery.isLoading ? (
            <div className="py-12 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#102A43]" />
            </div>
          ) : (
            <>
              {activeSection === "basic" && (
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3.5">
                  <div>
                    <label className="block font-semibold text-[#102A43] mb-1">
                      Package Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.title}
                      onChange={(e) => updateField("title", e.target.value)}
                      placeholder="e.g. Pune to Mumbai Darshan"
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#102A43] mb-1">
                      URL Slug
                    </label>
                    <input
                      type="text"
                      value={form.slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        updateField("slug", e.target.value);
                      }}
                      placeholder="pune-to-mumbai-darshan"
                      className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43] font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#102A43] mb-1">
                        Departure City *
                      </label>
                      <input
                        type="text"
                        required
                        value={form.departureCity}
                        onChange={(e) =>
                          updateField("departureCity", e.target.value)
                        }
                        className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#102A43] mb-1">
                        Destination *
                      </label>
                      <input
                        type="text"
                        required
                        value={form.destination}
                        onChange={(e) =>
                          updateField("destination", e.target.value)
                        }
                        placeholder="e.g. Mumbai"
                        className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-[#102A43] mb-1">
                        Days
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={form.durationDays}
                        onChange={(e) =>
                          updateField("durationDays", e.target.value)
                        }
                        className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#102A43] mb-1">
                        Nights
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={form.nights}
                        onChange={(e) => updateField("nights", e.target.value)}
                        className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#102A43] mb-1">
                        Distance (km)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.1"
                        value={form.totalDistanceKm}
                        onChange={(e) =>
                          updateField("totalDistanceKm", e.target.value)
                        }
                        className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#E2E8F0] space-y-2.5">
                    <label className="flex items-center gap-2 font-semibold text-[#102A43]">
                      <input
                        type="checkbox"
                        checked={form.isCustomizable}
                        onChange={(e) =>
                          updateField("isCustomizable", e.target.checked)
                        }
                      />
                      Customizable Tour (Attraction-based multi-day planner)
                    </label>
                    <label className="flex items-center gap-2 font-semibold text-[#102A43]">
                      <input
                        type="checkbox"
                        checked={form.oneDaySupported}
                        onChange={(e) =>
                          updateField("oneDaySupported", e.target.checked)
                        }
                      />
                      One-Day Tour Supported
                    </label>
                    <div className="max-w-[180px]">
                      <label className="block font-semibold text-[#102A43] mb-1">
                        Max Tour Duration (Days)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={14}
                        value={form.maxDurationDays}
                        onChange={(e) =>
                          updateField("maxDurationDays", e.target.value)
                        }
                        className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeSection === "details" && (
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3.5">
                  <div>
                    <label className="block font-semibold text-[#102A43] mb-1">
                      Short Description
                    </label>
                    <textarea
                      rows={2}
                      value={form.shortDescription}
                      onChange={(e) =>
                        updateField("shortDescription", e.target.value)
                      }
                      className="w-full rounded-xl border border-[#CBD5E1] p-2.5 text-xs text-[#102A43]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#102A43] mb-1">
                      Full Description
                    </label>
                    <textarea
                      rows={4}
                      value={form.description}
                      onChange={(e) =>
                        updateField("description", e.target.value)
                      }
                      className="w-full rounded-xl border border-[#CBD5E1] p-2.5 text-xs text-[#102A43]"
                    />
                  </div>

                  {/* Inclusions */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#102A43]">
                        Inclusions
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateField("inclusions", [...form.inclusions, ""])
                        }
                        className="text-[#102A43] font-semibold inline-flex items-center gap-1 hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                    {form.inclusions.map((inc, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input
                          type="text"
                          value={inc}
                          onChange={(e) => {
                            const next = [...form.inclusions];
                            next[idx] = e.target.value;
                            updateField("inclusions", next);
                          }}
                          className="flex-1 h-8 rounded-lg border border-[#CBD5E1] px-2.5 text-xs text-[#102A43]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateField(
                              "inclusions",
                              form.inclusions.filter((_, i) => i !== idx),
                            )
                          }
                          className="p-1.5 text-[#DC2626] hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeSection === "media" && (
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3">
                  <ImageUrlField
                    label="Hero Image URL"
                    value={form.heroImage}
                    onChange={(url) => updateField("heroImage", url)}
                  />
                </div>
              )}

              {activeSection === "policies" && (
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3.5">
                  <div>
                    <label className="block font-semibold text-[#102A43] mb-1">
                      Important Information
                    </label>
                    <textarea
                      rows={3}
                      value={form.importantInformation}
                      onChange={(e) =>
                        updateField("importantInformation", e.target.value)
                      }
                      className="w-full rounded-xl border border-[#CBD5E1] p-2.5 text-xs text-[#102A43]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#102A43] mb-1">
                      Cancellation Policy
                    </label>
                    <textarea
                      rows={3}
                      value={form.cancellationPolicy}
                      onChange={(e) =>
                        updateField("cancellationPolicy", e.target.value)
                      }
                      className="w-full rounded-xl border border-[#CBD5E1] p-2.5 text-xs text-[#102A43]"
                    />
                  </div>
                  <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
                    <label className="flex items-center gap-2 font-semibold text-[#102A43]">
                      <input
                        type="checkbox"
                        checked={form.isActive}
                        onChange={(e) =>
                          updateField("isActive", e.target.checked)
                        }
                      />
                      Published on public website
                    </label>
                    <label className="flex items-center gap-2 font-semibold text-[#102A43]">
                      <input
                        type="checkbox"
                        checked={form.isFeatured}
                        onChange={(e) =>
                          updateField("isFeatured", e.target.checked)
                        }
                      />
                      Featured destination package
                    </label>
                  </div>
                </div>
              )}
            </>
          )}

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
              {isEditing ? "Save Package" : "Create Package"}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
