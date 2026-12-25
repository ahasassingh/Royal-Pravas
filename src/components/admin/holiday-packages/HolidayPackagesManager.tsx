import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Package, Plus, Search, Trash2 } from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../ui/AdminUiPrimitives";
import GuidedPackageEditor, {
  type HolidayPackageRecord,
} from "./GuidedPackageEditor";

export default function HolidayPackagesManager() {
  const utils = trpc.useUtils();
  const [search, setSearch] = useState("");
  const [destFilter, setDestFilter] = useState("all");
  const [pubFilter, setPubFilter] = useState<"all" | "published" | "draft">("all");
  const [depFilter, setDepFilter] = useState<
    "all" | "upcoming" | "expired" | "pending"
  >("all");
  const [sortBy, setSortBy] = useState<"title" | "departure" | "price">("title");

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState<HolidayPackageRecord | null>(null);
  const [editorStep, setEditorStep] = useState(1);

  const packagesQuery = trpc.package.listAdmin.useQuery(undefined, {
    staleTime: 20_000,
  });

  const updateMutation = trpc.package.update.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.package.listAdmin.invalidate(),
        utils.package.list.invalidate(),
      ]);
      toast.success("Package publication status updated.");
    },
    onError: (err) => toast.error(err.message || "Failed to update package."),
  });

  const deleteMutation = trpc.package.delete.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.package.listAdmin.invalidate(),
        utils.package.list.invalidate(),
      ]);
      toast.success("Holiday package deleted.");
    },
    onError: (err) => toast.error(err.message || "Failed to delete package."),
  });

  const packages = useMemo(
    () => (packagesQuery.data ?? []) as HolidayPackageRecord[],
    [packagesQuery.data],
  );

  const destinations = useMemo(
    () =>
      Array.from(new Set(packages.map((p) => p.destination).filter(Boolean))).sort(),
    [packages],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = packages.filter((p) => {
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.destination.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (destFilter !== "all" && p.destination !== destFilter) return false;
      if (pubFilter === "published" && !p.isActive) return false;
      if (pubFilter === "draft" && p.isActive) return false;

      const depState = !p.departureDate
        ? "pending"
        : p.isDepartureExpired
        ? "expired"
        : "upcoming";
      if (depFilter !== "all" && depState !== depFilter) return false;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === "price") {
        return Number(a.price || 0) - Number(b.price || 0);
      }
      if (sortBy === "departure") {
        return (a.departureDate || "").localeCompare(b.departureDate || "");
      }
      return a.title.localeCompare(b.title);
    });
    return list;
  }, [packages, search, destFilter, pubFilter, depFilter, sortBy]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Holiday Packages
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Manage multi-day fixed-departure holiday packages separately from Local Tours.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingPkg(null);
            setEditorStep(1);
            setEditorOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Create Package
        </button>
      </div>

      <AdminCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search holiday packages..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#CBD5E1] text-xs"
            />
          </div>
          <select
            aria-label="Filter holiday packages by destination"
            value={destFilter}
            onChange={(e) => setDestFilter(e.target.value)}
            className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
          >
            <option value="all">All Destinations</option>
            {destinations.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter holiday packages by publication status"
            value={pubFilter}
            onChange={(e) => setPubFilter(e.target.value as typeof pubFilter)}
            className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
          >
            <option value="all">All Publication States</option>
            <option value="published">Published</option>
            <option value="draft">Draft / Inactive</option>
          </select>
          <select
            aria-label="Filter holiday packages by departure validity"
            value={depFilter}
            onChange={(e) => setDepFilter(e.target.value as typeof depFilter)}
            className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
          >
            <option value="all">All Departures</option>
            <option value="upcoming">Upcoming</option>
            <option value="expired">Departure Passed</option>
            <option value="pending">Dates Pending</option>
          </select>
          <select
            aria-label="Sort holiday packages"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
          >
            <option value="title">Sort: Name</option>
            <option value="departure">Sort: Departure Date</option>
            <option value="price">Sort: Price</option>
          </select>
        </div>
      </AdminCard>

      {packagesQuery.isLoading ? (
        <AdminCard className="p-5">
          <AdminLoadingSkeleton rows={5} />
        </AdminCard>
      ) : packagesQuery.isError ? (
        <AdminErrorState
          title="Unable to load holiday packages"
          message="Please try again."
          onRetry={() => packagesQuery.refetch()}
        />
      ) : filtered.length === 0 ? (
        <AdminEmptyState
          icon={<Package className="w-5 h-5" />}
          title="No holiday packages found"
          description="Adjust your filters or create a new holiday package."
        />
      ) : (
        <AdminCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Package</th>
                  <th className="py-3 px-3">Destination</th>
                  <th className="py-3 px-3">Duration</th>
                  <th className="py-3 px-3">Departure Validity</th>
                  <th className="py-3 px-3">Starting Price</th>
                  <th className="py-3 px-3">Seats</th>
                  <th className="py-3 px-3">Publication</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs">
                {filtered.map((p) => {
                  const depLabel = !p.departureDate
                    ? "Dates Pending"
                    : p.isDepartureExpired
                    ? "Departure Passed"
                    : "Upcoming";
                  const depTone = !p.departureDate
                    ? "neutral"
                    : p.isDepartureExpired
                    ? "warning"
                    : "success";

                  return (
                    <tr key={p.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {p.heroImage ? (
                            <img
                              src={p.heroImage}
                              alt={p.title}
                              className="w-11 h-9 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-9 rounded-lg bg-[#F3F8FC] border border-[#E2E8F0] flex items-center justify-center text-[#475569] shrink-0">
                              <Package className="w-4 h-4" />
                            </div>
                          )}
                          <span className="font-semibold text-[#102A43]">
                            {p.title}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#334155]">{p.destination}</td>
                      <td className="py-3 px-3 text-[#334155]">{p.duration}</td>
                      <td className="py-3 px-3">
                        <div className="space-y-0.5">
                          <AdminStatusBadge label={depLabel} tone={depTone} />
                          {p.departureDate && (
                            <span className="block text-[11px] text-[#64748B] tabular-nums">
                              {p.departureDate}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#102A43] tabular-nums">
                        ₹{Number(p.price || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-3 text-[#334155] tabular-nums">
                        {p.availableSeats} / {p.totalSeats}
                      </td>
                      <td className="py-3 px-3">
                        <AdminStatusBadge
                          label={p.isActive ? "Published" : "Draft"}
                          tone={p.isActive ? "success" : "neutral"}
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPkg(p);
                              setEditorStep(1);
                              setEditorOpen(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPkg(p);
                              setEditorStep(5);
                              setEditorOpen(true);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
                          >
                            Dates
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateMutation.mutate({
                                id: p.id,
                                isActive: !p.isActive,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
                          >
                            {p.isActive ? "Unpublish" : "Publish"}
                          </button>
                          {p.isActive && (
                            <a
                              href={`/packages/${p.id}`}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Preview ${p.title} on website`}
                              className="p-1.5 rounded-lg border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            aria-label={`Delete ${p.title}`}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Delete "${p.title}"? This action cannot be undone.`,
                                )
                              ) {
                                deleteMutation.mutate({ id: p.id });
                              }
                            }}
                            className="p-1.5 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </AdminCard>
      )}

      <GuidedPackageEditor
        open={editorOpen}
        pkg={editingPkg}
        initialStep={editorStep}
        onClose={() => setEditorOpen(false)}
      />
    </div>
  );
}
