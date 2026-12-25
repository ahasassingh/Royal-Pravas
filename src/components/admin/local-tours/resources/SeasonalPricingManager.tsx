import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Plus, Tag } from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../../ui/AdminUiPrimitives";
import SeasonalRuleEditorDrawer, {
  type SeasonalRuleRecord,
} from "./SeasonalRuleEditorDrawer";
import { formatPaiseInr } from "./pricing-format";

function getIndiaTodayIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function deriveRuleStatus(rule: SeasonalRuleRecord["rule"], todayIso: string): {
  label: "Active" | "Upcoming" | "Expired" | "Disabled";
  tone: "success" | "info" | "neutral" | "warning";
} {
  if (!rule.isActive) return { label: "Disabled", tone: "neutral" };
  if (rule.endDate < todayIso) return { label: "Expired", tone: "warning" };
  if (rule.startDate > todayIso) return { label: "Upcoming", tone: "info" };
  return { label: "Active", tone: "success" };
}

export default function SeasonalPricingManager() {
  const utils = trpc.useUtils();
  const [destFilter, setDestFilter] = useState("all");
  const [pkgFilter, setPkgFilter] = useState("all");
  const [vehicleFilter, setVehicleFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<SeasonalRuleRecord | null>(null);

  const rulesQuery = trpc.localTour.admin.listAllPricingRules.useQuery(
    undefined,
    { staleTime: 20_000 },
  );
  const packagesQuery = trpc.localTour.admin.listPackages.useQuery(undefined, {
    staleTime: 20_000,
  });
  const vehiclesQuery = trpc.localTour.admin.listVehicles.useQuery(undefined, {
    staleTime: 20_000,
  });

  const setActiveMutation =
    trpc.localTour.admin.setPricingRuleActive.useMutation({
      onSuccess: async () => {
        await utils.localTour.admin.listAllPricingRules.invalidate();
        toast.success("Seasonal rule status updated.");
      },
      onError: (err) => toast.error(err.message || "Failed to update rule."),
    });

  const todayIso = useMemo(() => getIndiaTodayIso(), []);
  const rules = useMemo(
    () => (rulesQuery.data ?? []) as SeasonalRuleRecord[],
    [rulesQuery.data],
  );
  const packages = useMemo(() => packagesQuery.data ?? [], [packagesQuery.data]);
  const vehicles = vehiclesQuery.data ?? [];

  const destinations = useMemo(
    () =>
      Array.from(new Set(packages.map((p) => p.destination).filter(Boolean))).sort(),
    [packages],
  );

  const filtered = useMemo(() => {
    return rules.filter((r) => {
      if (destFilter !== "all" && r.packageDestination !== destFilter) return false;
      if (pkgFilter !== "all" && String(r.rule.packageId) !== pkgFilter) return false;
      if (vehicleFilter !== "all") {
        if (vehicleFilter === "package_wide" && r.rule.vehicleId !== null) return false;
        if (
          vehicleFilter !== "package_wide" &&
          String(r.rule.vehicleId ?? "") !== vehicleFilter
        ) {
          return false;
        }
      }
      if (typeFilter !== "all" && r.rule.ruleType !== typeFilter) return false;
      if (statusFilter !== "all") {
        const derived = deriveRuleStatus(r.rule, todayIso).label.toLowerCase();
        if (derived !== statusFilter) return false;
      }
      if (dateFilter) {
        if (r.rule.startDate > dateFilter || r.rule.endDate < dateFilter) {
          return false;
        }
      }
      return true;
    });
  }, [rules, destFilter, pkgFilter, vehicleFilter, typeFilter, statusFilter, dateFilter, todayIso]);

  // Detect overlapping active rules on the same package
  const overlapWarnings = useMemo(() => {
    const active = rules.filter((r) => r.rule.isActive);
    const warnings: string[] = [];
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i]!;
        const b = active[j]!;
        if (a.rule.packageId !== b.rule.packageId) continue;
        const overlaps =
          a.rule.startDate <= b.rule.endDate && b.rule.startDate <= a.rule.endDate;
        if (overlaps) {
          warnings.push(
            `${a.packageTitle}: "${a.rule.name}" overlaps with "${b.rule.name}". Vehicle-specific and higher-priority rules take precedence automatically.`,
          );
        }
      }
    }
    return warnings.slice(0, 3);
  }, [rules]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Seasonal Pricing
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Manage date-specific pricing adjustments, discounts and additional charges.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingRule(null);
            setDrawerOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Seasonal Rule
        </button>
      </div>

      {overlapWarnings.length > 0 && (
        <div className="rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E] space-y-1">
          <div className="flex items-center gap-1.5 font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Overlapping Seasonal Rules Detected (Preserved Intentionally)
          </div>
          {overlapWarnings.map((w, idx) => (
            <p key={idx}>• {w}</p>
          ))}
        </div>
      )}

      <AdminCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            aria-label="Filter seasonal rules by destination"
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
            aria-label="Filter seasonal rules by package"
            value={pkgFilter}
            onChange={(e) => setPkgFilter(e.target.value)}
            className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
          >
            <option value="all">All Packages</option>
            {packages.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.title}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter seasonal rules by vehicle"
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
          >
            <option value="all">All Scopes</option>
            <option value="package_wide">Package-Wide</option>
            {vehicles.map((v) => (
              <option key={v.id} value={String(v.id)}>
                {v.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter seasonal rules by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
          >
            <option value="all">All Rule Types</option>
            <option value="seasonal_override">Override</option>
            <option value="surcharge">Surcharge</option>
            <option value="discount">Discount</option>
          </select>
          <select
            aria-label="Filter seasonal rules by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="upcoming">Upcoming</option>
            <option value="expired">Expired</option>
            <option value="disabled">Disabled</option>
          </select>
          <input
            type="date"
            aria-label="Filter rules active on date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
          />
        </div>
      </AdminCard>

      {rulesQuery.isLoading ? (
        <AdminCard className="p-5">
          <AdminLoadingSkeleton rows={4} />
        </AdminCard>
      ) : rulesQuery.isError ? (
        <AdminErrorState
          title="Unable to load seasonal rules"
          message="Please try again."
          onRetry={() => rulesQuery.refetch()}
        />
      ) : filtered.length === 0 ? (
        <AdminEmptyState
          icon={<Tag className="w-5 h-5" />}
          title="No seasonal pricing rules found"
          description="Create a seasonal override, peak surcharge, or promotional discount."
        />
      ) : (
        <AdminCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Rule Name</th>
                  <th className="py-3 px-3">Package</th>
                  <th className="py-3 px-3">Scope</th>
                  <th className="py-3 px-3">Applicable Dates</th>
                  <th className="py-3 px-3">Adjustment</th>
                  <th className="py-3 px-3">Priority</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs">
                {filtered.map((r) => {
                  const status = deriveRuleStatus(r.rule, todayIso);
                  const adjLabel =
                    r.rule.adjustmentMode === "fixed_paise"
                      ? formatPaiseInr(r.rule.amountPaise)
                      : `${((r.rule.percentageBps ?? 0) / 100).toFixed(
                          (r.rule.percentageBps ?? 0) % 100 === 0 ? 0 : 2,
                        )}%`;
                  const prefix =
                    r.rule.ruleType === "discount"
                      ? "−"
                      : r.rule.ruleType === "surcharge"
                      ? "+"
                      : "Override ";

                  return (
                    <tr key={r.rule.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4 font-semibold text-[#102A43]">
                        {r.rule.name}
                      </td>
                      <td className="py-3 px-3 text-[#334155]">{r.packageTitle}</td>
                      <td className="py-3 px-3 text-[#334155]">
                        {r.vehicleName ?? "Package-wide"}
                      </td>
                      <td className="py-3 px-3 text-[#334155] tabular-nums">
                        {r.rule.startDate} → {r.rule.endDate}
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#102A43] tabular-nums">
                        {prefix}
                        {adjLabel}
                      </td>
                      <td className="py-3 px-3 text-[#334155] tabular-nums">
                        {r.rule.priority}
                      </td>
                      <td className="py-3 px-3">
                        <AdminStatusBadge label={status.label} tone={status.tone} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRule(r);
                              setDrawerOpen(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveMutation.mutate({
                                id: r.rule.id,
                                packageId: r.rule.packageId,
                                isActive: !r.rule.isActive,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
                          >
                            {r.rule.isActive ? "Disable" : "Enable"}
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

      <SeasonalRuleEditorDrawer
        open={drawerOpen}
        existing={editingRule}
        packages={packages}
        vehicles={vehicles}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
