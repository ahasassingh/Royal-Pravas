import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  MapPin,
  MoreVertical,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  groupAdminLocalToursByDestination,
  type AdminDestinationGroup,
  type AdminPackageSummaryItem,
} from "../../../../../contracts/admin-destinations";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../../ui/AdminUiPrimitives";
import LocalPackageEditorDrawer from "./LocalPackageEditorDrawer";

export default function DestinationList() {
  const navigate = useNavigate();
  const utils = trpc.useUtils();

  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "published" | "draft"
  >("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "fixed" | "customizable">(
    "all",
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<10 | 20 | 50>(20);
  const [openMenuGroupId, setOpenMenuGroupId] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPackageId, setEditingPackageId] = useState<number | null>(null);

  const summariesQuery = trpc.localTour.admin.listDestinationSummaries.useQuery(
    undefined,
    { staleTime: 20_000 },
  );

  const setPackageActiveMutation =
    trpc.localTour.admin.setPackageActive.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.listPackages.invalidate(),
          utils.localTour.admin.listDestinationSummaries.invalidate(),
        ]);
        toast.success("Package publication status updated.");
      },
      onError: (err) => toast.error(err.message || "Failed to update status."),
    });

  const updatePackageMutation =
    trpc.localTour.admin.updatePackagePlanningConfig.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.listPackages.invalidate(),
          utils.localTour.admin.listDestinationSummaries.invalidate(),
        ]);
        toast.success("Package customization disabled.");
      },
      onError: (err) => toast.error(err.message || "Failed to update package."),
    });

  const duplicateMutation = trpc.localTour.admin.duplicatePackage.useMutation({
    onSuccess: async (dup) => {
      await Promise.all([
        utils.localTour.admin.listPackages.invalidate(),
        utils.localTour.admin.listDestinationSummaries.invalidate(),
      ]);
      toast.success(`Duplicated as "${dup.title}" (draft).`);
    },
    onError: (err) => toast.error(err.message || "Failed to duplicate."),
  });

  const allPackages = useMemo(
    () => (summariesQuery.data ?? []) as AdminPackageSummaryItem[],
    [summariesQuery.data],
  );

  const allGroups = useMemo(
    () => groupAdminLocalToursByDestination(allPackages),
    [allPackages],
  );

  const departureCities = useMemo(
    () =>
      Array.from(new Set(allGroups.map((g) => g.departureCity))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [allGroups],
  );

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allGroups.filter((g) => {
      if (cityFilter !== "all" && g.departureCity !== cityFilter) return false;
      if (statusFilter === "published" && g.publishedCount === 0) return false;
      if (statusFilter === "draft" && g.draftCount === 0) return false;
      if (typeFilter === "fixed" && g.fixedPackages.length === 0) return false;
      if (typeFilter === "customizable" && g.customizablePackages.length === 0) {
        return false;
      }
      if (!q) return true;
      return (
        g.displayTitle.toLowerCase().includes(q) ||
        g.departureCity.toLowerCase().includes(q) ||
        g.packages.some((p) => p.title.toLowerCase().includes(q))
      );
    });
  }, [allGroups, cityFilter, statusFilter, typeFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredGroups.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedGroups = filteredGroups.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  const stats = useMemo(
    () => ({
      destinations: allGroups.length,
      published: allPackages.filter((p) => p.isActive).length,
      customizable: allPackages.filter((p) => p.isCustomizable).length,
      draft: allPackages.filter((p) => !p.isActive).length,
    }),
    [allGroups, allPackages],
  );

  const openDestination = (group: AdminDestinationGroup) => {
    navigate(
      `/admin/local-tours/destinations/${encodeURIComponent(group.identifier)}`,
    );
  };

  const handleTogglePublish = (pkg: AdminPackageSummaryItem) => {
    const actionWord = pkg.isActive ? "Unpublish" : "Publish";
    const ok = window.confirm(
      `${actionWord} "${pkg.title}" (${pkg.isCustomizable ? "Customizable" : "Fixed"})?`,
    );
    if (!ok) return;
    setPackageActiveMutation.mutate({ id: pkg.id, isActive: !pkg.isActive });
    setOpenMenuGroupId(null);
  };

  const handleDisableCustomization = async (pkg: AdminPackageSummaryItem) => {
    const ok = window.confirm(
      `Disable customization on "${pkg.title}"? This keeps the package record intact without deleting attractions or pricing.`,
    );
    if (!ok) return;
    try {
      const cfg = await utils.localTour.admin.getPackagePlanningConfig.fetch({
        packageId: pkg.id,
      });
      updatePackageMutation.mutate({
        packageId: pkg.id,
        isCustomizable: false,
        maxDurationDays: cfg.maxDurationDays,
        planningPolicy: cfg.planningPolicy,
      });
    } catch {
      toast.error("Could not load package planning policy.");
    }
    setOpenMenuGroupId(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-2xl text-[#102A43]">
            Local Tour Destinations
          </h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Manage destinations, packages and sightseeing plans.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingPackageId(null);
            setEditorOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs sm:text-sm font-bold text-[#102A43] shadow-xs self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Tour Package
        </button>
      </div>

      {/* Concise Inventory Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Destinations", value: stats.destinations },
          { label: "Published Packages", value: stats.published },
          { label: "Customizable Packages", value: stats.customizable },
          { label: "Draft Packages", value: stats.draft },
        ].map((item) => (
          <AdminCard key={item.label} className="px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">
              {item.label}
            </span>
            <strong className="rp-admin-heading text-lg font-bold text-[#102A43] tabular-nums">
              {item.value}
            </strong>
          </AdminCard>
        ))}
      </div>

      {/* Search & Filters */}
      <AdminCard className="p-4">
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
              placeholder="Search destinations or departure cities"
              aria-label="Search destinations or departure cities"
              className="w-full h-10 pl-10 pr-3 rounded-xl border border-[#E2E8F0] bg-white text-sm text-[#102A43]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by departure city"
              value={cityFilter}
              onChange={(e) => {
                setCityFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#102A43]"
            >
              <option value="all">All Departure Cities</option>
              {departureCities.map((c) => (
                <option key={c} value={c}>
                  From {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by publication status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as typeof statusFilter);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#102A43]"
            >
              <option value="all">All Statuses</option>
              <option value="published">Has Published</option>
              <option value="draft">Has Draft / Inactive</option>
            </select>

            <select
              aria-label="Filter by package type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as typeof typeFilter);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#102A43]"
            >
              <option value="all">All Package Types</option>
              <option value="fixed">Fixed Packages</option>
              <option value="customizable">Customizable Packages</option>
            </select>
          </div>
        </div>
      </AdminCard>

      {summariesQuery.isError && (
        <AdminErrorState
          title="Unable to load destinations"
          message="Please try again. If the problem continues, contact the administrator."
          onRetry={() => summariesQuery.refetch()}
        />
      )}

      {/* Table & Mobile Cards */}
      <AdminCard className="overflow-visible">
        {summariesQuery.isLoading ? (
          <div className="p-5">
            <AdminLoadingSkeleton rows={5} />
          </div>
        ) : pagedGroups.length === 0 ? (
          <AdminEmptyState
            icon={<MapPin className="w-5 h-5" />}
            title="No destinations match your filters"
            description="Adjust your search or create a new local tour package."
          />
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                    <th className="py-3 px-4">Destination</th>
                    <th className="py-3 px-4">Departure City</th>
                    <th className="py-3 px-4">Fixed</th>
                    <th className="py-3 px-4">Customizable</th>
                    <th className="py-3 px-4">Attractions</th>
                    <th className="py-3 px-4">Routing</th>
                    <th className="py-3 px-4">Publication</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {pagedGroups.map((group) => {
                    const primaryPkg =
                      group.customizablePackages[0] ?? group.packages[0];
                    return (
                      <tr
                        key={group.groupId}
                        className="hover:bg-[#F8FAFC] transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3 min-w-0">
                            {group.heroImage ? (
                              <img
                                src={group.heroImage}
                                alt={group.displayTitle}
                                className="w-10 h-10 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#64748B] shrink-0">
                                <MapPin className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => openDestination(group)}
                                className="font-semibold text-[#102A43] hover:underline text-left truncate block max-w-[200px]"
                                title={group.displayTitle}
                              >
                                {group.displayTitle}
                              </button>
                              <p className="text-[11px] text-[#64748B]">
                                {group.packages.length}{" "}
                                {group.packages.length === 1
                                  ? "package"
                                  : "packages"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-[#334155]">
                          {group.departureCity}
                        </td>
                        <td className="py-3.5 px-4 text-xs tabular-nums text-[#334155]">
                          {group.fixedPackages.length > 0 ? (
                            <AdminStatusBadge
                              label={`${group.fixedPackages.length} Fixed`}
                              tone="info"
                            />
                          ) : (
                            <span className="text-[#94A3B8]">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs tabular-nums text-[#334155]">
                          {group.customizablePackages.length > 0 ? (
                            <AdminStatusBadge
                              label={`${group.customizablePackages.length} Custom`}
                              tone="gold"
                            />
                          ) : (
                            <span className="text-[#94A3B8]">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#334155] whitespace-nowrap">
                          <span className="font-semibold text-[#102A43]">
                            {group.activeAttractionCount}
                          </span>{" "}
                          active / {group.attractionCount} assigned
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#475569] whitespace-nowrap">
                          {group.zoneTravelCount} local •{" "}
                          {group.intercityTravelCount} intercity
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-wrap gap-1">
                            {group.publishedCount > 0 && (
                              <AdminStatusBadge
                                label={`${group.publishedCount} Published`}
                                tone="success"
                              />
                            )}
                            {group.draftCount > 0 && (
                              <AdminStatusBadge
                                label={`${group.draftCount} Draft`}
                                tone="neutral"
                              />
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 relative">
                            <button
                              type="button"
                              onClick={() => openDestination(group)}
                              className="px-3.5 py-1.5 rounded-lg bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43]"
                            >
                              Manage
                            </button>
                            {primaryPkg && (
                              <>
                                <button
                                  type="button"
                                  aria-label={`More actions for ${group.displayTitle}`}
                                  onClick={() =>
                                    setOpenMenuGroupId((cur) =>
                                      cur === group.groupId
                                        ? null
                                        : group.groupId,
                                    )
                                  }
                                  className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#475569]"
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </button>
                                {openMenuGroupId === group.groupId && (
                                  <>
                                    <div
                                      className="fixed inset-0 z-20"
                                      onClick={() => setOpenMenuGroupId(null)}
                                    />
                                    <div className="absolute right-0 top-9 w-56 rounded-xl bg-white border border-[#E2E8F0] shadow-xl p-1.5 z-30 text-left text-xs">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuGroupId(null);
                                          setEditingPackageId(primaryPkg.id);
                                          setEditorOpen(true);
                                        }}
                                        className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#F8FAFC] text-[#102A43] font-medium"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                        Edit {primaryPkg.title}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuGroupId(null);
                                          duplicateMutation.mutate({
                                            id: primaryPkg.id,
                                          });
                                        }}
                                        className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#F8FAFC] text-[#102A43] font-medium"
                                      >
                                        <Copy className="w-3.5 h-3.5" />
                                        Duplicate Variant
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleTogglePublish(primaryPkg)
                                        }
                                        className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#F8FAFC] text-[#102A43] font-medium"
                                      >
                                        {primaryPkg.isActive ? (
                                          <EyeOff className="w-3.5 h-3.5" />
                                        ) : (
                                          <Eye className="w-3.5 h-3.5" />
                                        )}
                                        {primaryPkg.isActive
                                          ? "Unpublish Package"
                                          : "Publish Package"}
                                      </button>
                                      {primaryPkg.isCustomizable && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDisableCustomization(
                                              primaryPkg,
                                            )
                                          }
                                          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-rose-50 text-[#B91C1C] font-medium"
                                        >
                                          <SlidersHorizontal className="w-3.5 h-3.5" />
                                          Disable Customization
                                        </button>
                                      )}
                                    </div>
                                  </>
                                )}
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

            {/* Mobile & Tablet Compact Cards */}
            <div className="lg:hidden divide-y divide-[#E2E8F0]">
              {pagedGroups.map((group) => (
                <div key={group.groupId} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {group.heroImage && (
                        <img
                          src={group.heroImage}
                          alt={group.displayTitle}
                          className="w-11 h-11 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#102A43] truncate">
                          {group.displayTitle}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          From {group.departureCity} •{" "}
                          {group.activeAttractionCount} active attractions
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openDestination(group)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#FFC928] text-xs font-bold text-[#102A43] shrink-0"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {group.fixedPackages.length > 0 && (
                      <AdminStatusBadge
                        label={`${group.fixedPackages.length} Fixed`}
                        tone="info"
                      />
                    )}
                    {group.customizablePackages.length > 0 && (
                      <AdminStatusBadge
                        label={`${group.customizablePackages.length} Custom`}
                        tone="gold"
                      />
                    )}
                    {group.publishedCount > 0 && (
                      <AdminStatusBadge
                        label={`${group.publishedCount} Published`}
                        tone="success"
                      />
                    )}
                    {group.draftCount > 0 && (
                      <AdminStatusBadge
                        label={`${group.draftCount} Draft`}
                        tone="neutral"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-xs text-[#475569]">
              <div className="flex items-center gap-2">
                <span>
                  Showing {pagedGroups.length} of {filteredGroups.length}{" "}
                  destinations
                </span>
                <select
                  aria-label="Page size"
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

      <LocalPackageEditorDrawer
        open={editorOpen}
        packageId={editingPackageId}
        onClose={() => setEditorOpen(false)}
      />
    </div>
  );
}
