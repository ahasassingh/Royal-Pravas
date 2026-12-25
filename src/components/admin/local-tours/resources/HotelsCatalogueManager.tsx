import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Building2, MapPin, Plus, Search, Trash2 } from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../../ui/AdminUiPrimitives";
import HotelEditorDrawer, { type HotelRecord } from "./HotelEditorDrawer";
import HotelAssignmentDrawer, {
  type PackageHotelAssignmentRow,
} from "./HotelAssignmentDrawer";
import { formatPaiseInr } from "./pricing-format";

interface HotelsCatalogueManagerProps {
  initialSection?: "catalogue" | "assignments";
  selectedPackageId?: number;
  scopedDestinationKey?: string;
}

export default function HotelsCatalogueManager({
  initialSection = "catalogue",
  selectedPackageId,
  scopedDestinationKey,
}: HotelsCatalogueManagerProps) {
  const utils = trpc.useUtils();
  const [section, setSection] = useState<"catalogue" | "assignments">(
    initialSection,
  );
  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const [search, setSearch] = useState("");
  const [destFilter, setDestFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [packageFilter, setPackageFilter] = useState<string>(
    selectedPackageId ? String(selectedPackageId) : "all",
  );

  const [hotelDrawerOpen, setHotelDrawerOpen] = useState(false);
  const [editingHotel, setEditingHotel] = useState<HotelRecord | null>(null);
  const [assignmentDrawerOpen, setAssignmentDrawerOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] =
    useState<PackageHotelAssignmentRow | null>(null);

  const hotelsQuery = trpc.localTour.admin.listHotels.useQuery(undefined, {
    staleTime: 20_000,
  });
  const packagesQuery = trpc.localTour.admin.listPackages.useQuery(undefined, {
    staleTime: 20_000,
  });
  const assignmentsQuery = trpc.localTour.admin.listAllPackageHotels.useQuery(
    undefined,
    { staleTime: 20_000 },
  );

  const removeMutation = trpc.localTour.admin.removeHotelFromPackage.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.localTour.admin.listAllPackageHotels.invalidate(),
        utils.localTour.admin.listDestinationSummaries.invalidate(),
      ]);
      toast.success("Hotel removed from package.");
    },
    onError: (err) => toast.error(err.message || "Failed to remove assignment."),
  });

  const hotels = useMemo(
    () => (hotelsQuery.data ?? []) as HotelRecord[],
    [hotelsQuery.data],
  );
  const packages = useMemo(() => {
    const all = packagesQuery.data ?? [];
    if (!scopedDestinationKey) return all;
    return all.filter(
      (p) =>
        p.destination.trim().toLowerCase() ===
        scopedDestinationKey.trim().toLowerCase(),
    );
  }, [packagesQuery.data, scopedDestinationKey]);

  const assignments = useMemo(
    () => (assignmentsQuery.data ?? []) as PackageHotelAssignmentRow[],
    [assignmentsQuery.data],
  );

  const assignedCountByHotel = useMemo(() => {
    const map = new Map<number, number>();
    for (const a of assignments) {
      map.set(a.hotel.id, (map.get(a.hotel.id) ?? 0) + 1);
    }
    return map;
  }, [assignments]);

  const destinations = useMemo(
    () => Array.from(new Set(hotels.map((h) => h.location).filter(Boolean))).sort(),
    [hotels],
  );
  const categories = useMemo(
    () =>
      Array.from(
        new Set(hotels.map((h) => h.hotelCategory).filter((c): c is string => Boolean(c))),
      ).sort(),
    [hotels],
  );

  const filteredHotels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hotels.filter((h) => {
      if (
        scopedDestinationKey &&
        h.location.trim().toLowerCase() !== scopedDestinationKey.trim().toLowerCase()
      ) {
        return false;
      }
      if (
        q &&
        !h.name.toLowerCase().includes(q) &&
        !h.location.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (destFilter !== "all" && h.location !== destFilter) return false;
      if (categoryFilter !== "all" && h.hotelCategory !== categoryFilter) {
        return false;
      }
      if (statusFilter === "active" && !h.isActive) return false;
      if (statusFilter === "inactive" && h.isActive) return false;
      return true;
    });
  }, [hotels, scopedDestinationKey, search, destFilter, categoryFilter, statusFilter]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (
        scopedDestinationKey &&
        a.packageDestination.trim().toLowerCase() !==
          scopedDestinationKey.trim().toLowerCase()
      ) {
        return false;
      }
      if (packageFilter !== "all" && String(a.assignment.packageId) !== packageFilter) {
        return false;
      }
      if (
        search.trim() &&
        !a.hotel.name.toLowerCase().includes(search.trim().toLowerCase()) &&
        !a.packageTitle.toLowerCase().includes(search.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [assignments, scopedDestinationKey, packageFilter, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Hotels &amp; Accommodation
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Manage reusable hotel properties and package-specific room rates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-1">
            <button
              type="button"
              onClick={() => setSection("catalogue")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                section === "catalogue"
                  ? "bg-[#102A43] text-white"
                  : "text-[#475569] hover:text-[#102A43]"
              }`}
            >
              Hotel Catalogue
            </button>
            <button
              type="button"
              onClick={() => setSection("assignments")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                section === "assignments"
                  ? "bg-[#102A43] text-white"
                  : "text-[#475569] hover:text-[#102A43]"
              }`}
            >
              Package Assignments &amp; Rates
            </button>
          </div>
          {section === "catalogue" ? (
            <button
              type="button"
              onClick={() => {
                setEditingHotel(null);
                setHotelDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43]"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Hotel
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditingAssignment(null);
                setAssignmentDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43]"
            >
              <Plus className="w-3.5 h-3.5" />
              Assign Hotel
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <AdminCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                section === "catalogue"
                  ? "Search hotel name or destination..."
                  : "Search hotel or package..."
              }
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#CBD5E1] text-xs"
            />
          </div>
          {section === "catalogue" ? (
            <>
              <select
                aria-label="Filter hotels by destination"
                value={destFilter}
                onChange={(e) => setDestFilter(e.target.value)}
                className="h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
              >
                <option value="all">All Destinations</option>
                {destinations.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter hotels by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter hotels by active status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </>
          ) : (
            <select
              aria-label="Filter assignments by package"
              value={packageFilter}
              onChange={(e) => setPackageFilter(e.target.value)}
              className="h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white sm:col-span-2"
            >
              <option value="all">All Packages</option>
              {packages.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.title}
                </option>
              ))}
            </select>
          )}
        </div>
      </AdminCard>

      {hotelsQuery.isLoading || assignmentsQuery.isLoading ? (
        <AdminCard className="p-5">
          <AdminLoadingSkeleton rows={5} />
        </AdminCard>
      ) : hotelsQuery.isError ? (
        <AdminErrorState
          title="Unable to load hotels"
          message="Please try again."
          onRetry={() => hotelsQuery.refetch()}
        />
      ) : section === "catalogue" ? (
        filteredHotels.length === 0 ? (
          <AdminEmptyState
            icon={<Building2 className="w-5 h-5" />}
            title="No hotels match your filters"
            description="Adjust filters or add a new hotel to the catalogue."
          />
        ) : (
          <AdminCard className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4">Hotel</th>
                    <th className="py-3 px-3">Destination</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Location Verification</th>
                    <th className="py-3 px-3">Assigned Packages</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {filteredHotels.map((h) => {
                    const count = assignedCountByHotel.get(h.id) ?? 0;
                    const verified = h.coordinateVerificationStatus === "verified";
                    const hasCoords = Boolean(h.latitude && h.longitude);
                    return (
                      <tr key={h.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {h.image ? (
                              <img
                                src={h.image}
                                alt={h.name}
                                className="w-10 h-9 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-9 rounded-lg bg-[#F3F8FC] border border-[#E2E8F0] flex items-center justify-center text-[#475569] shrink-0">
                                <Building2 className="w-4 h-4" />
                              </div>
                            )}
                            <span className="font-semibold text-[#102A43]">{h.name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#334155]">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#64748B]" />
                            {h.location}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-[#334155]">
                          {h.hotelCategory ?? "—"}
                        </td>
                        <td className="py-3 px-3">
                          <AdminStatusBadge
                            label={
                              verified
                                ? "Verified"
                                : hasCoords
                                ? "Needs Review"
                                : "Unset"
                            }
                            tone={verified ? "success" : hasCoords ? "warning" : "neutral"}
                          />
                        </td>
                        <td className="py-3 px-3 text-[#334155] tabular-nums">
                          {count} package{count === 1 ? "" : "s"}
                        </td>
                        <td className="py-3 px-3">
                          <AdminStatusBadge
                            label={h.isActive ? "Active" : "Inactive"}
                            tone={h.isActive ? "success" : "neutral"}
                          />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingHotel(h);
                              setHotelDrawerOpen(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1E3A5F]"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </AdminCard>
        )
      ) : filteredAssignments.length === 0 ? (
        <AdminEmptyState
          icon={<Building2 className="w-5 h-5" />}
          title="No package hotel assignments"
          description="Assign a hotel to configure room categories and indicative per-night rates."
        />
      ) : (
        <AdminCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Hotel &amp; Package</th>
                  <th className="py-3 px-3">Room &amp; Occupancy</th>
                  <th className="py-3 px-3">Per Room / Night</th>
                  <th className="py-3 px-3">Extra Bed / Meals</th>
                  <th className="py-3 px-3">Rate Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs">
                {filteredAssignments.map((row) => (
                  <tr key={row.assignment.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#102A43]">{row.hotel.name}</p>
                      <p className="text-[11px] text-[#64748B]">{row.packageTitle}</p>
                    </td>
                    <td className="py-3 px-3 text-[#334155]">
                      <p>{row.assignment.roomCategory ?? "Standard Room"}</p>
                      <p className="text-[11px] text-[#64748B]">
                        Max {row.assignment.maxOccupancyPerRoom} pax/room
                      </p>
                    </td>
                    <td className="py-3 px-3 font-semibold text-[#102A43] tabular-nums">
                      {row.assignment.perRoomPerNightPaise !== null
                        ? formatPaiseInr(row.assignment.perRoomPerNightPaise)
                        : "Pending quote"}
                    </td>
                    <td className="py-3 px-3 text-[#334155] tabular-nums">
                      <p>
                        Extra bed:{" "}
                        {row.assignment.extraBedChargePaise !== null
                          ? formatPaiseInr(row.assignment.extraBedChargePaise)
                          : "—"}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {row.assignment.mealPlan ?? "Room only"}{" "}
                        {row.assignment.mealPlanChargePerPersonPaise !== null
                          ? `(${formatPaiseInr(
                              row.assignment.mealPlanChargePerPersonPaise,
                            )}/pax)`
                          : ""}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <AdminStatusBadge
                        label={
                          row.assignment.pricingAvailabilityStatus === "configured"
                            ? "Price Configured (Manual Room Check)"
                            : "Pending Quotation"
                        }
                        tone={
                          row.assignment.pricingAvailabilityStatus === "configured"
                            ? "info"
                            : "warning"
                        }
                      />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAssignment(row);
                            setAssignmentDrawerOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                        >
                          Edit Rate
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${row.hotel.name} from package`}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Remove "${row.hotel.name}" from "${row.packageTitle}"?`,
                              )
                            ) {
                              removeMutation.mutate({
                                id: row.assignment.id,
                                packageId: row.assignment.packageId,
                              });
                            }
                          }}
                          className="p-1.5 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AdminCard>
      )}

      <HotelEditorDrawer
        open={hotelDrawerOpen}
        hotel={editingHotel}
        onClose={() => setHotelDrawerOpen(false)}
      />

      <HotelAssignmentDrawer
        open={assignmentDrawerOpen}
        existing={editingAssignment}
        packages={packages}
        hotels={hotels}
        defaultPackageId={selectedPackageId}
        onClose={() => setAssignmentDrawerOpen(false)}
      />
    </div>
  );
}
