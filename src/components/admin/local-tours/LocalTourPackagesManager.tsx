import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  MapPin,
  Plus,
  Search,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Archive,
  Loader2,
  Map,
  Trash2,
  X,
  Car,
  Calendar,
  Hotel,
  Sparkles,
  Percent,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import ImageUrlField from "./ImageUrlField";
import {
  isValidImageUrl,
  slugifyTitle,
  type LocalToursTabId,
} from "./utils";

interface GalleryItem {
  url: string;
  alt: string;
  caption: string;
}

interface PackageFormState {
  title: string;
  slug: string;
  departureCity: string;
  destination: string;
  shortDescription: string;
  description: string;
  durationDays: string;
  durationNights: string;
  totalDistanceKm: string;
  heroImage: string;
  galleryImages: GalleryItem[];
  inclusions: string[];
  exclusions: string[];
  importantInformation: string;
  cancellationPolicy: string;
  isActive: boolean;
}

const EMPTY_FORM: PackageFormState = {
  title: "",
  slug: "",
  departureCity: "Pune",
  destination: "",
  shortDescription: "",
  description: "",
  durationDays: "1",
  durationNights: "0",
  totalDistanceKm: "",
  heroImage: "",
  galleryImages: [],
  inclusions: [""],
  exclusions: [""],
  importantInformation: "",
  cancellationPolicy: "",
  isActive: true,
};

interface LocalTourPackagesManagerProps {
  openCreateOnMount?: boolean;
  onConsumeOpenCreate?: () => void;
  onJumpToSection: (tab: LocalToursTabId, packageId: number) => void;
}

export default function LocalTourPackagesManager({
  openCreateOnMount = false,
  onConsumeOpenCreate,
  onJumpToSection,
}: LocalTourPackagesManagerProps) {
  const utils = trpc.useUtils();
  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "draft">(
    "all",
  );

  const [isModalOpen, setIsModalOpen] = useState(openCreateOnMount);
  const [modalStep, setModalStep] = useState<"basic" | "media" | "policies">(
    "basic",
  );
  const [editingId, setEditingId] = useState<number | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [form, setForm] = useState<PackageFormState>(EMPTY_FORM);

  const [duplicateTarget, setDuplicateTarget] = useState<{
    id: number;
    title: string;
    slug: string;
  } | null>(null);
  const [dupTitle, setDupTitle] = useState("");
  const [dupSlug, setDupSlug] = useState("");

  const { data: packages, isLoading } =
    trpc.localTour.admin.listPackages.useQuery();

  const invalidatePackageQueries = async (pkgId?: number) => {
    await utils.localTour.admin.listPackages.invalidate();
    if (pkgId) {
      await utils.localTour.admin.getPackage.invalidate({ id: pkgId });
    }
    await utils.localTour.list.invalidate();
    await utils.localTour.listDepartureCities.invalidate();
  };

  const createMutation = trpc.localTour.admin.createPackage.useMutation({
    onSuccess: async () => {
      toast.success("Local tour package created.");
      await invalidatePackageQueries();
      setIsDirty(false);
      setIsModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const updateMutation = trpc.localTour.admin.updatePackage.useMutation({
    onSuccess: async (updated) => {
      toast.success("Local tour package updated.");
      await invalidatePackageQueries(updated?.id);
      setIsDirty(false);
      setIsModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const setActiveMutation = trpc.localTour.admin.setPackageActive.useMutation({
    onSuccess: async (updated) => {
      toast.success(
        updated?.isActive ? "Package published." : "Package moved to draft.",
      );
      await invalidatePackageQueries(updated?.id);
    },
    onError: (err) => toast.error(err.message),
  });

  const duplicateMutation = trpc.localTour.admin.duplicatePackage.useMutation({
    onSuccess: async (created) => {
      toast.success(`Duplicated as "${created.title}" (Draft).`);
      await invalidatePackageQueries();
      setDuplicateTarget(null);
    },
    onError: (err) => toast.error(err.message),
  });

  const openCreateModal = () => {
    setEditingId(null);
    setSlugTouched(false);
    setModalStep("basic");
    setForm(EMPTY_FORM);
    setIsDirty(false);
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (openCreateOnMount) {
      onConsumeOpenCreate?.();
    }
  }, [openCreateOnMount, onConsumeOpenCreate]);

  const openEditModal = (pkg: NonNullable<typeof packages>[number]) => {
    setEditingId(pkg.id);
    setSlugTouched(true);
    setModalStep("basic");
    setForm({
      title: pkg.title,
      slug: pkg.slug,
      departureCity: pkg.departureCity,
      destination: pkg.destination,
      shortDescription: pkg.shortDescription ?? "",
      description: pkg.description ?? "",
      durationDays: String(pkg.durationDays),
      durationNights: String(pkg.durationNights),
      totalDistanceKm:
        pkg.totalDistanceKm !== null && pkg.totalDistanceKm !== undefined
          ? String(pkg.totalDistanceKm)
          : "",
      heroImage: pkg.heroImage ?? "",
      galleryImages: (pkg.galleryImages ?? []).map((g) => ({
        url: g.url,
        alt: g.alt ?? "",
        caption: g.caption ?? "",
      })),
      inclusions:
        pkg.inclusions && pkg.inclusions.length > 0 ? pkg.inclusions : [""],
      exclusions:
        pkg.exclusions && pkg.exclusions.length > 0 ? pkg.exclusions : [""],
      importantInformation: pkg.importantInformation ?? "",
      cancellationPolicy: pkg.cancellationPolicy ?? "",
      isActive: pkg.isActive,
    });
    setIsDirty(false);
    setIsModalOpen(true);
  };

  const requestCloseModal = () => {
    if (isDirty && !confirm("Discard unsaved changes to this package?")) {
      return;
    }
    setIsDirty(false);
    setIsModalOpen(false);
  };

  const updateForm = <K extends keyof PackageFormState>(
    key: K,
    value: PackageFormState[K],
  ) => {
    setIsDirty(true);
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const distinctCities = useMemo(() => {
    const set = new Set<string>();
    for (const p of packages ?? []) {
      if (p.departureCity) set.add(p.departureCity);
    }
    return Array.from(set).sort();
  }, [packages]);

  const filteredPackages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (packages ?? []).filter((p) => {
      if (cityFilter !== "all" && p.departureCity !== cityFilter) return false;
      if (statusFilter === "active" && !p.isActive) return false;
      if (statusFilter === "draft" && p.isActive) return false;
      if (q) {
        const hay =
          `${p.title} ${p.destination} ${p.departureCity} ${p.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [packages, search, cityFilter, statusFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const days = Number.parseInt(form.durationDays, 10);
    const nights = Number.parseInt(form.durationNights || "0", 10);
    const dist =
      form.totalDistanceKm.trim() === ""
        ? null
        : Number.parseInt(form.totalDistanceKm, 10);

    if (!Number.isInteger(days) || days <= 0) {
      toast.error("Duration days must be a positive integer.");
      setModalStep("basic");
      return;
    }
    if (!Number.isInteger(nights) || nights < 0) {
      toast.error("Duration nights must be 0 or greater.");
      setModalStep("basic");
      return;
    }
    if (dist !== null && (!Number.isInteger(dist) || dist < 0)) {
      toast.error("Total distance must be a non-negative integer.");
      setModalStep("basic");
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) {
      toast.error(
        "Slug must contain only lowercase letters, numbers, and single hyphens.",
      );
      setModalStep("basic");
      return;
    }
    if (!isValidImageUrl(form.heroImage)) {
      toast.error("Hero image must be a valid URL or /images/... path.");
      setModalStep("media");
      return;
    }

    const cleanedGallery = form.galleryImages
      .filter((g) => g.url.trim() !== "")
      .map((g) => ({
        url: g.url.trim(),
        alt: g.alt.trim() || undefined,
        caption: g.caption.trim() || undefined,
      }));

    if (cleanedGallery.some((g) => !isValidImageUrl(g.url))) {
      toast.error("All gallery images must use URL or /images/... paths (no base64).");
      setModalStep("media");
      return;
    }

    const payload = {
      title: form.title.trim(),
      slug: form.slug.trim(),
      departureCity: form.departureCity.trim(),
      destination: form.destination.trim(),
      shortDescription: form.shortDescription.trim() || null,
      description: form.description.trim() || null,
      durationDays: days,
      durationNights: nights,
      totalDistanceKm: dist,
      heroImage: form.heroImage.trim() || null,
      galleryImages: cleanedGallery,
      inclusions: form.inclusions.map((s) => s.trim()).filter(Boolean),
      exclusions: form.exclusions.map((s) => s.trim()).filter(Boolean),
      importantInformation: form.importantInformation.trim() || null,
      cancellationPolicy: form.cancellationPolicy.trim() || null,
      isActive: form.isActive,
    };

    if (editingId !== null) {
      updateMutation.mutate({ id: editingId, ...payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">
            Local Tour Packages
          </h1>
          <p className="text-sm text-[#CED0CE]/70 mt-0.5">
            Create, edit, publish/draft, and duplicate vehicle-based local tours.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="bg-[#FFD60A] text-[#001233] px-4 py-2.5 rounded-xl font-body font-semibold text-sm hover:bg-[#e6c109] transition flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Tour Package
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-xl p-4">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-[#CED0CE]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by title, destination, slug..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl pl-10 pr-4 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
          />
        </div>
        <div className="md:col-span-3">
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
          >
            <option value="all">All Departure Cities</option>
            {distinctCities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | "active" | "draft")
            }
            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
          >
            <option value="all">All Statuses</option>
            <option value="active">Published Only</option>
            <option value="draft">Draft / Archived Only</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
        </div>
      ) : filteredPackages.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredPackages.map((pkg) => (
            <div
              key={pkg.id}
              className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {pkg.heroImage ? (
                      <img
                        src={pkg.heroImage}
                        alt={pkg.title}
                        className="w-16 h-16 rounded-xl object-cover border border-[#F7FFF7]/10 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-[#001233]/60 border border-[#F7FFF7]/10 flex items-center justify-center shrink-0">
                        <Map className="w-6 h-6 text-[#FFD60A]/60" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="font-display font-bold text-[#F7FFF7] text-lg truncate">
                        {pkg.title}
                      </h3>
                      <p className="text-xs text-[#CED0CE]/70 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 text-[#FFD60A] shrink-0" />
                        <span>
                          {pkg.departureCity} → {pkg.destination}
                        </span>
                      </p>
                      <p className="text-[11px] font-mono-display text-[#CED0CE]/50 mt-0.5 truncate">
                        /{pkg.slug}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full shrink-0 font-medium ${
                      pkg.isActive
                        ? "bg-green-500/20 text-green-400"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {pkg.isActive ? "Published" : "Draft"}
                  </span>
                </div>

                {pkg.shortDescription && (
                  <p className="text-xs text-[#CED0CE]/80 mt-3 line-clamp-2">
                    {pkg.shortDescription}
                  </p>
                )}

                <div className="flex flex-wrap gap-3 text-xs text-[#CED0CE] mt-3">
                  <span>
                    {pkg.durationDays}D / {pkg.durationNights}N
                  </span>
                  {pkg.totalDistanceKm !== null && (
                    <span>• {pkg.totalDistanceKm} km</span>
                  )}
                  <span>
                    • {pkg.inclusions?.length ?? 0} inclusions
                  </span>
                </div>
              </div>

              {/* Jump to module editors */}
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#F7FFF7]/5">
                {[
                  { tab: "lt_vehicles" as LocalToursTabId, label: "Pricing", icon: Car },
                  { tab: "lt_itineraries" as LocalToursTabId, label: "Itinerary", icon: Calendar },
                  { tab: "lt_hotels" as LocalToursTabId, label: "Hotels", icon: Hotel },
                  { tab: "lt_addons" as LocalToursTabId, label: "Add-ons", icon: Sparkles },
                  { tab: "lt_pricing" as LocalToursTabId, label: "Seasonal", icon: Percent },
                ].map((link) => (
                  <button
                    key={link.tab}
                    type="button"
                    onClick={() => onJumpToSection(link.tab, pkg.id)}
                    className="text-xs px-2.5 py-1 rounded-lg bg-[#001233]/50 border border-[#F7FFF7]/10 text-[#CED0CE] hover:text-[#FFD60A] hover:border-[#FFD60A]/40 transition flex items-center gap-1"
                  >
                    <link.icon className="w-3 h-3" />
                    {link.label}
                  </button>
                ))}
              </div>

              {/* Primary CRUD Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F7FFF7]/10">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(pkg)}
                    className="text-xs font-semibold text-[#FFD60A] hover:underline flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDuplicateTarget({
                        id: pkg.id,
                        title: pkg.title,
                        slug: pkg.slug,
                      });
                      setDupTitle(`${pkg.title} (Copy)`);
                      setDupSlug(`${pkg.slug}-copy`);
                    }}
                    className="text-xs font-semibold text-sky-400 hover:underline flex items-center gap-1 ml-2"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Duplicate
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={setActiveMutation.isPending}
                    onClick={() => {
                      const nextActive = !pkg.isActive;
                      if (
                        !nextActive &&
                        !confirm(
                          `Unpublish "${pkg.title}"? Customers will no longer see it publicly.`,
                        )
                      ) {
                        return;
                      }
                      setActiveMutation.mutate({
                        id: pkg.id,
                        isActive: nextActive,
                      });
                    }}
                    className={`text-xs px-3 py-1.5 rounded-lg border flex items-center gap-1.5 transition ${
                      pkg.isActive
                        ? "border-amber-400/30 text-amber-300 hover:bg-amber-500/10"
                        : "border-green-400/30 text-green-400 hover:bg-green-500/10"
                    }`}
                  >
                    {pkg.isActive ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        Unpublish
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Publish
                      </>
                    )}
                  </button>
                  {pkg.isActive && (
                    <button
                      type="button"
                      disabled={setActiveMutation.isPending}
                      onClick={() => {
                        if (
                          confirm(
                            `Archive "${pkg.title}"? Historical bookings/enquiries are preserved.`,
                          )
                        ) {
                          setActiveMutation.mutate({
                            id: pkg.id,
                            isActive: false,
                          });
                        }
                      }}
                      title="Archive / Deactivate package"
                      className="text-xs px-2.5 py-1.5 rounded-lg border border-red-400/20 text-red-300 hover:bg-red-500/10 flex items-center gap-1"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      Archive
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 bg-[#2B2D42]/20 rounded-xl border border-[#F7FFF7]/10">
          <Map className="w-10 h-10 text-[#CED0CE]/30 mx-auto mb-3" />
          <p className="text-[#CED0CE]/70 text-sm">
            No matching local tour packages found.
          </p>
        </div>
      )}

      {/* Duplicate Modal */}
      {duplicateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#001233]/80 backdrop-blur-sm">
          <div className="bg-[#2B2D42] border border-[#F7FFF7]/10 rounded-2xl w-full max-w-md p-6 text-[#F7FFF7] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-xl text-[#FFD60A]">
                Duplicate Package
              </h2>
              <button
                type="button"
                onClick={() => setDuplicateTarget(null)}
                className="text-[#CED0CE] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#CED0CE]/80 mb-4">
              Copies content, itinerary, hotels, add-ons, and vehicle pricing into a new draft package. Historical enquiries and bookings are not copied.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                duplicateMutation.mutate({
                  id: duplicateTarget.id,
                  newTitle: dupTitle.trim() || undefined,
                  newSlug: dupSlug.trim() || undefined,
                });
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  New Title
                </label>
                <input
                  type="text"
                  required
                  value={dupTitle}
                  onChange={(e) => {
                    setDupTitle(e.target.value);
                    setDupSlug(slugifyTitle(e.target.value));
                  }}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                />
              </div>
              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  New Unique Slug
                </label>
                <input
                  type="text"
                  required
                  value={dupSlug}
                  onChange={(e) => setDupSlug(e.target.value)}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7] font-mono-display focus:outline-none focus:border-[#FFD60A]"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDuplicateTarget(null)}
                  className="px-4 py-2 rounded-xl text-sm text-[#CED0CE] hover:bg-[#F7FFF7]/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={duplicateMutation.isPending}
                  className="bg-[#FFD60A] text-[#001233] px-5 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109]"
                >
                  {duplicateMutation.isPending ? "Duplicating..." : "Duplicate"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Package Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#001233]/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-[#2B2D42] border border-[#F7FFF7]/10 rounded-2xl w-full max-w-3xl p-6 text-[#F7FFF7] my-8 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-2xl text-[#FFD60A]">
                {editingId !== null
                  ? "Edit Local Tour Package"
                  : "Create Local Tour Package"}
              </h2>
              <button
                type="button"
                onClick={requestCloseModal}
                className="text-[#CED0CE] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step Tabs */}
            <div className="flex gap-2 border-b border-[#F7FFF7]/10 pb-3 mb-5 overflow-x-auto">
              {[
                { id: "basic" as const, label: "1. Basic Info" },
                { id: "media" as const, label: "2. Hero & Gallery" },
                { id: "policies" as const, label: "3. Inclusions & Policies" },
              ].map((step) => (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setModalStep(step.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                    modalStep === step.id
                      ? "bg-[#FFD60A] text-[#001233]"
                      : "bg-[#001233]/40 text-[#CED0CE] hover:text-white"
                  }`}
                >
                  {step.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {modalStep === "basic" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm text-[#CED0CE] mb-1">
                        Title *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Pune to Mahabaleshwar"
                        value={form.title}
                        onChange={(e) => {
                          const title = e.target.value;
                          setIsDirty(true);
                          setForm((prev) => ({
                            ...prev,
                            title,
                            slug:
                              !slugTouched && editingId === null
                                ? slugifyTitle(title)
                                : prev.slug,
                          }));
                        }}
                        className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-[#CED0CE] mb-1">
                        Slug *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. pune-to-mahabaleshwar"
                        value={form.slug}
                        onChange={(e) => {
                          setSlugTouched(true);
                          updateForm("slug", e.target.value.toLowerCase());
                        }}
                        className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-sm font-mono-display text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm text-[#CED0CE] mb-1">
                        Departure City *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Pune"
                        value={form.departureCity}
                        onChange={(e) =>
                          updateForm("departureCity", e.target.value)
                        }
                        className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-[#CED0CE] mb-1">
                        Destination *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Mahabaleshwar & Panchgani"
                        value={form.destination}
                        onChange={(e) =>
                          updateForm("destination", e.target.value)
                        }
                        className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm text-[#CED0CE] mb-1">
                        Duration Days *
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={form.durationDays}
                        onChange={(e) =>
                          updateForm("durationDays", e.target.value)
                        }
                        className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-[#CED0CE] mb-1">
                        Duration Nights
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={form.durationNights}
                        onChange={(e) =>
                          updateForm("durationNights", e.target.value)
                        }
                        className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-[#CED0CE] mb-1">
                        Total Distance (km)
                      </label>
                      <input
                        type="number"
                        min={0}
                        placeholder="e.g. 260"
                        value={form.totalDistanceKm}
                        onChange={(e) =>
                          updateForm("totalDistanceKm", e.target.value)
                        }
                        className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm text-[#CED0CE] mb-1">
                      Short Description
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      placeholder="Concise summary for package cards"
                      value={form.shortDescription}
                      onChange={(e) =>
                        updateForm("shortDescription", e.target.value)
                      }
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[#CED0CE] mb-1">
                      Full Description
                    </label>
                    <textarea
                      rows={4}
                      placeholder="Detailed overview of the tour..."
                      value={form.description}
                      onChange={(e) =>
                        updateForm("description", e.target.value)
                      }
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-sm text-[#CED0CE] cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => updateForm("isActive", e.target.checked)}
                      className="rounded border-[#F7FFF7]/20 bg-[#001233]"
                    />
                    Publish package immediately
                  </label>
                </div>
              )}

              {modalStep === "media" && (
                <div className="space-y-5">
                  <ImageUrlField
                    label="Hero Image URL or Path"
                    value={form.heroImage}
                    onChange={(val) => updateForm("heroImage", val)}
                    showPresets
                  />

                  <div className="border-t border-[#F7FFF7]/10 pt-4">
                    <div className="flex items-center justify-between mb-3">
                      <label className="text-sm font-semibold text-[#FFD60A]">
                        Gallery Images
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateForm("galleryImages", [
                            ...form.galleryImages,
                            { url: "", alt: "", caption: "" },
                          ])
                        }
                        className="text-xs bg-[#F7FFF7]/10 hover:bg-[#F7FFF7]/20 px-3 py-1.5 rounded-lg"
                      >
                        + Add Gallery Image
                      </button>
                    </div>
                    <div className="space-y-3">
                      {form.galleryImages.map((img, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-[#001233]/40 border border-[#F7FFF7]/10 space-y-2"
                        >
                          <div className="flex gap-2 items-center">
                            <input
                              type="text"
                              placeholder="Image URL or /images/..."
                              value={img.url}
                              onChange={(e) => {
                                const next = [...form.galleryImages];
                                next[idx] = { ...next[idx], url: e.target.value };
                                updateForm("galleryImages", next);
                              }}
                              className="flex-1 bg-[#001233]/60 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-sm text-[#F7FFF7]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateForm(
                                  "galleryImages",
                                  form.galleryImages.filter((_, i) => i !== idx),
                                )
                              }
                              className="text-red-400 hover:text-red-300 p-1"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              placeholder="Alt text (optional)"
                              value={img.alt}
                              onChange={(e) => {
                                const next = [...form.galleryImages];
                                next[idx] = { ...next[idx], alt: e.target.value };
                                updateForm("galleryImages", next);
                              }}
                              className="bg-[#001233]/60 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-xs text-[#F7FFF7]"
                            />
                            <input
                              type="text"
                              placeholder="Caption (optional)"
                              value={img.caption}
                              onChange={(e) => {
                                const next = [...form.galleryImages];
                                next[idx] = {
                                  ...next[idx],
                                  caption: e.target.value,
                                };
                                updateForm("galleryImages", next);
                              }}
                              className="bg-[#001233]/60 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-xs text-[#F7FFF7]"
                            />
                          </div>
                        </div>
                      ))}
                      {form.galleryImages.length === 0 && (
                        <p className="text-xs text-[#CED0CE]/60">
                          No gallery images added yet.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {modalStep === "policies" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <label className="text-sm font-semibold text-green-400">
                          Inclusions
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateForm("inclusions", [...form.inclusions, ""])
                          }
                          className="text-xs bg-[#F7FFF7]/10 px-2 py-1 rounded-lg"
                        >
                          + Add
                        </button>
                      </div>
                      <div className="space-y-2">
                        {form.inclusions.map((inc, idx) => (
                          <div key={idx} className="flex gap-2">
                            <input
                              type="text"
                              placeholder="e.g. Fuel & Driver allowance"
                              value={inc}
                              onChange={(e) => {
                                const next = [...form.inclusions];
                                next[idx] = e.target.value;
                                updateForm("inclusions", next);
                              }}
                              className="flex-1 bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-xs text-[#F7FFF7]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateForm(
                                  "inclusions",
                                  form.inclusions.filter((_, i) => i !== idx),
                                )
                              }
                              className="text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <label className="text-sm font-semibold text-red-400">
                          Exclusions
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateForm("exclusions", [...form.exclusions, ""])
                          }
                          className="text-xs bg-[#F7FFF7]/10 px-2 py-1 rounded-lg"
                        >
                          + Add
                        </button>
                      </div>
                      <div className="space-y-2">
                        {form.exclusions.map((exc, idx) => (
                          <div key={idx} className="flex gap-2">
                            <input
                              type="text"
                              placeholder="e.g. Monument entry tickets"
                              value={exc}
                              onChange={(e) => {
                                const next = [...form.exclusions];
                                next[idx] = e.target.value;
                                updateForm("exclusions", next);
                              }}
                              className="flex-1 bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-xs text-[#F7FFF7]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateForm(
                                  "exclusions",
                                  form.exclusions.filter((_, i) => i !== idx),
                                )
                              }
                              className="text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm text-[#CED0CE] mb-1">
                      Important Information
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Pickup instructions, toll/parking notes, ID requirements..."
                      value={form.importantInformation}
                      onChange={(e) =>
                        updateForm("importantInformation", e.target.value)
                      }
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[#CED0CE] mb-1">
                      Cancellation Policy
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Refund timelines and cancellation terms..."
                      value={form.cancellationPolicy}
                      onChange={(e) =>
                        updateForm("cancellationPolicy", e.target.value)
                      }
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap justify-between items-center gap-3 pt-4 border-t border-[#F7FFF7]/10">
                <div className="flex gap-2">
                  {modalStep !== "basic" && (
                    <button
                      type="button"
                      onClick={() =>
                        setModalStep(
                          modalStep === "policies" ? "media" : "basic",
                        )
                      }
                      className="px-4 py-2 rounded-xl text-xs border border-[#F7FFF7]/15 text-[#CED0CE]"
                    >
                      Previous
                    </button>
                  )}
                  {modalStep !== "policies" && (
                    <button
                      type="button"
                      onClick={() =>
                        setModalStep(
                          modalStep === "basic" ? "media" : "policies",
                        )
                      }
                      className="px-4 py-2 rounded-xl text-xs border border-[#FFD60A]/30 text-[#FFD60A]"
                    >
                      Next Step
                    </button>
                  )}
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={requestCloseModal}
                    className="px-4 py-2 rounded-xl text-sm text-[#CED0CE] hover:bg-[#F7FFF7]/5"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      createMutation.isPending || updateMutation.isPending
                    }
                    className="bg-[#FFD60A] text-[#001233] px-6 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109] disabled:opacity-50"
                  >
                    {createMutation.isPending || updateMutation.isPending
                      ? "Saving..."
                      : editingId !== null
                        ? "Update Package"
                        : "Create Package"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
