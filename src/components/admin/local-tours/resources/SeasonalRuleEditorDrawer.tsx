import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Info, Loader2, X } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { paiseToInrInput, parseInrToPaise } from "./pricing-format";

export interface SeasonalRuleRecord {
  rule: {
    id: number;
    packageId: number;
    vehicleId: number | null;
    name: string;
    ruleType: "seasonal_override" | "surcharge" | "discount";
    adjustmentMode: "fixed_paise" | "percentage_bps";
    amountPaise: number | null;
    percentageBps: number | null;
    startDate: string;
    endDate: string;
    priority: number;
    isActive: boolean;
    notes: string | null;
  };
  packageTitle: string;
  packageDestination: string;
  vehicleName: string | null;
}

interface SeasonalRuleEditorDrawerProps {
  open: boolean;
  existing: SeasonalRuleRecord | null;
  packages: Array<{ id: number; title: string }>;
  vehicles: Array<{ id: number; name: string }>;
  onClose: () => void;
}

export default function SeasonalRuleEditorDrawer({
  open,
  existing,
  packages,
  vehicles,
  onClose,
}: SeasonalRuleEditorDrawerProps) {
  const utils = trpc.useUtils();

  const [packageId, setPackageId] = useState<number>(packages[0]?.id ?? 0);
  const [vehicleId, setVehicleId] = useState<string>("");
  const [name, setName] = useState("");
  const [ruleType, setRuleType] = useState<
    "seasonal_override" | "surcharge" | "discount"
  >("surcharge");
  const [adjustmentMode, setAdjustmentMode] = useState<
    "fixed_paise" | "percentage_bps"
  >("percentage_bps");
  const [amountInr, setAmountInr] = useState("");
  const [percentVal, setPercentVal] = useState("15");
  const [startDate, setStartDate] = useState("2026-12-20");
  const [endDate, setEndDate] = useState("2027-01-05");
  const [priority, setPriority] = useState("10");
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [syncedKey, setSyncedKey] = useState("");

  const targetKey = open ? `${existing?.rule.id ?? "new"}` : "";
  if (open && targetKey !== syncedKey) {
    if (existing) {
      setPackageId(existing.rule.packageId);
      setVehicleId(existing.rule.vehicleId ? String(existing.rule.vehicleId) : "");
      setName(existing.rule.name);
      setRuleType(existing.rule.ruleType);
      setAdjustmentMode(existing.rule.adjustmentMode);
      setAmountInr(paiseToInrInput(existing.rule.amountPaise));
      setPercentVal(
        existing.rule.percentageBps !== null
          ? String(existing.rule.percentageBps / 100)
          : "",
      );
      setStartDate(existing.rule.startDate);
      setEndDate(existing.rule.endDate);
      setPriority(String(existing.rule.priority));
      setIsActive(existing.rule.isActive);
      setNotes(existing.rule.notes ?? "");
    } else {
      setPackageId(packages[0]?.id ?? 0);
      setVehicleId("");
      setName("");
      setRuleType("surcharge");
      setAdjustmentMode("percentage_bps");
      setAmountInr("");
      setPercentVal("15");
      setStartDate("2026-12-20");
      setEndDate("2027-01-05");
      setPriority("10");
      setIsActive(true);
      setNotes("");
    }
    setIsDirty(false);
    setFormError(null);
    setSyncedKey(targetKey);
  }
  if (!open && syncedKey !== "") {
    setSyncedKey("");
  }

  const requestClose = () => {
    if (isDirty) {
      if (!window.confirm("Discard unsaved seasonal rule changes?")) return;
    }
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const invalidateAll = async () => {
    await utils.localTour.admin.listAllPricingRules.invalidate();
  };

  const createMutation = trpc.localTour.admin.createPricingRule.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Seasonal pricing rule created.");
      setIsDirty(false);
      onClose();
    },
    onError: (err) => setFormError(err.message || "Failed to create rule."),
  });

  const updateMutation = trpc.localTour.admin.updatePricingRule.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Seasonal pricing rule updated.");
      setIsDirty(false);
      onClose();
    },
    onError: (err) => setFormError(err.message || "Failed to update rule."),
  });

  if (!open) return null;

  const isPending = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError("Rule name is required.");
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      setFormError("End date must be on or after start date.");
      return;
    }

    let amountPaise: number | null = null;
    let percentageBps: number | null = null;
    if (adjustmentMode === "fixed_paise") {
      const parsed = parseInrToPaise(amountInr);
      if (!parsed.ok || parsed.paise === null) {
        setFormError(parsed.ok ? "Amount is required." : parsed.error);
        return;
      }
      amountPaise = parsed.paise;
    } else {
      const pct = Number.parseFloat(percentVal);
      if (!Number.isFinite(pct) || pct < 0 || pct > 500) {
        setFormError("Enter a valid percentage between 0 and 500.");
        return;
      }
      percentageBps = Math.round(pct * 100);
    }

    const prio = Number.parseInt(priority, 10);
    if (!Number.isInteger(prio)) {
      setFormError("Priority must be a whole number.");
      return;
    }

    const parsedVehicleId = vehicleId ? Number(vehicleId) : null;

    if (existing) {
      updateMutation.mutate({
        id: existing.rule.id,
        packageId: existing.rule.packageId,
        vehicleId: parsedVehicleId,
        name: name.trim(),
        ruleType,
        adjustmentMode,
        amountPaise,
        percentageBps,
        startDate,
        endDate,
        priority: prio,
        isActive,
        notes: notes.trim() || null,
      });
    } else {
      if (!packageId) {
        setFormError("Select an applicable package.");
        return;
      }
      createMutation.mutate({
        packageId,
        vehicleId: parsedVehicleId,
        name: name.trim(),
        ruleType,
        adjustmentMode,
        amountPaise,
        percentageBps,
        startDate,
        endDate,
        priority: prio,
        isActive,
        notes: notes.trim() || null,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#071D33]/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={existing ? `Edit ${existing.rule.name}` : "Add seasonal rule"}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div>
            <h2 className="rp-admin-heading font-bold text-base text-[#102A43]">
              {existing ? `Edit Rule: ${existing.rule.name}` : "New Seasonal Rule"}
            </h2>
            <p className="text-xs text-[#64748B]">
              Evaluated by the authoritative server pricing engine.
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close seasonal rule drawer"
            className="p-1.5 rounded-lg text-[#64748B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {formError && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3 text-xs text-[#0369A1] flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Precedence Policy:</strong> Vehicle-specific rules precede
              package-wide rules (higher priority wins). Overrides replace base rate first;
              surcharges stack next; discounts apply last (clamped ≥ ₹0).
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#102A43] mb-1">
              Rule Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setIsDirty(true);
              }}
              placeholder="e.g., Peak Winter Holiday Surcharge"
              className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Package *
              </label>
              <select
                disabled={Boolean(existing)}
                value={packageId}
                onChange={(e) => {
                  setPackageId(Number(e.target.value));
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white disabled:bg-[#F8FAFC]"
              >
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Vehicle Scope
              </label>
              <select
                value={vehicleId}
                onChange={(e) => {
                  setVehicleId(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
              >
                <option value="">Package-wide (all vehicles)</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={String(v.id)}>
                    {v.name} (vehicle-specific)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Start Date *
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                End Date *
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Rule Type
              </label>
              <select
                value={ruleType}
                onChange={(e) => {
                  setRuleType(e.target.value as typeof ruleType);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
              >
                <option value="seasonal_override">Seasonal Override (Replaces Base)</option>
                <option value="surcharge">Surcharge (+)</option>
                <option value="discount">Discount (−)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Adjustment Mode
              </label>
              <select
                value={adjustmentMode}
                onChange={(e) => {
                  setAdjustmentMode(e.target.value as typeof adjustmentMode);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
              >
                <option value="percentage_bps">Percentage (%)</option>
                <option value="fixed_paise">Fixed Amount (₹)</option>
              </select>
            </div>
            {adjustmentMode === "fixed_paise" ? (
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Amount (₹) *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountInr}
                  onChange={(e) => {
                    setAmountInr(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="1000"
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Percentage (%) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={500}
                  value={percentVal}
                  onChange={(e) => {
                    setPercentVal(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Priority (higher wins)
              </label>
              <input
                type="number"
                value={priority}
                onChange={(e) => {
                  setPriority(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#102A43] mb-1">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setIsDirty(true);
              }}
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#102A43]">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => {
                setIsActive(e.target.checked);
                setIsDirty(true);
              }}
            />
            Rule Active
          </label>
        </form>

        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex justify-end gap-2">
          <button
            type="button"
            onClick={requestClose}
            className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={handleSubmit}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] disabled:opacity-60"
          >
            {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Rule
          </button>
        </div>
      </div>
    </div>
  );
}
