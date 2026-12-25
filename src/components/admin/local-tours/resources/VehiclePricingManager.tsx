import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Calculator, Car, Grid3X3, List } from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../../ui/AdminUiPrimitives";
import VehiclePricingEditorDrawer, {
  type VehiclePricingRow,
} from "./VehiclePricingEditorDrawer";
import VehiclePricingPreviewDrawer from "./VehiclePricingPreviewDrawer";
import {
  formatPaiseInr,
  formatPricingModelLabel,
} from "./pricing-format";

interface VehiclePricingManagerProps {
  selectedPackageId?: number;
  onSelectPackageId?: (packageId: number) => void;
  scopedDestinationKey?: string;
}

function formatMatrixCellLabel(row: VehiclePricingRow | undefined): {
  primary: string;
  sub: string;
  tone: "success" | "neutral" | "warning" | "info";
} {
  if (!row) {
    return { primary: "Rate pending", sub: "Click to set", tone: "warning" };
  }
  if (!row.isActive) {
    return {
      primary: formatPaiseInr(row.basePricePaise),
      sub: "Inactive",
      tone: "neutral",
    };
  }
  switch (row.pricingModel) {
    case "per_day":
      return {
        primary: `${formatPaiseInr(row.basePricePaise)}/day`,
        sub: "Per day",
        tone: "success",
      };
    case "fixed_package":
      return {
        primary: `${formatPaiseInr(row.basePricePaise)}/pkg`,
        sub: "Fixed 1-day",
        tone: "info",
      };
    case "fixed_duration": {
      const firstEntry = Object.entries(row.fixedDurationRates ?? {})[0];
      return {
        primary: firstEntry
          ? `${formatPaiseInr(firstEntry[1])} (${firstEntry[0]}D)`
          : "Duration-based",
        sub: "Duration-based",
        tone: "info",
      };
    }
    case "distance_based":
      return {
        primary: formatPaiseInr(row.basePricePaise),
        sub: `Distance (${row.includedKm}km)`,
        tone: "info",
      };
  }
}

export default function VehiclePricingManager({
  selectedPackageId,
  onSelectPackageId,
  scopedDestinationKey,
}: VehiclePricingManagerProps) {
  const utils = trpc.useUtils();
  const [viewMode, setViewMode] = useState<"package" | "matrix">("package");
  const [localPkgId, setLocalPkgId] = useState<number>(selectedPackageId ?? 0);

  // Matrix filters
  const [departureFilter, setDepartureFilter] = useState("all");
  const [destinationFilter, setDestinationFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "fixed" | "customizable">("all");
  const [vehicleFilter, setVehicleFilter] = useState<string>("all");
  const [modelFilter, setModelFilter] = useState<string>("all");

  const [editorTarget, setEditorTarget] = useState<{
    packageId: number;
    packageTitle: string;
    vehicleId: number;
    vehicleName: string;
    existing: VehiclePricingRow | null;
  } | null>(null);

  const [previewTarget, setPreviewTarget] = useState<{
    packageId: number;
    packageTitle: string;
    vehicleId: number;
  } | null>(null);

  const packagesQuery = trpc.localTour.admin.listPackages.useQuery(undefined, {
    staleTime: 20_000,
  });
  const vehiclesQuery = trpc.localTour.admin.listVehicles.useQuery(undefined, {
    staleTime: 20_000,
  });
  const allPricingQuery = trpc.localTour.admin.listAllVehiclePricing.useQuery(
    undefined,
    { staleTime: 20_000 },
  );

  const toggleActiveMutation =
    trpc.localTour.admin.setVehiclePricingActive.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.listAllVehiclePricing.invalidate(),
          utils.localTour.admin.listDestinationSummaries.invalidate(),
        ]);
        toast.success("Vehicle rate status updated.");
      },
      onError: (err) =>
        toast.error(err.message || "Failed to update rate status."),
    });

  const packages = useMemo(() => {
    const all = packagesQuery.data ?? [];
    if (!scopedDestinationKey) return all;
    return all.filter(
      (p) =>
        p.destination.trim().toLowerCase() ===
        scopedDestinationKey.trim().toLowerCase(),
    );
  }, [packagesQuery.data, scopedDestinationKey]);

  const effectivePkgId =
    selectedPackageId && packages.some((p) => p.id === selectedPackageId)
      ? selectedPackageId
      : localPkgId && packages.some((p) => p.id === localPkgId)
      ? localPkgId
      : packages[0]?.id ?? 0;

  const selectedPkg = packages.find((p) => p.id === effectivePkgId) ?? null;
  const vehicles = useMemo(() => vehiclesQuery.data ?? [], [vehiclesQuery.data]);

  const pricingByPkgVehicle = useMemo(() => {
    const map = new Map<string, VehiclePricingRow>();
    for (const row of allPricingQuery.data ?? []) {
      map.set(`${row.packageId}:${row.vehicleId}`, row as VehiclePricingRow);
    }
    return map;
  }, [allPricingQuery.data]);

  const departureCities = useMemo(
    () =>
      Array.from(new Set(packages.map((p) => p.departureCity).filter(Boolean))).sort(),
    [packages],
  );
  const destinations = useMemo(
    () =>
      Array.from(new Set(packages.map((p) => p.destination).filter(Boolean))).sort(),
    [packages],
  );

  const matrixPackages = useMemo(() => {
    return packages.filter((p) => {
      if (departureFilter !== "all" && p.departureCity !== departureFilter) {
        return false;
      }
      if (destinationFilter !== "all" && p.destination !== destinationFilter) {
        return false;
      }
      if (typeFilter === "fixed" && p.isCustomizable) return false;
      if (typeFilter === "customizable" && !p.isCustomizable) return false;
      if (modelFilter !== "all") {
        const hasModel = vehicles.some((v) => {
          const r = pricingByPkgVehicle.get(`${p.id}:${v.id}`);
          return r?.pricingModel === modelFilter;
        });
        if (!hasModel) return false;
      }
      return true;
    });
  }, [
    packages,
    departureFilter,
    destinationFilter,
    typeFilter,
    modelFilter,
    vehicles,
    pricingByPkgVehicle,
  ]);

  const matrixVehicles = useMemo(() => {
    if (vehicleFilter === "all") return vehicles;
    const vid = Number(vehicleFilter);
    return vehicles.filter((v) => v.id === vid);
  }, [vehicles, vehicleFilter]);

  const handleSelectPackage = (pkgId: number) => {
    setLocalPkgId(pkgId);
    onSelectPackageId?.(pkgId);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Vehicle Pricing
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Configure package-specific vehicle tariffs, overnight allowances, and preview
            server calculations.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-1 self-start">
          <button
            type="button"
            onClick={() => setViewMode("package")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              viewMode === "package"
                ? "bg-[#102A43] text-white"
                : "text-[#475569] hover:text-[#102A43]"
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Package Rates
          </button>
          <button
            type="button"
            onClick={() => setViewMode("matrix")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              viewMode === "matrix"
                ? "bg-[#102A43] text-white"
                : "text-[#475569] hover:text-[#102A43]"
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            Pricing Matrix
          </button>
        </div>
      </div>

      {packagesQuery.isLoading || vehiclesQuery.isLoading || allPricingQuery.isLoading ? (
        <AdminCard className="p-5">
          <AdminLoadingSkeleton rows={5} />
        </AdminCard>
      ) : packagesQuery.isError || allPricingQuery.isError ? (
        <AdminErrorState
          title="Unable to load vehicle pricing"
          message="Please try again."
          onRetry={() => {
            packagesQuery.refetch();
            allPricingQuery.refetch();
          }}
        />
      ) : viewMode === "package" ? (
        <>
          <AdminCard className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              {selectedPkg ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                      {selectedPkg.departureCity} → {selectedPkg.destination}
                    </span>
                    <AdminStatusBadge
                      label={selectedPkg.isCustomizable ? "Customizable" : "Fixed"}
                      tone={selectedPkg.isCustomizable ? "gold" : "info"}
                    />
                  </div>
                  <p className="text-sm font-bold text-[#102A43] truncate">
                    {selectedPkg.title}
                  </p>
                </>
              ) : (
                <p className="text-xs text-[#64748B]">Select a package to manage rates.</p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label="Select package for pricing"
                value={effectivePkgId}
                onChange={(e) => handleSelectPackage(Number(e.target.value))}
                className="h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs font-semibold text-[#102A43] bg-white max-w-xs"
              >
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.isCustomizable ? "Custom" : "Fixed"})
                  </option>
                ))}
              </select>
              {selectedPkg && vehicles[0] && (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewTarget({
                      packageId: selectedPkg.id,
                      packageTitle: selectedPkg.title,
                      vehicleId: vehicles[0]!.id,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC]"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  Preview
                </button>
              )}
            </div>
          </AdminCard>

          {selectedPkg && (
            <>
              {/* Desktop Table */}
              <AdminCard className="hidden md:block overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        <th className="py-3 px-4">Vehicle</th>
                        <th className="py-3 px-3">Pricing Model</th>
                        <th className="py-3 px-3">Base Rate</th>
                        <th className="py-3 px-3">Driver Allowance</th>
                        <th className="py-3 px-3">Overnight Charges</th>
                        <th className="py-3 px-3">Configuration</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs">
                      {vehicles.map((v) => {
                        const row = pricingByPkgVehicle.get(`${selectedPkg.id}:${v.id}`);
                        const statusBadge = !row
                          ? v.isActive
                            ? {
                                label: "Missing Rate (Quotation Required)",
                                tone: "warning" as const,
                              }
                            : { label: "Missing & Inactive", tone: "neutral" as const }
                          : !row.isActive
                          ? { label: "Inactive Rate", tone: "neutral" as const }
                          : row.pricingModel === "distance_based" && row.includedKm === 0
                          ? { label: "Partial Pricing", tone: "info" as const }
                          : { label: "Configured", tone: "success" as const };

                        return (
                          <tr key={v.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <Car className="w-4 h-4 text-[#64748B] shrink-0" />
                                <div>
                                  <p className="font-semibold text-[#102A43]">{v.name}</p>
                                  <p className="text-[11px] text-[#64748B]">
                                    {v.category} • {v.passengerCapacity} pax
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-[#334155]">
                              {row
                                ? formatPricingModelLabel(row.pricingModel)
                                : "Fallback Quotation"}
                            </td>
                            <td className="py-3 px-3 font-semibold text-[#102A43] tabular-nums">
                              {row ? formatPaiseInr(row.basePricePaise) : "Not configured"}
                            </td>
                            <td className="py-3 px-3 text-[#334155] tabular-nums">
                              {row ? formatPaiseInr(row.driverAllowancePaise) : "—"}
                            </td>
                            <td className="py-3 px-3 text-[#334155] tabular-nums">
                              {row
                                ? `${formatPaiseInr(row.overnightVehicleChargePaise)} + ${formatPaiseInr(
                                    row.driverOvernightAllowancePaise,
                                  )}`
                                : "—"}
                            </td>
                            <td className="py-3 px-3">
                              <AdminStatusBadge
                                label={statusBadge.label}
                                tone={statusBadge.tone}
                              />
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditorTarget({
                                      packageId: selectedPkg.id,
                                      packageTitle: selectedPkg.title,
                                      vehicleId: v.id,
                                      vehicleName: v.name,
                                      existing: row ?? null,
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1E3A5F]"
                                >
                                  {row ? "Edit Rate" : "Configure Rate"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewTarget({
                                      packageId: selectedPkg.id,
                                      packageTitle: selectedPkg.title,
                                      vehicleId: v.id,
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC]"
                                >
                                  Preview
                                </button>
                                {row && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleActiveMutation.mutate({
                                        id: row.id,
                                        packageId: selectedPkg.id,
                                        isActive: !row.isActive,
                                      })
                                    }
                                    className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC]"
                                  >
                                    {row.isActive ? "Disable" : "Enable"}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </AdminCard>

              {/* Mobile Package Rates List */}
              <div className="md:hidden space-y-2.5">
                {vehicles.map((v) => {
                  const row = pricingByPkgVehicle.get(`${selectedPkg.id}:${v.id}`);
                  return (
                    <AdminCard key={v.id} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-sm text-[#102A43]">{v.name}</p>
                          <p className="text-xs text-[#64748B]">
                            {row
                              ? `${formatPricingModelLabel(row.pricingModel)} • ${formatPaiseInr(
                                  row.basePricePaise,
                                )}`
                              : "Missing rate • Quotation required"}
                          </p>
                        </div>
                        <AdminStatusBadge
                          label={
                            !row
                              ? "Missing"
                              : row.isActive
                              ? "Configured"
                              : "Inactive"
                          }
                          tone={!row ? "warning" : row.isActive ? "success" : "neutral"}
                        />
                      </div>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setEditorTarget({
                              packageId: selectedPkg.id,
                              packageTitle: selectedPkg.title,
                              vehicleId: v.id,
                              vehicleName: v.name,
                              existing: row ?? null,
                            })
                          }
                          className="flex-1 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                        >
                          {row ? "Edit Rate" : "Configure Rate"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewTarget({
                              packageId: selectedPkg.id,
                              packageTitle: selectedPkg.title,
                              vehicleId: v.id,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#102A43]"
                        >
                          Preview
                        </button>
                      </div>
                    </AdminCard>
                  );
                })}
              </div>
            </>
          )}
        </>
      ) : (
        /* Matrix View */
        <div className="space-y-4">
          <AdminCard className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <select
                aria-label="Filter matrix by departure city"
                value={departureFilter}
                onChange={(e) => setDepartureFilter(e.target.value)}
                className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
              >
                <option value="all">All Departure Cities</option>
                {departureCities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter matrix by destination"
                value={destinationFilter}
                onChange={(e) => setDestinationFilter(e.target.value)}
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
                aria-label="Filter matrix by package type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
                className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
              >
                <option value="all">All Package Types</option>
                <option value="fixed">Fixed Only</option>
                <option value="customizable">Customizable Only</option>
              </select>
              <select
                aria-label="Filter matrix by vehicle"
                value={vehicleFilter}
                onChange={(e) => setVehicleFilter(e.target.value)}
                className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
              >
                <option value="all">All Vehicles</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={String(v.id)}>
                    {v.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter matrix by pricing model"
                value={modelFilter}
                onChange={(e) => setModelFilter(e.target.value)}
                className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
              >
                <option value="all">All Pricing Models</option>
                <option value="fixed_package">Fixed Package</option>
                <option value="per_day">Per Day</option>
                <option value="fixed_duration">Fixed Duration</option>
                <option value="distance_based">Distance-Based</option>
              </select>
            </div>
            <p className="text-[11px] text-[#64748B] mt-2">
              Cells show each tariff with its pricing unit. Do not compare unlike pricing models
              as equivalent final trip totals. Click any cell to edit that exact package &amp;
              vehicle rate.
            </p>
          </AdminCard>

          {matrixPackages.length === 0 ? (
            <AdminEmptyState
              icon={<Grid3X3 className="w-5 h-5" />}
              title="No packages match matrix filters"
              description="Reset one or more filters to view the pricing matrix."
            />
          ) : (
            <>
              <AdminCard className="hidden md:block overflow-hidden">
                <div className="overflow-x-auto max-h-[600px]">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                      <tr className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        <th className="py-3 px-4 sticky left-0 z-20 bg-[#F8FAFC] min-w-[220px] border-r border-[#E2E8F0]">
                          Package Variant
                        </th>
                        {matrixVehicles.map((v) => (
                          <th key={v.id} className="py-3 px-3 min-w-[150px]">
                            <span className="block text-[#102A43]">{v.name}</span>
                            <span className="font-normal text-[10px] text-[#64748B]">
                              {v.passengerCapacity} pax
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs">
                      {matrixPackages.map((p) => (
                        <tr key={p.id} className="hover:bg-[#F8FAFC]">
                          <td className="py-3 px-4 sticky left-0 z-10 bg-white border-r border-[#E2E8F0]">
                            <p className="font-semibold text-[#102A43]">{p.title}</p>
                            <p className="text-[11px] text-[#64748B]">
                              {p.departureCity} → {p.destination} •{" "}
                              {p.isCustomizable ? "Customizable" : "Fixed"}
                            </p>
                          </td>
                          {matrixVehicles.map((v) => {
                            const cellRow = pricingByPkgVehicle.get(`${p.id}:${v.id}`);
                            const display = formatMatrixCellLabel(cellRow);
                            return (
                              <td key={v.id} className="py-2.5 px-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditorTarget({
                                      packageId: p.id,
                                      packageTitle: p.title,
                                      vehicleId: v.id,
                                      vehicleName: v.name,
                                      existing: cellRow ?? null,
                                    })
                                  }
                                  className="w-full text-left rounded-xl border border-[#E2E8F0] hover:border-[#102A43] bg-white px-2.5 py-2 transition-colors"
                                >
                                  <span className="block font-bold text-[#102A43] tabular-nums">
                                    {display.primary}
                                  </span>
                                  <span className="block text-[10px] text-[#64748B]">
                                    {display.sub}
                                  </span>
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </AdminCard>

              {/* Mobile Matrix Alternative */}
              <div className="md:hidden space-y-2.5">
                {matrixPackages.map((p) => (
                  <AdminCard key={p.id} className="p-3.5 space-y-2">
                    <p className="font-bold text-sm text-[#102A43]">{p.title}</p>
                    <div className="grid grid-cols-1 gap-1.5">
                      {matrixVehicles.map((v) => {
                        const cellRow = pricingByPkgVehicle.get(`${p.id}:${v.id}`);
                        const display = formatMatrixCellLabel(cellRow);
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() =>
                              setEditorTarget({
                                packageId: p.id,
                                packageTitle: p.title,
                                vehicleId: v.id,
                                vehicleName: v.name,
                                existing: cellRow ?? null,
                              })
                            }
                            className="flex items-center justify-between rounded-xl border border-[#E2E8F0] px-3 py-2 text-left"
                          >
                            <span className="text-xs font-semibold text-[#102A43]">
                              {v.name}
                            </span>
                            <span className="text-xs font-bold text-[#102A43] tabular-nums">
                              {display.primary}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </AdminCard>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {editorTarget && (
        <VehiclePricingEditorDrawer
          open={Boolean(editorTarget)}
          packageId={editorTarget.packageId}
          packageTitle={editorTarget.packageTitle}
          vehicleId={editorTarget.vehicleId}
          vehicleName={editorTarget.vehicleName}
          existing={editorTarget.existing}
          onClose={() => setEditorTarget(null)}
        />
      )}

      {previewTarget && (
        <VehiclePricingPreviewDrawer
          open={Boolean(previewTarget)}
          packageId={previewTarget.packageId}
          packageTitle={previewTarget.packageTitle}
          initialVehicleId={previewTarget.vehicleId}
          vehicles={vehicles}
          onClose={() => setPreviewTarget(null)}
        />
      )}
    </div>
  );
}
