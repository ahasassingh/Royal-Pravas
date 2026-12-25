import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Car,
  IndianRupee,
  Luggage,
  Plus,
  Search,
  Snowflake,
  Users,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../../ui/AdminUiPrimitives";
import VehicleEditorDrawer, {
  type VehicleAssignmentSummary,
  type VehicleRecord,
} from "./VehicleEditorDrawer";

interface VehicleFleetManagerProps {
  onOpenVehiclePricing?: (packageId?: number, vehicleId?: number) => void;
}

export default function VehicleFleetManager({
  onOpenVehiclePricing,
}: VehicleFleetManagerProps) {
  const utils = trpc.useUtils();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [capacityFilter, setCapacityFilter] = useState<"all" | "4+" | "6+" | "12+">("all");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleRecord | null>(null);

  const vehiclesQuery = trpc.localTour.admin.listVehicles.useQuery(undefined, {
    staleTime: 20_000,
  });
  const allPricingQuery = trpc.localTour.admin.listAllVehiclePricing.useQuery(
    undefined,
    { staleTime: 20_000 },
  );
  const packagesQuery = trpc.localTour.admin.listPackages.useQuery(undefined, {
    staleTime: 20_000,
  });

  const setActiveMutation = trpc.localTour.admin.setVehicleActive.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.localTour.admin.listVehicles.invalidate(),
        utils.localTour.admin.listAllVehiclePricing.invalidate(),
      ]);
      toast.success("Vehicle availability updated.");
    },
    onError: (err) =>
      toast.error(err.message || "Failed to update vehicle status."),
  });

  const packageTitleMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of packagesQuery.data ?? []) {
      map.set(p.id, p.title);
    }
    return map;
  }, [packagesQuery.data]);

  const assignmentsByVehicle = useMemo(() => {
    const map = new Map<number, VehicleAssignmentSummary[]>();
    for (const row of allPricingQuery.data ?? []) {
      const list = map.get(row.vehicleId) ?? [];
      list.push({
        pricingId: row.id,
        packageId: row.packageId,
        packageTitle: packageTitleMap.get(row.packageId) ?? `Package #${row.packageId}`,
        pricingModel: row.pricingModel,
        basePricePaise: row.basePricePaise,
        isActive: row.isActive,
      });
      map.set(row.vehicleId, list);
    }
    return map;
  }, [allPricingQuery.data, packageTitleMap]);

  const vehicles = useMemo(
    () => (vehiclesQuery.data ?? []) as VehicleRecord[],
    [vehiclesQuery.data],
  );

  const categories = useMemo(
    () =>
      Array.from(new Set(vehicles.map((v) => v.category).filter(Boolean))).sort(),
    [vehicles],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (q && !v.name.toLowerCase().includes(q) && !v.category.toLowerCase().includes(q)) {
        return false;
      }
      if (categoryFilter !== "all" && v.category !== categoryFilter) {
        return false;
      }
      if (statusFilter === "active" && !v.isActive) return false;
      if (statusFilter === "inactive" && v.isActive) return false;
      if (capacityFilter === "4+" && v.passengerCapacity < 4) return false;
      if (capacityFilter === "6+" && v.passengerCapacity < 6) return false;
      if (capacityFilter === "12+" && v.passengerCapacity < 12) return false;
      return true;
    });
  }, [vehicles, search, categoryFilter, statusFilter, capacityFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleToggleActive = (v: VehicleRecord) => {
    if (v.isActive) {
      const count = (assignmentsByVehicle.get(v.id) ?? []).length;
      const ok = window.confirm(
        `Deactivate "${v.name}"? It will be hidden from new customer selections across ${count} package assignment(s). Existing snapshots remain unchanged.`,
      );
      if (!ok) return;
    }
    setActiveMutation.mutate({ id: v.id, isActive: !v.isActive });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Vehicle Fleet
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Manage vehicles, passenger capacity and amenities.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenVehiclePricing && (
            <button
              type="button"
              onClick={() => onOpenVehiclePricing()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC]"
            >
              <IndianRupee className="w-3.5 h-3.5" />
              Vehicle Pricing
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingVehicle(null);
              setDrawerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Vehicle
          </button>
        </div>
      </div>

      {/* Filters */}
      <AdminCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search vehicle name or category..."
              aria-label="Search vehicle fleet"
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#CBD5E1] text-xs text-[#102A43] focus:outline-none focus:border-[#102A43]"
            />
          </div>
          <select
            aria-label="Filter by vehicle category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43] bg-white"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by passenger capacity"
            value={capacityFilter}
            onChange={(e) => {
              setCapacityFilter(e.target.value as typeof capacityFilter);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43] bg-white"
          >
            <option value="all">Any Capacity</option>
            <option value="4+">4+ Passengers</option>
            <option value="6+">6+ Passengers</option>
            <option value="12+">12+ Passengers</option>
          </select>
          <select
            aria-label="Filter by active status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as typeof statusFilter);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43] bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>
        <p className="text-[11px] text-[#64748B] mt-2.5">
          Showing {paged.length} of {filtered.length} vehicle(s) ({vehicles.length} total in fleet)
        </p>
      </AdminCard>

      {vehiclesQuery.isLoading ? (
        <AdminCard className="p-5">
          <AdminLoadingSkeleton rows={5} />
        </AdminCard>
      ) : vehiclesQuery.isError ? (
        <AdminErrorState
          title="Unable to load vehicle fleet"
          message="Please try again."
          onRetry={() => vehiclesQuery.refetch()}
        />
      ) : filtered.length === 0 ? (
        <AdminEmptyState
          icon={<Car className="w-5 h-5" />}
          title="No matching vehicles"
          description="Adjust your search or filters, or add a new vehicle to the fleet."
        />
      ) : (
        <>
          {/* Desktop Table */}
          <AdminCard className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4">Vehicle</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Capacity</th>
                    <th className="py-3 px-3">AC & Amenities</th>
                    <th className="py-3 px-3">Packages</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {paged.map((v) => {
                    const count = (assignmentsByVehicle.get(v.id) ?? []).length;
                    return (
                      <tr key={v.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {v.image ? (
                              <img
                                src={v.image}
                                alt={v.name}
                                className="w-11 h-9 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                              />
                            ) : (
                              <div className="w-11 h-9 rounded-lg bg-[#F3F8FC] border border-[#E2E8F0] flex items-center justify-center text-[#475569] shrink-0">
                                <Car className="w-4 h-4" />
                              </div>
                            )}
                            <span className="font-semibold text-[#102A43] whitespace-normal break-words">
                              {v.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#334155]">{v.category}</td>
                        <td className="py-3 px-3 text-[#334155]">
                          <div className="flex items-center gap-3 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-[#64748B]" />
                              {v.passengerCapacity} pax
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Luggage className="w-3.5 h-3.5 text-[#64748B]" />
                              {v.luggageCapacity}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap items-center gap-1">
                            {(v.vehicleFeatures ?? []).some(
                              (f) => f.toUpperCase() === "AC",
                            ) && <AdminStatusBadge label="AC" tone="info" />}
                            {(v.vehicleFeatures ?? [])
                              .filter((f) => f.toUpperCase() !== "AC")
                              .slice(0, 2)
                              .map((feat) => (
                                <span
                                  key={feat}
                                  className="px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569] text-[11px]"
                                >
                                  {feat}
                                </span>
                              ))}
                            {(v.vehicleFeatures ?? []).filter(
                              (f) => f.toUpperCase() !== "AC",
                            ).length > 2 && (
                              <span className="text-[11px] text-[#64748B]">
                                +
                                {(v.vehicleFeatures ?? []).filter(
                                  (f) => f.toUpperCase() !== "AC",
                                ).length - 2}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#334155] tabular-nums">
                          {count} package{count === 1 ? "" : "s"}
                        </td>
                        <td className="py-3 px-3">
                          <AdminStatusBadge
                            label={v.isActive ? "Active" : "Inactive"}
                            tone={v.isActive ? "success" : "neutral"}
                          />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingVehicle(v);
                                setDrawerOpen(true);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1E3A5F]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(v)}
                              className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC]"
                            >
                              {v.isActive ? "Deactivate" : "Activate"}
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

          {/* Mobile Compact Cards */}
          <div className="md:hidden space-y-2.5">
            {paged.map((v) => {
              const count = (assignmentsByVehicle.get(v.id) ?? []).length;
              return (
                <AdminCard key={v.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {v.image ? (
                        <img
                          src={v.image}
                          alt={v.name}
                          className="w-11 h-9 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-9 rounded-lg bg-[#F3F8FC] border border-[#E2E8F0] flex items-center justify-center text-[#475569] shrink-0">
                          <Car className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#102A43] break-words">
                          {v.name}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {v.category} • {v.passengerCapacity} pax • {v.luggageCapacity} bags
                        </p>
                      </div>
                    </div>
                    <AdminStatusBadge
                      label={v.isActive ? "Active" : "Inactive"}
                      tone={v.isActive ? "success" : "neutral"}
                    />
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-[#F1F5F9]">
                    <div className="flex items-center gap-2 text-xs text-[#475569]">
                      {(v.vehicleFeatures ?? []).some(
                        (f) => f.toUpperCase() === "AC",
                      ) && (
                        <span className="inline-flex items-center gap-1">
                          <Snowflake className="w-3.5 h-3.5 text-[#0369A1]" />
                          AC
                        </span>
                      )}
                      <span>{count} pkg(s)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVehicle(v);
                          setDrawerOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                      >
                        Details & Edit
                      </button>
                    </div>
                  </div>
                </AdminCard>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-[#64748B]">
                Page {safePage} of {totalPages}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <VehicleEditorDrawer
        open={drawerOpen}
        vehicle={editingVehicle}
        assignments={
          editingVehicle
            ? assignmentsByVehicle.get(editingVehicle.id) ?? []
            : []
        }
        onClose={() => setDrawerOpen(false)}
        onOpenPackagePricing={(packageId, vehicleId) => {
          setDrawerOpen(false);
          onOpenVehiclePricing?.(packageId, vehicleId);
        }}
      />
    </div>
  );
}
