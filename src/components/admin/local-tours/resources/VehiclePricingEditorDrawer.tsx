import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Info, Loader2, Plus, Trash2, X } from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  parseInrToPaise,
  paiseToInrInput,
} from "./pricing-format";

export type VehiclePricingModel =
  | "fixed_package"
  | "per_day"
  | "fixed_duration"
  | "distance_based";

export interface VehiclePricingRow {
  id: number;
  packageId: number;
  vehicleId: number;
  basePricePaise: number;
  includedKm: number;
  extraKmRatePaise: number;
  driverAllowancePaise: number;
  additionalChargesPaise: number;
  pricingModel: VehiclePricingModel;
  fixedDurationRates: Record<string, number> | null;
  overnightVehicleChargePaise: number;
  driverOvernightAllowancePaise: number;
  minimumChargePaise: number;
  parkingChargesPaise: number;
  tollChargesPaise: number;
  includedChargeLabels: string[];
  excludedChargeLabels: string[];
  seasonalPricingApplicable: boolean;
  pricingNotes: string | null;
  isActive: boolean;
}

interface VehiclePricingEditorDrawerProps {
  open: boolean;
  packageId: number;
  packageTitle: string;
  vehicleId: number;
  vehicleName: string;
  existing: VehiclePricingRow | null;
  onClose: () => void;
}

export default function VehiclePricingEditorDrawer({
  open,
  packageId,
  packageTitle,
  vehicleId,
  vehicleName,
  existing,
  onClose,
}: VehiclePricingEditorDrawerProps) {
  const utils = trpc.useUtils();

  const [pricingModel, setPricingModel] =
    useState<VehiclePricingModel>("fixed_package");
  const [baseInr, setBaseInr] = useState("");
  const [includedKm, setIncludedKm] = useState("0");
  const [minimumInr, setMinimumInr] = useState("0");
  const [extraKmInr, setExtraKmInr] = useState("0");
  const [driverAllowanceInr, setDriverAllowanceInr] = useState("0");
  const [overnightVehicleInr, setOvernightVehicleInr] = useState("0");
  const [driverOvernightInr, setDriverOvernightInr] = useState("0");
  const [parkingInr, setParkingInr] = useState("0");
  const [tollInr, setTollInr] = useState("0");
  const [additionalInr, setAdditionalInr] = useState("0");
  const [includedLabels, setIncludedLabels] = useState("");
  const [excludedLabels, setExcludedLabels] = useState("");
  const [seasonalApplicable, setSeasonalApplicable] = useState(true);
  const [pricingNotes, setPricingNotes] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [durationEntries, setDurationEntries] = useState<
    Array<{ days: string; inr: string }>
  >([]);
  const [isDirty, setIsDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [syncedKey, setSyncedKey] = useState("");

  const targetKey = open
    ? `${packageId}-${vehicleId}-${existing?.id ?? "new"}`
    : "";
  if (open && targetKey !== syncedKey) {
    if (existing) {
      setPricingModel(existing.pricingModel);
      setBaseInr(paiseToInrInput(existing.basePricePaise));
      setIncludedKm(String(existing.includedKm ?? 0));
      setMinimumInr(paiseToInrInput(existing.minimumChargePaise ?? 0));
      setExtraKmInr(paiseToInrInput(existing.extraKmRatePaise ?? 0));
      setDriverAllowanceInr(paiseToInrInput(existing.driverAllowancePaise ?? 0));
      setOvernightVehicleInr(
        paiseToInrInput(existing.overnightVehicleChargePaise ?? 0),
      );
      setDriverOvernightInr(
        paiseToInrInput(existing.driverOvernightAllowancePaise ?? 0),
      );
      setParkingInr(paiseToInrInput(existing.parkingChargesPaise ?? 0));
      setTollInr(paiseToInrInput(existing.tollChargesPaise ?? 0));
      setAdditionalInr(paiseToInrInput(existing.additionalChargesPaise ?? 0));
      setIncludedLabels((existing.includedChargeLabels ?? []).join(", "));
      setExcludedLabels((existing.excludedChargeLabels ?? []).join(", "));
      setSeasonalApplicable(existing.seasonalPricingApplicable ?? true);
      setPricingNotes(existing.pricingNotes ?? "");
      setIsActive(existing.isActive);
      const entries = Object.entries(existing.fixedDurationRates ?? {}).map(
        ([days, paise]) => ({
          days,
          inr: paiseToInrInput(paise),
        }),
      );
      setDurationEntries(entries);
    } else {
      setPricingModel("fixed_package");
      setBaseInr("");
      setIncludedKm("0");
      setMinimumInr("0");
      setExtraKmInr("0");
      setDriverAllowanceInr("0");
      setOvernightVehicleInr("0");
      setDriverOvernightInr("0");
      setParkingInr("0");
      setTollInr("0");
      setAdditionalInr("0");
      setIncludedLabels("Fuel, Driver Allowance");
      setExcludedLabels("Toll, Parking, Entry Tickets");
      setSeasonalApplicable(true);
      setPricingNotes("");
      setIsActive(true);
      setDurationEntries([
        { days: "2", inr: "" },
        { days: "3", inr: "" },
      ]);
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
      const ok = window.confirm(
        "You have unsaved pricing changes. Discard changes and close?",
      );
      if (!ok) return;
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
    await Promise.all([
      utils.localTour.admin.listVehiclePricing.invalidate({ packageId }),
      utils.localTour.admin.listAllVehiclePricing.invalidate(),
      utils.localTour.admin.listDestinationSummaries.invalidate(),
    ]);
  };

  const createMutation = trpc.localTour.admin.createVehiclePricing.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Vehicle pricing configured.");
      setIsDirty(false);
      onClose();
    },
    onError: (err) =>
      setFormError(err.message || "Failed to save vehicle pricing."),
  });

  const updateMutation = trpc.localTour.admin.updateVehiclePricing.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Vehicle pricing updated.");
      setIsDirty(false);
      onClose();
    },
    onError: (err) =>
      setFormError(err.message || "Failed to update vehicle pricing."),
  });

  if (!open) return null;

  const isPending = createMutation.isPending || updateMutation.isPending;
  const modelChanged = existing && existing.pricingModel !== pricingModel;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedBase = parseInrToPaise(baseInr);
    const parsedMin = parseInrToPaise(minimumInr);
    const parsedExtraKm = parseInrToPaise(extraKmInr);
    const parsedDriver = parseInrToPaise(driverAllowanceInr);
    const parsedOvernightVeh = parseInrToPaise(overnightVehicleInr);
    const parsedOvernightDrv = parseInrToPaise(driverOvernightInr);
    const parsedParking = parseInrToPaise(parkingInr);
    const parsedToll = parseInrToPaise(tollInr);
    const parsedAdditional = parseInrToPaise(additionalInr);

    const checks = [
      ["Base rate", parsedBase],
      ["Minimum charge", parsedMin],
      ["Extra km rate", parsedExtraKm],
      ["Driver allowance", parsedDriver],
      ["Overnight vehicle charge", parsedOvernightVeh],
      ["Driver overnight allowance", parsedOvernightDrv],
      ["Parking charges", parsedParking],
      ["Toll charges", parsedToll],
      ["Additional charges", parsedAdditional],
    ] as const;

    for (const [label, res] of checks) {
      if (!res.ok) {
        setFormError(`${label}: ${res.error}`);
        return;
      }
    }

    const km = Number.parseInt(includedKm, 10);
    if (!Number.isInteger(km) || km < 0) {
      setFormError("Included kilometres must be a non-negative whole number.");
      return;
    }

    // Preserve existing fixedDurationRates when hidden by another pricing model
    let nextFixedDurationRates: Record<string, number> | null =
      existing?.fixedDurationRates ?? null;

    if (pricingModel === "fixed_duration") {
      const map: Record<string, number> = {};
      for (const entry of durationEntries) {
        const dKey = entry.days.trim();
        if (!dKey && !entry.inr.trim()) continue;
        if (!/^[1-9]\d*$/.test(dKey)) {
          setFormError("Duration days must be positive whole numbers (e.g., 2, 3).");
          return;
        }
        const parsedEntry = parseInrToPaise(entry.inr);
        if (!parsedEntry.ok || parsedEntry.paise === null) {
          setFormError(`Duration ${dKey} rate: ${parsedEntry.ok ? "Required" : parsedEntry.error}`);
          return;
        }
        map[dKey] = parsedEntry.paise;
      }
      if (Object.keys(map).length === 0) {
        setFormError("Add at least one duration tariff for Duration-Based pricing.");
        return;
      }
      nextFixedDurationRates = map;
    }

    const splitLabels = (raw: string) =>
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    const payload = {
      pricingModel,
      basePricePaise: parsedBase.ok ? parsedBase.paise ?? 0 : 0,
      includedKm: km,
      minimumChargePaise: parsedMin.ok ? parsedMin.paise ?? 0 : 0,
      extraKmRatePaise: parsedExtraKm.ok ? parsedExtraKm.paise ?? 0 : 0,
      driverAllowancePaise: parsedDriver.ok ? parsedDriver.paise ?? 0 : 0,
      overnightVehicleChargePaise: parsedOvernightVeh.ok
        ? parsedOvernightVeh.paise ?? 0
        : 0,
      driverOvernightAllowancePaise: parsedOvernightDrv.ok
        ? parsedOvernightDrv.paise ?? 0
        : 0,
      parkingChargesPaise: parsedParking.ok ? parsedParking.paise ?? 0 : 0,
      tollChargesPaise: parsedToll.ok ? parsedToll.paise ?? 0 : 0,
      additionalChargesPaise: parsedAdditional.ok
        ? parsedAdditional.paise ?? 0
        : 0,
      fixedDurationRates: nextFixedDurationRates,
      includedChargeLabels: splitLabels(includedLabels),
      excludedChargeLabels: splitLabels(excludedLabels),
      seasonalPricingApplicable: seasonalApplicable,
      pricingNotes: pricingNotes.trim() || null,
      isActive,
    };

    if (existing) {
      updateMutation.mutate({
        id: existing.id,
        packageId,
        ...payload,
      });
    } else {
      createMutation.mutate({
        packageId,
        vehicleId,
        ...payload,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#071D33]/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Configure pricing for ${vehicleName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="rp-admin-heading font-bold text-base text-[#102A43] truncate">
              {existing ? "Edit Vehicle Pricing" : "Configure Vehicle Pricing"}
            </h2>
            <p className="text-xs text-[#64748B] truncate">
              {packageTitle} • <span className="font-semibold text-[#102A43]">{vehicleName}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close pricing drawer"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#102A43] hover:bg-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {formError && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#DC2626] font-medium">
              {formError}
            </div>
          )}

          {/* Pricing Model */}
          <section className="space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#475569]">
              Pricing Model
            </label>
            <select
              aria-label="Pricing Model"
              value={pricingModel}
              onChange={(e) => {
                setPricingModel(e.target.value as VehiclePricingModel);
                setIsDirty(true);
              }}
              className="w-full h-10 rounded-xl border border-[#CBD5E1] px-3 text-xs font-semibold text-[#102A43] bg-white"
            >
              <option value="fixed_package">
                Fixed Package (1-day fixed tariff; multi-day requires quote)
              </option>
              <option value="per_day">
                Per Day (daily rate × tour days with per-date seasonal rules)
              </option>
              <option value="fixed_duration">
                Fixed Duration (exact tariff table per number of days)
              </option>
              <option value="distance_based">
                Distance-Based (base charge + excess km above included km)
              </option>
            </select>

            {modelChanged && (
              <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3 text-xs text-[#0369A1] flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  Changing pricing model from{" "}
                  <span className="font-semibold">{existing.pricingModel}</span> to{" "}
                  <span className="font-semibold">{pricingModel}</span> will make model-specific
                  rates from the previous mode inactive during calculations, while preserving their
                  stored values.
                </div>
              </div>
            )}
          </section>

          {/* Basic Pricing */}
          <section className="space-y-3 pt-3 border-t border-[#E2E8F0]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
              Basic Pricing (INR)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  {pricingModel === "per_day"
                    ? "Daily Rate (₹) *"
                    : pricingModel === "distance_based"
                    ? "Base Charge (₹) *"
                    : "Base Rate (₹) *"}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={baseInr}
                  onChange={(e) => {
                    setBaseInr(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="3500"
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43] tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Included Kilometres
                </label>
                <input
                  type="number"
                  min={0}
                  value={includedKm}
                  onChange={(e) => {
                    setIncludedKm(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Minimum Charge (₹)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={minimumInr}
                  onChange={(e) => {
                    setMinimumInr(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43] tabular-nums"
                />
              </div>
            </div>

            {pricingModel === "fixed_duration" && (
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#102A43]">
                    Fixed Duration Tariffs (Days → INR)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDurationEntries((prev) => [...prev, { days: "", inr: "" }]);
                      setIsDirty(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#102A43] hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Duration
                  </button>
                </div>
                {durationEntries.map((entry, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-4">
                      <input
                        type="number"
                        min={1}
                        placeholder="Days (e.g. 2)"
                        value={entry.days}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDurationEntries((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, days: val } : item,
                            ),
                          );
                          setIsDirty(true);
                        }}
                        className="w-full h-8 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs tabular-nums"
                      />
                    </div>
                    <div className="col-span-6">
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="Tariff (₹)"
                        value={entry.inr}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDurationEntries((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, inr: val } : item,
                            ),
                          );
                          setIsDirty(true);
                        }}
                        className="w-full h-8 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs tabular-nums"
                      />
                    </div>
                    <div className="col-span-2 text-right">
                      <button
                        type="button"
                        aria-label="Remove duration entry"
                        onClick={() => {
                          setDurationEntries((prev) =>
                            prev.filter((_, i) => i !== idx),
                          );
                          setIsDirty(true);
                        }}
                        className="p-1.5 text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Additional Charges */}
          <section className="space-y-3 pt-3 border-t border-[#E2E8F0]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
              Additional & Overnight Charges (INR)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Extra Km Rate (₹/km)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={extraKmInr}
                  onChange={(e) => {
                    setExtraKmInr(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Driver Daily Allowance (₹)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={driverAllowanceInr}
                  onChange={(e) => {
                    setDriverAllowanceInr(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Overnight Vehicle (₹/night)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={overnightVehicleInr}
                  onChange={(e) => {
                    setOvernightVehicleInr(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Driver Overnight (₹/night)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={driverOvernightInr}
                  onChange={(e) => {
                    setDriverOvernightInr(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Parking Charges (₹)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={parkingInr}
                  onChange={(e) => {
                    setParkingInr(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Toll Charges (₹)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={tollInr}
                  onChange={(e) => {
                    setTollInr(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Other Fixed Charges (₹)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={additionalInr}
                  onChange={(e) => {
                    setAdditionalInr(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                />
              </div>
            </div>
          </section>

          {/* Labels & Availability */}
          <section className="space-y-3 pt-3 border-t border-[#E2E8F0]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
              Other Settings
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Included Charge Labels
                </label>
                <input
                  type="text"
                  value={includedLabels}
                  onChange={(e) => {
                    setIncludedLabels(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Excluded Charge Labels
                </label>
                <input
                  type="text"
                  value={excludedLabels}
                  onChange={(e) => {
                    setExcludedLabels(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Internal Pricing Notes
              </label>
              <input
                type="text"
                value={pricingNotes}
                onChange={(e) => {
                  setPricingNotes(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-5 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#102A43] cursor-pointer">
                <input
                  type="checkbox"
                  checked={seasonalApplicable}
                  onChange={(e) => {
                    setSeasonalApplicable(e.target.checked);
                    setIsDirty(true);
                  }}
                  className="rounded border-[#CBD5E1]"
                />
                Apply Seasonal Pricing Rules
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#102A43] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => {
                    setIsActive(e.target.checked);
                    setIsDirty(true);
                  }}
                  className="rounded border-[#CBD5E1]"
                />
                Rate Active
              </label>
            </div>
          </section>
        </form>

        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={requestClose}
            className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9]"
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
            Save Rate
          </button>
        </div>
      </div>
    </div>
  );
}
