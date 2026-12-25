import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Edit3,
  Eye,
  EyeOff,
  MapPin,
  MoreVertical,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import { ATTRACTION_CATEGORIES } from "../../../../../contracts/local-tour-customizer";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../../ui/AdminUiPrimitives";
import AttractionEditorDrawer, {
  type AttractionRecordForEdit,
} from "./AttractionEditorDrawer";
import CoordinateEditorDrawer, {
  type CoordinateAttractionTarget,
} from "./CoordinateEditorDrawer";

interface AttractionCatalogueProps {
  scopedDestinationKey?: string;
  scopedDestinationLabel?: string;
  scopedPackageId?: number | null;
}

export default function AttractionCatalogue({
  scopedDestinationKey,
  scopedDestinationLabel,
}: AttractionCatalogueProps) {
  const utils = trpc.useUtils();

  const [search, setSearch] = useState("");
  const [destFilter, setDestFilter] = useState("all");
  const [zoneFilter, setZoneFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [activeFilter, setActiveFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [coordFilter, setCoordFilter] = useState<
    "all" | "verified" | "needs_review" | "missing" | "road_access" | "no_photo"
  >("all");
  const [sortBy, setSortBy] = useState<
    "name" | "zone" | "duration" | "verification"
  >("name");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<10 | 20 | 50>(20);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingAttraction, setEditingAttraction] =
    useState<AttractionRecordForEdit | null>(null);
  const [coordDrawerOpen, setCoordDrawerOpen] = useState(false);
  const [coordTarget, setCoordTarget] =
    useState<CoordinateAttractionTarget | null>(null);

  const listQuery = trpc.localTour.admin.listAttractions.useQuery(
    scopedDestinationKey ? { destination: scopedDestinationKey } : undefined,
    { staleTime: 20_000 },
  );

  const setActiveMutation = trpc.localTour.admin.setAttractionActive.useMutation(
    {
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.listAttractions.invalidate(),
          utils.localTour.admin.listDestinationSummaries.invalidate(),
        ]);
        toast.success("Attraction active status updated.");
      },
      onError: (err) => toast.error(err.message || "Failed to update status."),
    },
  );

  const deleteMutation = trpc.localTour.admin.deleteAttraction.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.localTour.admin.listAttractions.invalidate(),
        utils.localTour.admin.listDestinationSummaries.invalidate(),
      ]);
      toast.success("Attraction permanently deleted.");
    },
    onError: (err) =>
      toast.error(
        err.message ||
          "Cannot delete attraction while it is referenced by packages or enquiries.",
      ),
  });

  const allRows = useMemo(() => listQuery.data ?? [], [listQuery.data]);

  const destinations = useMemo(
    () =>
      Array.from(new Set(allRows.map((a) => a.destination))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [allRows],
  );
  const zones = useMemo(
    () =>
      Array.from(new Set(allRows.map((a) => a.zone))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [allRows],
  );

  const summary = useMemo(() => {
    let active = 0;
    let missing = 0;
    let needsReview = 0;
    let verified = 0;
    for (const a of allRows) {
      if (a.isActive) active += 1;
      if (a.latitude == null || a.longitude == null) {
        missing += 1;
      } else if (a.coordinateVerificationStatus === "agency_verified") {
        verified += 1;
      } else {
        needsReview += 1;
      }
    }
    return {
      total: allRows.length,
      active,
      missing,
      needsReview,
      verified,
    };
  }, [allRows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allRows.filter((a) => {
      if (!scopedDestinationKey && destFilter !== "all" && a.destination !== destFilter) {
        return false;
      }
      if (zoneFilter !== "all" && a.zone !== zoneFilter) return false;
      if (categoryFilter !== "all" && a.category !== categoryFilter) {
        return false;
      }
      if (activeFilter === "active" && !a.isActive) return false;
      if (activeFilter === "inactive" && a.isActive) return false;
      if (coordFilter === "verified" && a.coordinateVerificationStatus !== "agency_verified") {
        return false;
      }
      if (
        coordFilter === "needs_review" &&
        (a.latitude == null ||
          a.longitude == null ||
          a.coordinateVerificationStatus === "agency_verified")
      ) {
        return false;
      }
      if (
        coordFilter === "missing" &&
        a.latitude != null &&
        a.longitude != null
      ) {
        return false;
      }
      if (
        coordFilter === "road_access" &&
        (a.roadAccessible || (a.roadAccessLatitude != null && a.roadAccessLongitude != null))
      ) {
        return false;
      }
      if (
        coordFilter === "no_photo" &&
        Array.isArray(a.images) &&
        a.images.length > 0
      ) {
        return false;
      }
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.zone.toLowerCase().includes(q) ||
        a.destination.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "zone") return a.zone.localeCompare(b.zone);
      if (sortBy === "duration") {
        return a.estimatedVisitMinutes - b.estimatedVisitMinutes;
      }
      if (sortBy === "verification") {
        return String(a.coordinateVerificationStatus ?? "").localeCompare(
          String(b.coordinateVerificationStatus ?? ""),
        );
      }
      return a.name.localeCompare(b.name);
    });
  }, [
    allRows,
    scopedDestinationKey,
    destFilter,
    zoneFilter,
    categoryFilter,
    activeFilter,
    coordFilter,
    search,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const getCoordBadge = (a: (typeof allRows)[number]) => {
    if (a.latitude == null || a.longitude == null) {
      return <AdminStatusBadge label="Missing Coordinates" tone="error" />;
    }
    if (a.coordinateVerificationStatus === "agency_verified") {
      return <AdminStatusBadge label="Verified" tone="success" />;
    }
    return <AdminStatusBadge label="Needs Review" tone="warning" />;
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Attractions
          </h2>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            {scopedDestinationLabel
              ? `Reusable attraction catalogue for ${scopedDestinationLabel}.`
              : "Global destination-level attraction catalogue and location verification."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingAttraction(null);
            setEditorOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs sm:text-sm font-bold text-[#102A43] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Attraction
        </button>
      </div>

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          { label: "Total", value: summary.total },
          { label: "Active", value: summary.active },
          { label: "Verified Locations", value: summary.verified },
          { label: "Needs Review", value: summary.needsReview },
          { label: "Missing Coordinates", value: summary.missing },
        ].map((s) => (
          <AdminCard key={s.label} className="px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#64748B]">
              {s.label}
            </span>
            <strong className="rp-admin-heading text-sm font-bold text-[#102A43] tabular-nums">
              {s.value}
            </strong>
          </AdminCard>
        ))}
      </div>

      {/* Search & Filters */}
      <AdminCard className="p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search attraction or area"
              aria-label="Search attraction or area"
              className="w-full h-10 pl-10 pr-3 rounded-xl border border-[#E2E8F0] bg-white text-sm text-[#102A43]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!scopedDestinationKey && (
              <select
                aria-label="Filter by destination"
                value={destFilter}
                onChange={(e) => {
                  setDestFilter(e.target.value);
                  setPage(1);
                }}
                className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#102A43]"
              >
                <option value="all">All Destinations</option>
                {destinations.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter by zone"
              value={zoneFilter}
              onChange={(e) => {
                setZoneFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#102A43]"
            >
              <option value="all">All Areas / Zones</option>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#102A43]"
            >
              <option value="all">All Categories</option>
              {ATTRACTION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c.replace(/_/g, " ")}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by location status"
              value={coordFilter}
              onChange={(e) => {
                setCoordFilter(e.target.value as typeof coordFilter);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#102A43]"
            >
              <option value="all">All Locations</option>
              <option value="verified">Verified</option>
              <option value="needs_review">Needs Review</option>
              <option value="missing">Missing Coordinates</option>
              <option value="road_access">Road Access Review</option>
              <option value="no_photo">Missing Photos</option>
            </select>

            <select
              aria-label="Filter by active status"
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value as typeof activeFilter);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#102A43]"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>

            <select
              aria-label="Sort attractions"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#102A43]"
            >
              <option value="name">Sort: Name</option>
              <option value="zone">Sort: Area</option>
              <option value="duration">Sort: Visit Duration</option>
              <option value="verification">Sort: Verification</option>
            </select>
          </div>
        </div>
      </AdminCard>

      {listQuery.isError && (
        <AdminErrorState
          title="Unable to load attractions"
          message="Please try again. If the problem continues, contact the administrator."
          onRetry={() => listQuery.refetch()}
        />
      )}

      {/* Table & Mobile Cards */}
      <AdminCard className="overflow-visible">
        {listQuery.isLoading ? (
          <div className="p-5">
            <AdminLoadingSkeleton rows={6} />
          </div>
        ) : paged.length === 0 ? (
          <AdminEmptyState
            icon={<Compass className="w-5 h-5" />}
            title="No attractions found"
            description="Adjust your filters or add a new attraction."
          />
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                    <th className="py-3 px-4">Attraction</th>
                    <th className="py-3 px-4">Destination / Area</th>
                    <th className="py-3 px-4">Duration</th>
                    <th className="py-3 px-4">Opening Hours</th>
                    <th className="py-3 px-4">Location Status</th>
                    <th className="py-3 px-4">Active</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {paged.map((a) => {
                    const thumb = Array.isArray(a.images) ? a.images[0] : null;
                    return (
                      <tr key={a.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={a.name}
                                className="w-9 h-9 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#64748B] shrink-0">
                                <MapPin className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-[#102A43] truncate max-w-[220px]">
                                {a.name}
                              </p>
                              <p className="text-[11px] text-[#64748B] capitalize">
                                {a.category.replace(/_/g, " ")}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#334155]">
                          <span className="font-medium text-[#102A43]">
                            {a.destination}
                          </span>
                          <span className="block text-[#64748B]">{a.zone}</span>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                          {a.estimatedVisitMinutes} min
                        </td>
                        <td className="py-3 px-4 text-xs text-[#475569] whitespace-nowrap">
                          {a.openingHoursMode === "fixed_hours"
                            ? `${a.openingTime ?? "?"} – ${a.closingTime ?? "?"}`
                            : a.openingHoursMode === "open_24_hours"
                              ? "Open 24 Hours"
                              : "Hours Unconfirmed"}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {getCoordBadge(a)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <AdminStatusBadge
                            label={a.isActive ? "Active" : "Inactive"}
                            tone={a.isActive ? "success" : "neutral"}
                          />
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 relative">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAttraction(a as AttractionRecordForEdit);
                                setEditorOpen(true);
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#102A43]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCoordTarget(a as CoordinateAttractionTarget);
                                setCoordDrawerOpen(true);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FFF8DD] border border-[#FFC928] text-xs font-semibold text-[#102A43]"
                            >
                              Location
                            </button>
                            <button
                              type="button"
                              aria-label={`More actions for ${a.name}`}
                              onClick={() =>
                                setOpenMenuId((cur) => (cur === a.id ? null : a.id))
                              }
                              className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]"
                            >
                              <MoreVertical className="w-4 h-4 text-[#475569]" />
                            </button>

                            {openMenuId === a.id && (
                              <>
                                <div
                                  className="fixed inset-0 z-20"
                                  onClick={() => setOpenMenuId(null)}
                                />
                                <div className="absolute right-0 top-9 w-48 rounded-xl bg-white border border-[#E2E8F0] shadow-xl p-1.5 z-30 text-left text-xs">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setEditingAttraction(
                                        a as AttractionRecordForEdit,
                                      );
                                      setEditorOpen(true);
                                    }}
                                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#F8FAFC] text-[#102A43] font-medium"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    Edit Details &amp; Photos
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setCoordTarget(
                                        a as CoordinateAttractionTarget,
                                      );
                                      setCoordDrawerOpen(true);
                                    }}
                                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#F8FAFC] text-[#102A43] font-medium"
                                  >
                                    <MapPin className="w-3.5 h-3.5" />
                                    Coordinates &amp; Road Access
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setActiveMutation.mutate({
                                        id: a.id,
                                        isActive: !a.isActive,
                                      });
                                    }}
                                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#F8FAFC] text-[#102A43] font-medium"
                                  >
                                    {a.isActive ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                    {a.isActive
                                      ? "Deactivate Shared"
                                      : "Activate Shared"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      if (
                                        window.confirm(
                                          `Permanently delete "${a.name}"? This only succeeds if it is not referenced by any package or enquiry.`,
                                        )
                                      ) {
                                        deleteMutation.mutate({ id: a.id });
                                      }
                                    }}
                                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-rose-50 text-[#B91C1C] font-medium"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Delete Permanently
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-[#E2E8F0]">
              {paged.map((a) => (
                <div key={a.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#102A43] truncate">
                        {a.name}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {a.destination} • {a.zone} • {a.estimatedVisitMinutes}{" "}
                        min
                      </p>
                    </div>
                    {getCoordBadge(a)}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <AdminStatusBadge
                      label={a.isActive ? "Active" : "Inactive"}
                      tone={a.isActive ? "success" : "neutral"}
                    />
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAttraction(a as AttractionRecordForEdit);
                          setEditorOpen(true);
                        }}
                        className="px-3 py-1 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#102A43]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCoordTarget(a as CoordinateAttractionTarget);
                          setCoordDrawerOpen(true);
                        }}
                        className="px-3 py-1 rounded-lg bg-[#FFC928] text-xs font-bold text-[#102A43]"
                      >
                        Location
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-xs text-[#475569]">
              <div className="flex items-center gap-2">
                <span>
                  Showing {paged.length} of {filtered.length} attractions
                </span>
                <select
                  aria-label="Attractions page size"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value) as 10 | 20 | 50);
                    setPage(1);
                  }}
                  className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs font-semibold text-[#102A43]"
                >
                  <option value={10}>10 / page</option>
                  <option value={20}>20 / page</option>
                  <option value={50}>50 / page</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] bg-white disabled:opacity-40 inline-flex items-center gap-1 font-semibold text-[#102A43]"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Previous
                </button>
                <span className="px-2 font-semibold text-[#102A43]">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] bg-white disabled:opacity-40 inline-flex items-center gap-1 font-semibold text-[#102A43]"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </AdminCard>

      <AttractionEditorDrawer
        open={editorOpen}
        attraction={editingAttraction}
        defaultDestination={scopedDestinationLabel ?? ""}
        onClose={() => setEditorOpen(false)}
      />

      <CoordinateEditorDrawer
        open={coordDrawerOpen}
        attraction={coordTarget}
        onClose={() => setCoordDrawerOpen(false)}
      />
    </div>
  );
}
