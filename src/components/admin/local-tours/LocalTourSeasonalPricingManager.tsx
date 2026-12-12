import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Percent,
  Plus,
  Edit3,
  Power,
  AlertTriangle,
  Info,
  Loader2,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  bpsToPercentInput,
  findOverlappingPricingRules,
  formatInrFromPaise,
  paiseToRupeesInput,
  percentToBps,
  rupeesToPaise,
} from "./utils";

type RuleType = "seasonal_override" | "surcharge" | "discount";
type AdjustmentMode = "fixed_paise" | "percentage_bps";

interface LocalTourSeasonalPricingManagerProps {
  selectedPackageId: number | null;
  onSelectPackageId: (id: number | null) => void;
}

const RULE_TYPE_LABELS: Record<RuleType, string> = {
  seasonal_override: "Seasonal Override",
  surcharge: "Surcharge",
  discount: "Discount",
};

const RULE_BADGE_STYLES: Record<RuleType, string> = {
  seasonal_override: "bg-blue-500/15 text-blue-300 border-blue-400/20",
  surcharge: "bg-amber-500/15 text-amber-300 border-amber-400/20",
  discount: "bg-emerald-500/15 text-emerald-300 border-emerald-400/20",
};

export default function LocalTourSeasonalPricingManager({
  selectedPackageId,
  onSelectPackageId,
}: LocalTourSeasonalPricingManagerProps) {
  const utils = trpc.useUtils();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [name, setName] = useState("");
  const [ruleType, setRuleType] = useState<RuleType>("surcharge");
  const [adjustmentMode, setAdjustmentMode] =
    useState<AdjustmentMode>("fixed_paise");
  const [vehicleIdStr, setVehicleIdStr] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [percentageStr, setPercentageStr] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [priority, setPriority] = useState("0");
  const [notes, setNotes] = useState("");
  const [isActive, setIsActive] = useState(true);

  const { data: packages } = trpc.localTour.admin.listPackages.useQuery();

  useEffect(() => {
    if (!selectedPackageId && packages && packages.length > 0) {
      onSelectPackageId(packages[0].id);
    }
  }, [packages, selectedPackageId, onSelectPackageId]);

  const { data: rules, isLoading: rulesLoading } =
    trpc.localTour.admin.listPricingRules.useQuery(
      { packageId: selectedPackageId ?? 0 },
      { enabled: Boolean(selectedPackageId) },
    );

  const { data: packageVehiclePricing } =
    trpc.localTour.admin.listVehiclePricing.useQuery(
      { packageId: selectedPackageId ?? 0 },
      { enabled: Boolean(selectedPackageId) },
    );

  const invalidateRules = async () => {
    if (selectedPackageId) {
      await utils.localTour.admin.listPricingRules.invalidate({
        packageId: selectedPackageId,
      });
    }
    await utils.invalidate(undefined, {
      predicate: (query) =>
        Array.isArray(query.queryKey) &&
        query.queryKey[0] === "localTourAdmin" &&
        query.queryKey[1] === "pricingRulesCount",
    });
  };

  const createRule = trpc.localTour.admin.createPricingRule.useMutation({
    onSuccess: async () => {
      toast.success("Pricing rule created");
      setModalOpen(false);
      await invalidateRules();
    },
    onError: (err) => toast.error(err.message),
  });

  const updateRule = trpc.localTour.admin.updatePricingRule.useMutation({
    onSuccess: async () => {
      toast.success("Pricing rule updated");
      setModalOpen(false);
      await invalidateRules();
    },
    onError: (err) => toast.error(err.message),
  });

  const setRuleActive = trpc.localTour.admin.setPricingRuleActive.useMutation({
    onSuccess: async () => {
      toast.success("Rule status updated");
      await invalidateRules();
    },
    onError: (err) => toast.error(err.message),
  });

  const vehicleNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const row of packageVehiclePricing ?? []) {
      map.set(row.vehicle.id, `${row.vehicle.name} (${row.vehicle.category})`);
    }
    return map;
  }, [packageVehiclePricing]);

  const overlapsMap = useMemo(
    () => findOverlappingPricingRules(rules ?? []),
    [rules],
  );

  const activeOverlapCount = overlapsMap.size;

  const openCreate = () => {
    setEditingId(null);
    setName("");
    setRuleType("surcharge");
    setAdjustmentMode("fixed_paise");
    setVehicleIdStr("");
    setAmountRupees("");
    setPercentageStr("");
    setStartDate("");
    setEndDate("");
    setPriority("0");
    setNotes("");
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (rule: NonNullable<typeof rules>[number]) => {
    setEditingId(rule.id);
    setName(rule.name);
    setRuleType(rule.ruleType);
    setAdjustmentMode(rule.adjustmentMode);
    setVehicleIdStr(rule.vehicleId !== null ? String(rule.vehicleId) : "");
    setAmountRupees(
      rule.amountPaise !== null && rule.amountPaise !== undefined
        ? paiseToRupeesInput(rule.amountPaise)
        : "",
    );
    setPercentageStr(
      rule.percentageBps !== null && rule.percentageBps !== undefined
        ? bpsToPercentInput(rule.percentageBps)
        : "",
    );
    setStartDate(rule.startDate);
    setEndDate(rule.endDate);
    setPriority(String(rule.priority));
    setNotes(rule.notes ?? "");
    setIsActive(rule.isActive);
    setModalOpen(true);
  };

  const handleRuleTypeChange = (nextType: RuleType) => {
    setRuleType(nextType);
    if (nextType === "seasonal_override") {
      setAdjustmentMode("fixed_paise");
      setPercentageStr("");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPackageId) return;

    if (!startDate || !endDate) {
      toast.error("Start date and end date are required");
      return;
    }
    if (endDate < startDate) {
      toast.error("End date cannot be earlier than start date");
      return;
    }

    const effectiveMode: AdjustmentMode =
      ruleType === "seasonal_override" ? "fixed_paise" : adjustmentMode;

    let amountPaise: number | null = null;
    let percentageBps: number | null = null;

    try {
      if (effectiveMode === "fixed_paise") {
        if (!amountRupees.trim()) {
          toast.error("Enter a valid non-negative INR amount");
          return;
        }
        amountPaise = rupeesToPaise(amountRupees);
      } else {
        if (!percentageStr.trim()) {
          toast.error("Enter a valid non-negative percentage");
          return;
        }
        percentageBps = percentToBps(percentageStr);
        if (ruleType === "discount" && percentageBps > 10000) {
          toast.error("Percentage discount cannot exceed 100%");
          return;
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid adjustment value");
      return;
    }

    const parsedPriority = Number.parseInt(priority || "0", 10);
    if (!Number.isFinite(parsedPriority) || parsedPriority < 0) {
      toast.error("Priority must be a non-negative integer");
      return;
    }

    const parsedVehicleId = vehicleIdStr ? Number(vehicleIdStr) : null;

    const payload = {
      packageId: selectedPackageId,
      vehicleId: parsedVehicleId,
      name: name.trim(),
      ruleType,
      adjustmentMode: effectiveMode,
      amountPaise,
      percentageBps,
      startDate,
      endDate,
      priority: parsedPriority,
      isActive,
      notes: notes.trim() || null,
    };

    if (editingId) {
      updateRule.mutate({ id: editingId, ...payload });
    } else {
      createRule.mutate(payload);
    }
  };

  const isMutating = createRule.isPending || updateRule.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">
            Seasonal Pricing Rules
          </h1>
          <p className="text-sm text-[#CED0CE] mt-1">
            Configure seasonal overrides, surcharges, and discounts per package
            or vehicle.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          disabled={!selectedPackageId}
          className="inline-flex items-center gap-2 bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] disabled:opacity-50 font-body font-semibold text-sm px-4 py-2.5 rounded-xl transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Pricing Rule
        </button>
      </div>

      {/* Phase 5 Precedence Policy Banner */}
      <div className="bg-blue-500/10 border border-blue-400/20 rounded-xl p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-blue-300 shrink-0 mt-0.5" />
        <div className="text-xs text-[#CED0CE] space-y-1">
          <p className="font-semibold text-[#F7FFF7]">
            Phase 5 Deterministic Pricing Policy
          </p>
          <p>
            Customer quote computation runs exclusively on the backend in
            Phase 5: vehicle-specific rules take precedence over package-wide
            rules, only one seasonal override applies per date/scope, and
            surcharges/discounts follow priority and explicit stacking order.
          </p>
        </div>
      </div>

      {/* Package Selector */}
      <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1">
          <label className="text-sm text-[#CED0CE] whitespace-nowrap">
            Select Package:
          </label>
          <select
            value={selectedPackageId ?? ""}
            onChange={(e) =>
              onSelectPackageId(e.target.value ? Number(e.target.value) : null)
            }
            className="w-full sm:max-w-md bg-[#001233]/70 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
          >
            <option value="">-- Choose a tour package --</option>
            {(packages ?? []).map((pkg) => (
              <option key={pkg.id} value={pkg.id}>
                {pkg.title} ({pkg.departureCity} → {pkg.destination})
              </option>
            ))}
          </select>
        </div>

        {activeOverlapCount > 0 && (
          <div className="inline-flex items-center gap-2 text-xs text-amber-300 bg-amber-500/15 border border-amber-400/25 px-3 py-1.5 rounded-lg">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {activeOverlapCount} active{" "}
              {activeOverlapCount === 1 ? "rule has" : "rules have"} date/scope
              overlaps
            </span>
          </div>
        )}
      </div>

      {!selectedPackageId ? (
        <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-xl p-12 text-center text-[#CED0CE]">
          Create or select a Local Tour package to configure seasonal pricing
          rules.
        </div>
      ) : rulesLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-7 h-7 text-[#FFD60A] animate-spin" />
        </div>
      ) : !rules || rules.length === 0 ? (
        <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-xl p-12 text-center space-y-3">
          <Percent className="w-8 h-8 text-[#FFD60A] mx-auto" />
          <p className="text-[#F7FFF7] font-semibold">No Pricing Rules Yet</p>
          <p className="text-sm text-[#CED0CE]">
            Add seasonal overrides, weekend surcharges, or promotional discounts
            for this package.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {rules.map((rule) => {
            const overlaps = overlapsMap.get(rule.id) ?? [];
            const scopeLabel =
              rule.vehicleId !== null
                ? vehicleNameById.get(rule.vehicleId) ??
                  `Vehicle #${rule.vehicleId}`
                : "Package-wide (All vehicles)";

            const adjustmentDisplay =
              rule.adjustmentMode === "fixed_paise"
                ? formatInrFromPaise(rule.amountPaise ?? 0)
                : `${bpsToPercentInput(rule.percentageBps ?? 0)}%`;

            return (
              <div
                key={rule.id}
                className={`bg-[#2B2D42]/30 border rounded-xl p-5 space-y-3 ${
                  overlaps.length > 0 && rule.isActive
                    ? "border-amber-400/35"
                    : "border-[#F7FFF7]/10"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display font-bold text-[#F7FFF7] text-base">
                        {rule.name}
                      </h3>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full border ${
                          RULE_BADGE_STYLES[rule.ruleType]
                        }`}
                      >
                        {RULE_TYPE_LABELS[rule.ruleType]}
                      </span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full ${
                          rule.isActive
                            ? "bg-green-500/20 text-green-300"
                            : "bg-gray-500/20 text-gray-400"
                        }`}
                      >
                        {rule.isActive ? "Active" : "Inactive"}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-[#F7FFF7]/10 text-[#CED0CE]">
                        Priority {rule.priority}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#CED0CE]">
                      <span>
                        <strong className="text-[#F7FFF7]">Scope:</strong>{" "}
                        {scopeLabel}
                      </span>
                      <span>
                        <strong className="text-[#F7FFF7]">Adjustment:</strong>{" "}
                        {rule.ruleType === "discount"
                          ? `-${adjustmentDisplay}`
                          : rule.ruleType === "surcharge"
                            ? `+${adjustmentDisplay}`
                            : `${adjustmentDisplay} (override base price)`}
                      </span>
                      <span>
                        <strong className="text-[#F7FFF7]">Dates:</strong>{" "}
                        {rule.startDate} to {rule.endDate}
                      </span>
                    </div>

                    {rule.notes && (
                      <p className="text-xs text-[#CED0CE]/80">{rule.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(rule)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#001233]/60 border border-[#F7FFF7]/15 text-xs text-[#F7FFF7] hover:border-[#FFD60A]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRuleActive.mutate({
                          id: rule.id,
                          packageId: rule.packageId,
                          isActive: !rule.isActive,
                        })
                      }
                      disabled={setRuleActive.isPending}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                        rule.isActive
                          ? "bg-red-500/15 text-red-300 border-red-400/20 hover:bg-red-500/25"
                          : "bg-green-500/15 text-green-300 border-green-400/20 hover:bg-green-500/25"
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      {rule.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </div>

                {overlaps.length > 0 && rule.isActive && (
                  <div className="bg-amber-500/10 border border-amber-400/25 rounded-lg px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">
                        Overlaps with active rule(s):
                      </span>{" "}
                      {overlaps
                        .map(
                          (o) =>
                            `${o.name} (${RULE_TYPE_LABELS[o.ruleType]}, ${o.startDate}–${o.endDate})`,
                        )
                        .join("; ")}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Rule Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#001233] border border-[#F7FFF7]/15 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#F7FFF7]/10 pb-4">
              <h2 className="font-display font-bold text-[#F7FFF7] text-lg">
                {editingId ? "Edit Pricing Rule" : "Add Pricing Rule"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#CED0CE] hover:text-[#F7FFF7]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs text-[#CED0CE] mb-1">
                  Rule Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Diwali Peak Override / Early Bird Discount"
                  className="w-full bg-[#2B2D42]/40 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#CED0CE] mb-1">
                    Rule Type *
                  </label>
                  <select
                    value={ruleType}
                    onChange={(e) =>
                      handleRuleTypeChange(e.target.value as RuleType)
                    }
                    className="w-full bg-[#2B2D42]/40 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                  >
                    <option value="seasonal_override">Seasonal Override</option>
                    <option value="surcharge">Surcharge</option>
                    <option value="discount">Discount</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-[#CED0CE] mb-1">
                    Vehicle Scope
                  </label>
                  <select
                    value={vehicleIdStr}
                    onChange={(e) => setVehicleIdStr(e.target.value)}
                    className="w-full bg-[#2B2D42]/40 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                  >
                    <option value="">Package-wide (All vehicles)</option>
                    {(packageVehiclePricing ?? []).map((row) => (
                      <option key={row.vehicle.id} value={row.vehicle.id}>
                        {row.vehicle.name} ({row.vehicle.category})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[#CED0CE]/70 mt-1">
                    Only vehicles priced for this package can have
                    vehicle-specific rules.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#CED0CE] mb-1">
                    Adjustment Mode *
                  </label>
                  <select
                    value={
                      ruleType === "seasonal_override"
                        ? "fixed_paise"
                        : adjustmentMode
                    }
                    disabled={ruleType === "seasonal_override"}
                    onChange={(e) =>
                      setAdjustmentMode(e.target.value as AdjustmentMode)
                    }
                    className="w-full bg-[#2B2D42]/40 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] disabled:opacity-60 focus:outline-none focus:border-[#FFD60A]"
                  >
                    <option value="fixed_paise">Fixed Amount (INR)</option>
                    <option value="percentage_bps">Percentage (%)</option>
                  </select>
                  {ruleType === "seasonal_override" && (
                    <p className="text-[11px] text-[#FFD60A]/80 mt-1">
                      Seasonal overrides always replace base price with a fixed
                      INR amount.
                    </p>
                  )}
                </div>

                {(ruleType === "seasonal_override" ||
                  adjustmentMode === "fixed_paise") ? (
                  <div>
                    <label className="block text-xs text-[#CED0CE] mb-1">
                      Amount (INR) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={amountRupees}
                      onChange={(e) => setAmountRupees(e.target.value)}
                      placeholder="e.g. 5500"
                      className="w-full bg-[#2B2D42]/40 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs text-[#CED0CE] mb-1">
                      Percentage (%) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max={ruleType === "discount" ? "100" : undefined}
                      required
                      value={percentageStr}
                      onChange={(e) => setPercentageStr(e.target.value)}
                      placeholder="e.g. 15"
                      className="w-full bg-[#2B2D42]/40 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#CED0CE] mb-1">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-[#2B2D42]/40 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#CED0CE] mb-1">
                    End Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full bg-[#2B2D42]/40 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#CED0CE] mb-1">
                    Priority
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full bg-[#2B2D42]/40 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#CED0CE] mb-1">
                  Admin Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional internal explanation for this rule"
                  className="w-full bg-[#2B2D42]/40 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-[#CED0CE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-[#F7FFF7]/20 bg-[#001233] text-[#FFD60A]"
                />
                Rule is active
              </label>

              <div className="flex justify-end gap-3 pt-3 border-t border-[#F7FFF7]/10">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#F7FFF7]/15 text-sm text-[#CED0CE] hover:text-[#F7FFF7]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isMutating}
                  className="bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] disabled:opacity-50 font-semibold text-sm px-5 py-2 rounded-xl"
                >
                  {isMutating
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Create Rule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
